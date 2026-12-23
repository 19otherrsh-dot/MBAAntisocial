import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { request, type FullConfig } from '@playwright/test';

export const ACCOUNTS = {
  sneha: 'sneha@iima.ac.in',
  meera: 'meera@iima.ac.in',
  priya: 'priya@iima.ac.in',
  admin: 'admin@iima.ac.in',
  arjun: 'arjun@iima.ac.in',
  placements: 'placements@iima.ac.in',
  /** Ticked "alumni" at sign-up; not confirmed until admin.spec does it. */
  kabir: 'kabir@iima.ac.in',
  /** Also runs the platform; see `globalSetup`. */
  devansh: 'devansh@iima.ac.in',
  /** IIM Bangalore: the one account on another campus. */
  rohan: 'rohan@iimb.ac.in',
} as const;

export type AccountName = keyof typeof ACCOUNTS;
/** Kept per port, so two halves of the suite can run side by side against their own servers. */
const AUTH_DIR = `e2e/.auth/${process.env.E2E_PORT ?? 3000}`;
export const authFile = (name: AccountName) => `${AUTH_DIR}/${name}.json`;

/**
 * Rebuilds the demo campus, then signs each test account in once and saves the
 * session. Tests reuse those sessions instead of signing in through the form
 * every time — which would also, correctly, trip the sign-in rate limit.
 */
export default async function globalSetup(config: FullConfig) {
  execSync('npm run seed', { stdio: 'inherit', cwd: '../..' });
  execSync(`npm run platform:grant -- ${ACCOUNTS.devansh}`, { stdio: 'inherit', cwd: '../..' });

  const baseURL = config.projects[0].use.baseURL!;
  mkdirSync(AUTH_DIR, { recursive: true });

  for (const [index, [name, email]] of (Object.entries(ACCOUNTS) as Array<[AccountName, string]>).entries()) {
    // Each from its own (documentation-range) address, as different people would
    // be, so setup does not use up the sign-in limit the tests themselves meet.
    const context = await request.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': `192.0.2.${index + 1}` } });
    const { csrfToken } = await (await context.get('/api/auth/csrf')).json();
    const response = await context.post('/api/auth/callback/credentials', {
      form: { csrfToken, email, password: 'seedpassword123', json: 'true' },
    });
    if (!response.ok()) throw new Error(`Could not sign in ${email}: HTTP ${response.status()}`);
    await context.storageState({ path: authFile(name) });
    await context.dispose();
  }
}
