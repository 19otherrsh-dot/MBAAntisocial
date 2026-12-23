/**
 * Load test: signs in, then drives the pages and endpoints people hit most.
 *
 *   npm run seed:volume                       # a college the size of a real one, once
 *   npm run build && npm start                # in one terminal
 *   npm run load-test                         # in another, for the student app
 *   LOAD_APP=alumni npm run load-test         # for the alumni app (build:alumni, start:alumni)
 *
 * Settings, all optional:
 *   LOAD_APP           student or alumni   (default student)
 *   LOAD_URL           target              (default http://localhost:3000, or :3100 for alumni)
 *   LOAD_CONNECTIONS   concurrent clients  (default 25)
 *   LOAD_SECONDS       per endpoint        (default 15)
 *   LOAD_P99_MS        p99 budget          (default 800)
 *   LOAD_PEOPLE        accounts to share the work between (default 10)
 *
 * After the endpoints one by one, it asks for all of them at once, which is
 * what a real evening looks like.
 *
 * Exits non-zero when anything returns errors or misses its p99 budget, so it
 * can gate a release. Only reads are exercised: writes are limited per person,
 * so hammering them measures the limiter and not the app.
 *
 * Point it at staging, not at production. If you must use a host someone else
 * runs, such as Vercel, tell them first: most ask for that in their terms.
 */
import autocannon from 'autocannon';
import { Secret, TOTP } from 'otpauth';
import { LOAD_AUTHENTICATOR, LOAD_DOMAIN, LOAD_PASSWORD } from './load-accounts';

interface Target {
  name: string;
  path: string;
  as?: 'office' | 'nobody';
  /** Most requests each person may make in the run, for what is limited per person on purpose. */
  each?: number;
}
/** A college has a few people in its office, not a crowd. */
const STAFF_AT_ONCE = 3;
interface App {
  url: string;
  person: (n: number) => string;
  targets: readonly Target[];
}

const APPS: Record<string, App> = {
  student: {
    url: 'http://localhost:3000',
    person: (n) => `student${n}`,
    targets: [
      { name: 'health', path: '/api/health', as: 'nobody' },
      { name: 'me', path: '/api/me' },
      { name: 'game', path: '/api/game' },
      { name: 'feed', path: '/api/feed' },
      { name: 'tasks', path: '/api/tasks' },
      { name: 'mentors', path: '/api/mentors' },
      { name: 'notifications', path: '/api/notifications' },
      { name: 'leaderboard', path: '/api/leaderboard' },
      { name: 'home page', path: '/home' },
    ],
  },
  alumni: {
    url: 'http://localhost:3100',
    person: (n) => `alum${n}`,
    targets: [
      { name: 'health', path: '/api/health', as: 'nobody' },
      { name: 'home page', path: '/home' },
      { name: 'feed', path: '/api/feed' },
      { name: 'directory', path: '/api/directory', each: 50 },
      { name: 'search', path: '/api/directory?q=meera%20pune', each: 50 },
      { name: 'events', path: '/api/events' },
      { name: 'programmes', path: '/api/programmes' },
      { name: 'notifications', path: '/api/notifications' },
      { name: 'office', path: '/api/office/overview', as: 'office' },
      { name: 'records', path: '/api/office/records', as: 'office' },
      { name: 'insights', path: '/api/office/insights', as: 'office' },
    ],
  },
};

const app = APPS[process.env.LOAD_APP ?? 'student'];
if (!app) throw new Error(`LOAD_APP is one of: ${Object.keys(APPS).join(', ')}.`);
const BASE = (process.env.LOAD_URL ?? app.url).replace(/\/$/, '');
const CONNECTIONS = Number(process.env.LOAD_CONNECTIONS ?? 25);
const SECONDS = Number(process.env.LOAD_SECONDS ?? 15);
const P99_BUDGET_MS = Number(process.env.LOAD_P99_MS ?? 800);
const PEOPLE = Number(process.env.LOAD_PEOPLE ?? 10);

/** Collects `name=value` pairs from Set-Cookie headers into a Cookie header. */
function cookieJar(responses: Response[]): string {
  const jar = new Map<string, string>();
  for (const response of responses) {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const index = pair.indexOf('=');
      jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
}

async function signIn(who: string): Promise<string> {
  const csrf = await fetch(`${BASE}/api/auth/csrf`);
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const callback = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookieJar([csrf]) },
    body: new URLSearchParams({ csrfToken, email: `${who}@${LOAD_DOMAIN}`, password: LOAD_PASSWORD }),
  });
  const cookie = cookieJar([csrf, callback]);
  if (!/session-token=/.test(cookie)) throw new Error(`Sign-in failed for ${who} (HTTP ${callback.status}). Has npm run seed:volume been run on its database?`);
  return cookie;
}

/** Staff pages want a code as well. Each code works once, so a second run straight after the first waits for the next. */
async function signInAsOffice(): Promise<string> {
  const cookie = await signIn('office');
  const authenticator = new TOTP({ secret: Secret.fromBase32(LOAD_AUTHENTICATOR) });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`${BASE}/api/me/two-factor`, { method: 'POST', headers: { cookie, origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'verify', code: authenticator.generate() }) });
    if (response.ok) return cookie;
    if (attempt === 1) throw new Error(`Two-step verification failed for the office: ${await response.text()}`);
    await new Promise((resolve) => setTimeout(resolve, 31_000 - (Date.now() % 30_000)));
  }
  throw new Error('unreachable');
}

interface Session {
  people: readonly string[];
  office: string | null;
}
const cookieFor = ({ as }: Target, session: Session, n: number) => (as === 'nobody' ? null : as === 'office' ? session.office! : session.people[n % session.people.length]);

async function run(name: string, targets: readonly Target[], session: Session): Promise<boolean> {
  const { each } = targets[0];
  let next = 0;
  const result = await autocannon({
    url: BASE,
    connections: targets.every(({ as }) => as === 'office') ? STAFF_AT_ONCE : CONNECTIONS,
    ...(targets.length === 1 && each ? { amount: each * session.people.length } : { duration: SECONDS }),
    // Every client is someone else, and with several targets each goes round them from a different start.
    setupClient(client) {
      const n = next++;
      const mine = targets.map((_, i) => targets[(i + n) % targets.length]);
      client.setRequests(mine.map((target) => {
        const cookie = cookieFor(target, session, n);
        return { method: 'GET', path: target.path, headers: cookie ? { cookie, accept: 'application/json' } : {} };
      }));
    },
  });
  // Non-2xx (a 401 from a lost session, a 429, a 500) counts as an error too.
  const errors = result.errors + result.timeouts + result.non2xx;
  const ok = errors === 0 && result.latency.p99 <= P99_BUDGET_MS;
  console.log(
    `  ${name.padEnd(14)}${String(Math.round(result.requests.average)).padStart(6)} req/s   p50 ${String(result.latency.p50).padStart(4)}ms   ` +
      `p99 ${String(result.latency.p99).padStart(5)}ms   errors ${errors}   ${ok ? 'ok' : 'FAIL'}`
  );
  return ok;
}

async function main() {
  const { targets, person } = app;
  console.log(`Load test → ${BASE}  (${CONNECTIONS} connections × ${SECONDS}s per endpoint, p99 budget ${P99_BUDGET_MS}ms)\n`);
  const people: string[] = [];
  for (let n = 1; n <= PEOPLE; n += 1) people.push(await signIn(person(n)));
  const session: Session = { people, office: targets.some((target) => target.as === 'office') ? await signInAsOffice() : null };

  let failed = 0;
  for (const target of targets) if (!(await run(target.name, [target], session))) failed += 1;
  // Without the office, and without what is limited per person: at this rate that would refuse, as it should.
  if (!(await run('all at once', targets.filter((target) => !target.each && target.as !== 'office'), session))) failed += 1;

  console.log(failed === 0 ? '\nEverything within budget.' : `\n${failed} over budget or erroring.`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
