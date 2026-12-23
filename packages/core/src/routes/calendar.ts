import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, route } from '../api/handler';
import { connect, disconnect } from '../calendars/connections';
import { calendarProvider, calendarProviders } from '../calendars/registry';
import { env } from '../env';
import { institutes } from '../institutes/directory';
import { CalendarConnection } from '../models/CalendarConnection';
import { open, seal } from '../security/secret-box';

/** Compared by hash, so any text of any length is safe to compare. */
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

const COOKIE = 'calendar-connect';
const PATH = '/api/calendar';
const TEN_MINUTES = 600;

/** Which calendar is connected, and which could be. */
const status = route({}, async ({ actor }) => {
  const connection = await CalendarConnection.findOne({ user: actor.id }).lean();
  const current = connection && calendarProvider(connection.provider);
  return ok({
    choices: calendarProviders().map(({ id, label, meetings }) => ({ id, label, meetings })),
    connected: connection && current ? { id: current.id, label: current.label, meetings: current.meetings, broken: Boolean(connection.brokenAt) } : null,
  });
});
export interface CalendarStatus {
  choices: Array<{ id: string; label: string; meetings: string }>;
  connected: { id: string; label: string; meetings: string; broken: boolean } | null;
}

/** The address the person is really at: the app's own, or a college's web address for it. Never whatever a header says. */
async function originOf(request: NextRequest): Promise<string> {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  return host && (await institutes.byHost(host)) ? `https://${host}` : new URL(env.APP_URL).origin;
}

/**
 * Connecting a calendar: off to Google or Microsoft with a secret in a sealed
 * cookie, and back with a code that only that browser, signed in as that
 * person, can use.
 */
export function calendarRoutes(home: string) {
  const back = (origin: string, outcome: 'connected' | 'refused' | 'failed') => {
    const url = new URL(home, origin);
    url.searchParams.set('calendar', outcome);
    const response = NextResponse.redirect(url);
    response.cookies.set(COOKIE, '', { path: PATH, maxAge: 0 });
    return response;
  };

  return {
    status,
    disconnect: route({ rateLimit: 'write' }, async ({ actor }) => {
      await disconnect(actor.id);
      return ok({ done: true });
    }),
    start: route({ query: z.object({ provider: z.string().max(20) }), rateLimit: 'write' }, async ({ actor, query, request }) => {
      const origin = await originOf(request);
      const provider = calendarProvider(query.provider);
      if (!provider) return back(origin, 'failed');
      const [state, verifier] = [randomBytes(24).toString('base64url'), randomBytes(48).toString('base64url')];
      const response = NextResponse.redirect(
        provider.consentUrl({ state, challenge: createHash('sha256').update(verifier).digest('base64url'), redirectUri: `${origin}${PATH}/callback` })
      );
      response.cookies.set(COOKIE, seal(JSON.stringify({ state, verifier, provider: provider.id, user: actor.id })), {
        // `lax`, because the way back is a link followed from another site.
        path: PATH, httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https://'), maxAge: TEN_MINUTES,
      });
      return response;
    }),
    finish: route(
      { query: z.object({ code: z.string().max(4096).optional(), state: z.string().max(200).default(''), error: z.string().max(200).optional() }), rateLimit: 'write' },
      async ({ actor, query, request }) => {
        const origin = await originOf(request);
        const cookie = open(request.cookies.get(COOKIE)?.value ?? '');
        const held = cookie ? (JSON.parse(cookie) as { state: string; verifier: string; provider: string; user: string }) : null;
        const matches = held && held.user === actor.id && same(held.state, query.state);
        if (!matches) return back(origin, 'failed');
        if (query.error || !query.code) return back(origin, 'refused');
        const provider = calendarProvider(held.provider);
        if (!provider) return back(origin, 'failed');
        try {
          const tokens = await provider.exchange({ code: query.code, verifier: held.verifier, redirectUri: `${origin}${PATH}/callback` });
          if (!tokens.refreshToken) return back(origin, 'failed');
          await connect(actor.id, provider, tokens.refreshToken);
        } catch (error) {
          console.error('[calendar] could not connect:', String(error));
          return back(origin, 'failed');
        }
        return back(origin, 'connected');
      }
    ),
  };
}
