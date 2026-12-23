import { execSync } from 'node:child_process';
import type { FullConfig } from '@playwright/test';
import * as OTPAuth from 'otpauth';
import { saveSessions } from '@campus/core/testing/sessions';

export const ACCOUNTS = {
  /** 2015, in the directory; phone for the batch only. */
  nandini: 'nandini@example.com',
  farhan: 'farhan@example.com',
  /** Hides everything that can be hidden. */
  ishaan: 'ishaan@example.com',
  lakshmi: 'lakshmi@example.com',
  /** Alumni offices, with two-step verification on and passed. */
  office: 'alumni@iima.ac.in',
  otherOffice: 'alumni@iimb.ac.in',
  /** At the other college. */
  leela: 'leela@example.com',
} as const;
export type AccountName = keyof typeof ACCOUNTS;
export const PASSWORD = 'seedpassword123';
export const authFile = (name: string) => `e2e/.auth/${process.env.E2E_ALUMNI_PORT ?? 3100}/${name}.json`;

const code = (secret: string) => new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) }).generate();

export default async function globalSetup(config: FullConfig) {
  execSync('npm run seed', { stdio: 'inherit', cwd: '../..' });
  await saveSessions(ACCOUNTS, {
    baseURL: config.projects[0].use.baseURL!, password: PASSWORD, file: authFile,
    async then(name, context) {
      if (!name.toLowerCase().includes('office')) return;
      const act = async (data: object) => {
        const response = await context.post('/api/me/two-factor', { data });
        if (!response.ok()) throw new Error(`Two-step verification for ${name}: ${await response.text()}`);
        return response.json();
      };
      const { manualKey } = await act({ action: 'begin' });
      const { recoveryCodes } = await act({ action: 'confirm', code: code(manualKey.replace(/\s/g, '')) });
      await act({ action: 'verify', code: recoveryCodes[0] });
    },
  });
}
