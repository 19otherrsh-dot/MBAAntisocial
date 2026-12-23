import { env } from '../env';
import { GoogleCalendar } from './google';
import { MicrosoftCalendar } from './microsoft';
import { CALENDAR_IDS, type CalendarId, type CalendarProvider } from './provider';

/** The institute's own directory, when sign-in is pinned to one. */
const tenantOf = (issuer: string | undefined): string => issuer?.match(/^https:\/\/login\.microsoftonline\.com\/([^/]+)/)?.[1] ?? 'common';

/**
 * How each is built from the same keys as "Continue with Google / Microsoft",
 * or null without them. The keys alone do not switch it on: the calendar
 * permissions need setting up with each provider first, so `CALENDAR_SYNC`
 * names the ones that are ready.
 */
const BUILDERS: Record<CalendarId, () => CalendarProvider | null> = {
  google: () => {
    const { AUTH_GOOGLE_ID: id, AUTH_GOOGLE_SECRET: secret } = process.env;
    const stand = env.CALENDAR_STAND_IN;
    return id && secret ? new GoogleCalendar({ id, secret }, fetch, stand ? { accounts: stand, oauth: stand, api: stand } : undefined) : null;
  },
  microsoft: () => {
    const { AUTH_MICROSOFT_ENTRA_ID_ID: id, AUTH_MICROSOFT_ENTRA_ID_SECRET: secret, AUTH_MICROSOFT_ENTRA_ID_ISSUER: issuer } = process.env;
    const stand = env.CALENDAR_STAND_IN;
    return id && secret ? new MicrosoftCalendar({ id, secret, tenant: tenantOf(issuer) }, fetch, stand ? { login: stand, api: stand } : undefined) : null;
  },
};

let built: Map<CalendarId, CalendarProvider> | null = null;

function configured(): Map<CalendarId, CalendarProvider> {
  built ??= new Map(
    CALENDAR_IDS.filter((id) => env.calendarSync.includes(id)).flatMap((id) => {
      const provider = BUILDERS[id]();
      return provider ? [[id, provider] as const] : [];
    })
  );
  return built;
}

export const calendarProviders = (): CalendarProvider[] => [...configured().values()];
export const calendarProvider = (id: string): CalendarProvider | null => configured().get(id as CalendarId) ?? null;

/** For tests. */
export function useCalendarProviders(providers: CalendarProvider[] | null): void {
  built = providers && new Map(providers.map((provider) => [provider.id, provider]));
}
