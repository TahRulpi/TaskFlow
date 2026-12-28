/**
 * Turn what the hosting platform hands over into a public URL.
 * - Full URLs are kept as they are.
 * - A bare host gets https://.
 * - A dotless host other than localhost is a Render service name (Render's
 *   `fromService.host` is the private hostname): its public address is
 *   <name>.onrender.com.
 */
export function publicUrl(value: string): string {
  const v = value.trim().replace(/\/+$/, '');
  if (/^https?:\/\//.test(v)) return v;
  const host = v.includes('.') || v.startsWith('localhost') ? v : `${v}.onrender.com`;
  return `https://${host}`;
}
