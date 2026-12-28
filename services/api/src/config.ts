import { publicUrl } from './url.js';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const isProduction = process.env.NODE_ENV === 'production';


export const config = {
  port: Number(process.env.PORT ?? 4000),
  /**
   * 'memory' or 'postgres'. Explicit STORAGE wins. Otherwise: Postgres when
   * DATABASE_URL is set (Docker, production), memory for plain local dev.
   */
  storage: (process.env.STORAGE ?? ((process.env.DATABASE_URL || isProduction) ? 'postgres' : 'memory')) as
    | 'memory'
    | 'postgres',
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://taskflow:taskflow@localhost:5432/taskflow',
  // No default in production: a forgotten secret must fail loudly, not silently use a known value.
  jwtSecret: required('JWT_SECRET', isProduction ? undefined : 'dev-only-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  analyticsUrl: publicUrl(process.env.ANALYTICS_URL ?? 'http://localhost:8000'),
  /** Free hosting sleeps idle services; allow a longer wait there. */
  analyticsTimeoutMs: Number(process.env.ANALYTICS_TIMEOUT_MS ?? 2000),
  /** Comma-separated list of browser origins allowed to call the API. */
  /** Optional: enables the AI Quest Helper. Without it the built-in planner is used. */
  anthropicApiKey: process.env.ANTHROPIC_API_KEY?.trim() || null,
  aiModel: process.env.AI_MODEL?.trim() || 'claude-opus-5-6',
  /** Behind a hosting proxy, trust its X-Forwarded-For so rate limits see real client IPs. */
  trustProxy: isProduction,
  corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((o) => publicUrl(o)),
};
