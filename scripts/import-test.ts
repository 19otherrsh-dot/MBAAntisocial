/**
 * Imports a 50,000-row list through the real API while other people use the
 * app, and reports how much slower the app gets for them.
 *
 *   npm run test:import -- http://localhost:3100
 *
 * Needs a running production build over a freshly seeded database that may be
 * overwritten. Undoes the import when it is finished.
 */
import * as OTPAuth from 'otpauth';
import { guessMapping } from '../apps/alumni/src/lib/imports/fields';
import { CHUNK } from '../apps/alumni/src/lib/imports/limits';

const base = process.argv[2] ?? 'http://localhost:3100';
const ROWS = Number(process.argv[3] ?? 50_000);
const PASSWORD = 'seedpassword123';

class Person {
  private jar = new Map<string, string>();
  constructor(private address: string) {}

  async send(path: string, init: { method?: string; json?: unknown; form?: Record<string, string> } = {}) {
    const response = await fetch(base + path, {
      method: init.method ?? (init.json || init.form ? 'POST' : 'GET'),
      redirect: 'manual',
      headers: {
        'x-forwarded-for': this.address, origin: base, cookie: [...this.jar].map(([name, value]) => `${name}=${value}`).join('; '),
        ...(init.json ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.json ? JSON.stringify(init.json) : init.form ? new URLSearchParams(init.form) : undefined,
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      this.jar.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
    }
    if (response.status >= 400) throw new Error(`${path}: HTTP ${response.status} ${await response.text()}`);
    return response;
  }
  async json<T>(path: string, json?: unknown): Promise<T> {
    return (await this.send(path, json ? { json } : {})).json() as Promise<T>;
  }
  async signIn(email: string) {
    const { csrfToken } = await this.json<{ csrfToken: string }>('/api/auth/csrf');
    await this.send('/api/auth/callback/credentials', { form: { csrfToken, email, password: PASSWORD, json: 'true' } });
    return this;
  }
}

const FIRST = ['Asha', 'Ravi', 'Meera', 'Imran', 'Tara', 'Joseph', 'Kavya', 'Nikhil'];
const LAST = ['Rao', 'Sharma', 'Khan', 'Menon', 'Das', 'Patel', 'Singh', 'Bose'];
const HEADERS = ['Name', 'Batch', 'Email', 'Mobile', 'Roll No', 'Programme', 'Company', 'City'];
const row = (index: number) => [
  `${FIRST[index % 8]} ${LAST[(index >> 3) % 8]}`, String(1975 + (index % 50)), `alum${index}@load.example`, `98${String(index).padStart(8, '0')}`, `L${index}`, 'MBA', `Company ${index % 900}`, `City ${index % 60}`,
];

const percentile = (sorted: number[], share: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What people elsewhere in the app wait for, a few times a second, until told to stop. */
function watch(people: Person[]) {
  const paths = ['/api/health', '/api/directory?limit=24', '/api/feed'];
  const waits: number[] = [];
  let failures = 0;
  let running = true;
  const done = Promise.all(people.map(async (person, index) => {
    for (let turn = index; running; turn += 1) {
      const started = performance.now();
      await person.send(paths[turn % paths.length]).then((response) => response.arrayBuffer()).catch(() => { failures += 1; });
      waits.push(performance.now() - started);
      await sleep(700);
    }
  }));
  return async () => {
    running = false;
    await done;
    const sorted = waits.sort((a, b) => a - b);
    return { requests: sorted.length, failures, median: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), slowest: percentile(sorted, 1) };
  };
}

(async () => {
  const office = await new Person('198.51.100.1').signIn('alumni@iima.ac.in');
  const state = await office.json<{ enabled: boolean }>('/api/me/two-factor');
  if (state.enabled) throw new Error('Run `npm run seed` first: this needs an alumni office without two-step verification.');
  const { manualKey } = await office.json<{ manualKey: string }>('/api/me/two-factor', { action: 'begin' });
  const code = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(manualKey.replace(/\s/g, '')) }).generate();
  const { recoveryCodes } = await office.json<{ recoveryCodes: string[] }>('/api/me/two-factor', { action: 'confirm', code });
  await office.json('/api/me/two-factor', { action: 'verify', code: recoveryCodes[0] });

  const people = await Promise.all(['nandini', 'farhan', 'ishaan', 'lakshmi'].map((name, index) => new Person(`198.51.100.${index + 2}`).signIn(`${name}@example.com`)));
  const idle = watch(people);
  await sleep(6_000);
  console.log('Nobody importing  ', await idle());

  const stages: Record<string, number> = {};
  const stage = async (name: string, work: () => Promise<void>) => {
    const stop = watch(people);
    const started = performance.now();
    await work();
    stages[name] = Math.round((performance.now() - started) / 100) / 10;
    console.log(`${name.padEnd(18)}`, await stop(), `${stages[name]} s`);
  };
  interface Progress { status: string; failed: boolean; counts: Record<string, number> }
  let id = '';
  const until = async (status: string): Promise<Progress> => {
    for (;;) {
      const progress = await office.json<Progress>(`/api/office/imports/${id}`);
      if (progress.status === status) return progress;
      if (progress.failed) throw new Error(`Stopped while waiting for “${status}”`);
      await sleep(700);
    }
  };
  const act = (action: object) => office.json(`/api/office/imports/${id}`, action);

  await stage('Upload', async () => {
    ({ id } = await office.json<{ id: string }>('/api/office/imports', { fileName: 'load.csv', headers: HEADERS, rowCount: ROWS }));
    for (let from = 0; from < ROWS; from += CHUNK) {
      await office.json(`/api/office/imports/${id}/rows`, { from, rows: Array.from({ length: Math.min(CHUNK, ROWS - from) }, (_, offset) => row(from + offset)) });
    }
  });
  await stage('Check', async () => {
    await act({ action: 'check', mapping: guessMapping(HEADERS), onMatch: 'fill' });
    const { counts } = await until('ready');
    if (counts.new !== ROWS) throw new Error(`Expected ${ROWS} new people, got ${JSON.stringify(counts)}`);
  });
  await stage('Import', async () => { await act({ action: 'apply' }); await until('done'); });
  await stage('Undo', async () => { await act({ action: 'undo' }); await until('undone'); });
  console.log(`\n${ROWS.toLocaleString('en-IN')} rows, in seconds:`, stages);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
