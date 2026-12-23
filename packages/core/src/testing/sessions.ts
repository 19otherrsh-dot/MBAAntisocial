import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { request, type APIRequestContext } from '@playwright/test';

interface Saving {
  baseURL: string;
  password: string;
  /** Where each account's session is kept, for `storageState`. */
  file: (name: string) => string;
  /** Anything to do as that person before their session is saved. */
  then?: (name: string, context: APIRequestContext) => Promise<void>;
}

/**
 * Signs each account in once and saves the session. Browser tests reuse those
 * instead of signing in through the form every time, which would also,
 * correctly, trip the sign-in limit.
 */
export async function saveSessions(accounts: Record<string, string>, { baseURL, password, file, then }: Saving): Promise<void> {
  for (const [index, [name, email]] of Object.entries(accounts).entries()) {
    // Each from its own (documentation-range) address, as different people would
    // be, so setup does not use up the sign-in limit the tests themselves meet.
    const context = await request.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': `192.0.2.${index + 1}` } });
    const { csrfToken } = await (await context.get('/api/auth/csrf')).json();
    const response = await context.post('/api/auth/callback/credentials', { form: { csrfToken, email, password, json: 'true' } });
    if (!response.ok()) throw new Error(`Could not sign in ${email}: HTTP ${response.status()}`);
    await then?.(name, context);
    mkdirSync(path.dirname(file(name)), { recursive: true });
    await context.storageState({ path: file(name) });
    await context.dispose();
  }
}
