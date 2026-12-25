import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { request } from '@playwright/test';

const READY_MS = 20_000;

/**
 * The status of a page that is the very first thing asked of a server that has
 * just started, as after a quiet night on hosting that sleeps. The server the
 * other tests use has long been awake, and hides what goes wrong then.
 */
export async function firstVisit(port: number, url: string): Promise<number> {
  const next = createRequire(`${process.cwd()}/`).resolve('next/dist/bin/next');
  const server = spawn(process.execPath, [next, 'start', '-p', String(port)], { env: { ...process.env, AUTH_URL: `http://localhost:${port}`, APP_URL: `http://localhost:${port}` }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise<void>((ready, failed) => {
      setTimeout(() => failed(new Error('The server did not start.')), READY_MS).unref();
      server.stdout.on('data', (text: Buffer) => { if (text.includes('Ready')) ready(); });
      server.once('exit', () => failed(new Error('The server stopped.')));
    });
    const visitor = await request.newContext({ baseURL: `http://localhost:${port}`, storageState: { cookies: [], origins: [] } });
    const status = (await visitor.get(url)).status();
    await visitor.dispose();
    return status;
  } finally {
    server.kill();
  }
}
