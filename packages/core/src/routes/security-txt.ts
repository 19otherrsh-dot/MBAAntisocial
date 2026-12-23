import { env } from '../env';

const DAY = 24 * 60 * 60 * 1000;

/** Where to report a security problem (RFC 9116). Says nothing until there is an address someone reads. */
export async function GET(): Promise<Response> {
  if (!env.SUPPORT_EMAIL) return new Response('Not found', { status: 404 });
  const lines = [`Contact: mailto:${env.SUPPORT_EMAIL}`, `Expires: ${new Date(Date.now() + 180 * DAY).toISOString()}`, 'Preferred-Languages: en, hi', `Canonical: ${new URL('/.well-known/security.txt', env.APP_URL)}`];
  return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
