/**
 * Thin API layer. REST for commands (create/update/delete), GraphQL for
 * screens that need nested data in one round trip.
 */

const TOKEN_KEY = 'taskflow.token';

/**
 * Where the API lives. Empty means "same origin" (Vite dev proxy, nginx in
 * Docker). On hosting where the API has its own domain, set VITE_API_URL at
 * build time, e.g. https://taskflow-api.onrender.com
 */
function apiBase(): string {
  const raw = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (/^https?:\/\//.test(raw)) return raw;
  // Render's fromService.host is the private name (e.g. "taskflow-api-k3a2");
  // the browser needs the public address, <name>.onrender.com.
  const host = raw.includes('.') || raw.startsWith('localhost') ? raw : `${raw}.onrender.com`;
  return `https://${host}`;
}
const API_BASE = apiBase();

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: Record<string, string[]>,
  ) {
    super(message);
  }
}

const API_DOWN = import.meta.env.DEV
  ? "Can't reach the TaskFlow API. Check that the API server is running on port 4000."
  : "Can't reach the TaskFlow server. It may be waking up: try again in a minute.";

/** fetch, but a network failure ("Failed to fetch") becomes a readable ApiError. */
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError(API_DOWN, 0, 'API_UNREACHABLE');
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

function headers(): HeadersInit {
  const token = tokenStore.get();
  return {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

export async function rest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(`${API_BASE}/api${path}`, {
    method,
    headers: headers(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') onUnauthorized();
    // No JSON error body means the response didn't come from our API at all:
    // usually the dev proxy or nginx couldn't reach it.
    if (!data?.error && res.status >= 500) throw new ApiError(API_DOWN, res.status, 'API_UNREACHABLE');
    const err = data?.error ?? {};
    throw new ApiError(err.message ?? `Request failed (${res.status})`, res.status, err.code, err.details);
  }
  return data as T;
}

export async function gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await send(`${API_BASE}/graphql`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new ApiError(API_DOWN, res.status, 'API_UNREACHABLE');
  if (json.errors?.length) {
    const first = json.errors[0];
    if (first.extensions?.code === 'UNAUTHENTICATED') onUnauthorized();
    throw new ApiError(first.message, res.status, first.extensions?.code);
  }
  return json.data as T;
}

/** Turn field errors from the API into one readable line. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError && error.details) {
    const fields = Object.entries(error.details).map(([field, msgs]) => `${field}: ${msgs.join(', ')}`);
    if (fields.length) return fields.join(' · ');
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}
