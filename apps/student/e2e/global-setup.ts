import { execSync } from 'node:child_process';
import type { FullConfig } from '@playwright/test';
import { saveSessions } from '@campus/core/testing/sessions';

export const ACCOUNTS = {
  sneha: 'sneha@iima.ac.in',
  meera: 'meera@iima.ac.in',
  priya: 'priya@iima.ac.in',
  admin: 'admin@iima.ac.in',
  /** Signed out everywhere by sessions.spec, so a file that comes after it cannot borrow him. */
  arjun: 'arjun@iima.ac.in',
  placements: 'placements@iima.ac.in',
  /** Ticked "alumni" at sign-up; not confirmed until admin.spec does it. */
  kabir: 'kabir@iima.ac.in',
  /** Also runs the platform; see `globalSetup`. */
  devansh: 'devansh@iima.ac.in',
  /** IIM Bangalore: the one account on another campus. */
  rohan: 'rohan@iimb.ac.in',
  /** Demo University, which has people in every field: engineering, second year. */
  nikhil: 'nikhil@demo.example',
  /** Law, fifth year, at the same place. */
  imran: 'imran@demo.example',
} as const;

export type AccountName = keyof typeof ACCOUNTS;
/** Kept per port, so two halves of the suite can run side by side against their own servers. */
const AUTH_DIR = `e2e/.auth/${process.env.E2E_PORT ?? 3000}`;
export const authFile = (name: AccountName) => `${AUTH_DIR}/${name}.json`;

/** Rebuilds the demo campus, then signs each test account in. */
export default async function globalSetup(config: FullConfig) {
  execSync('npm run seed', { stdio: 'inherit', cwd: '../..' });
  execSync(`npm run platform:grant -- ${ACCOUNTS.devansh}`, { stdio: 'inherit', cwd: '../..' });

  await saveSessions(ACCOUNTS, { baseURL: config.projects[0].use.baseURL!, password: 'seedpassword123', file: (name) => authFile(name as AccountName) });
}
