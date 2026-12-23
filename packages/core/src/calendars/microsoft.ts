import type { Interval } from '../sessions/times';
import { request, safeLink, tokensFrom, type CalendarProvider, type Entry, type Fetch, type Saved, type Tokens } from './provider';

const HOME = { login: 'https://login.microsoftonline.com', api: 'https://graph.microsoft.com' };
const SCOPES = 'offline_access Calendars.ReadWrite';
/** How Outlook marks time that is not free. Tentative ones are left bookable. */
const BUSY = new Set(['busy', 'oof']);

const utc = (date: Date) => ({ dateTime: date.toISOString().replace('Z', ''), timeZone: 'UTC' });

export class MicrosoftCalendar implements CalendarProvider {
  readonly id = 'microsoft';
  readonly label = 'Outlook Calendar';
  readonly meetings = 'Microsoft Teams';

  constructor(
    private readonly client: { id: string; secret: string; tenant: string },
    private readonly fetcher: Fetch = fetch,
    private readonly hosts: typeof HOME = HOME
  ) {}

  consentUrl({ state, challenge, redirectUri }: { state: string; challenge: string; redirectUri: string }): string {
    const params = new URLSearchParams({
      client_id: this.client.id, redirect_uri: redirectUri, response_type: 'code', response_mode: 'query', scope: SCOPES, state,
      code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
    });
    return `${this.hosts.login}/${this.client.tenant}/oauth2/v2.0/authorize?${params}`;
  }

  private async token(form: Record<string, string>): Promise<Tokens> {
    const { body } = await request(this.fetcher, `${this.hosts.login}/${this.client.tenant}/oauth2/v2.0/token`, {
      form: { client_id: this.client.id, client_secret: this.client.secret, scope: SCOPES, ...form },
    });
    return tokensFrom(body);
  }
  exchange({ code, verifier, redirectUri }: { code: string; verifier: string; redirectUri: string }) {
    return this.token({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri });
  }
  refresh(refreshToken: string) {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }
  /** Microsoft has no call for this. People do it at myapps.microsoft.com; forgetting the token is our half. */
  async revoke() {}

  async busy(accessToken: string, from: Date, to: Date): Promise<Interval[]> {
    const params = new URLSearchParams({ startDateTime: from.toISOString(), endDateTime: to.toISOString(), $select: 'start,end,showAs,isCancelled', $top: '250' });
    const { body } = await request(this.fetcher, `${this.hosts.api}/v1.0/me/calendar/calendarView?${params}`, {
      accessToken, headers: { Prefer: 'outlook.timezone="UTC"' },
    });
    type Row = { start: { dateTime: string }; end: { dateTime: string }; showAs?: string; isCancelled?: boolean };
    // The times come without a zone, which `Prefer` has made UTC.
    const at = (value: string) => new Date(value.endsWith('Z') ? value : `${value}Z`);
    return ((body.value as Row[] | undefined) ?? [])
      .filter((row) => !row.isCancelled && BUSY.has(row.showAs ?? 'busy'))
      .map((row) => ({ start: at(row.start.dateTime), end: at(row.end.dateTime) }));
  }

  private readonly saved = (body: Record<string, unknown>): Saved => ({
    eventId: String(body.id), joinUrl: safeLink((body.onlineMeeting as { joinUrl?: string } | null | undefined)?.joinUrl),
  });
  /** Without the description: rewriting it wipes the joining details Outlook keeps there. */
  private readonly shape = (entry: Entry) => ({
    subject: entry.title, start: utc(entry.start), end: utc(entry.end), location: { displayName: entry.location },
  });

  async create(accessToken: string, entry: Entry): Promise<Saved> {
    const { body } = await request(this.fetcher, `${this.hosts.api}/v1.0/me/events`, {
      accessToken,
      json: {
        ...this.shape(entry), body: { contentType: 'text', content: entry.description }, transactionId: entry.key,
        ...(entry.wantsMeeting ? await this.meetingFor(accessToken) : {}),
      },
    });
    return this.saved(body);
  }

  /** Not every account can make Teams calls; personal ones often cannot. */
  private async meetingFor(accessToken: string) {
    const { body } = await request(this.fetcher, `${this.hosts.api}/v1.0/me/calendar?$select=defaultOnlineMeetingProvider`, { accessToken });
    const provider = body.defaultOnlineMeetingProvider;
    return typeof provider === 'string' && provider !== 'unknown' ? { isOnlineMeeting: true, onlineMeetingProvider: provider } : {};
  }

  async update(accessToken: string, eventId: string, entry: Entry): Promise<Saved | null> {
    const { status, body } = await request(this.fetcher, `${this.hosts.api}/v1.0/me/events/${encodeURIComponent(eventId)}`, {
      method: 'PATCH', accessToken, json: this.shape(entry), expected: [404],
    });
    return status === 404 ? null : this.saved(body);
  }

  async remove(accessToken: string, eventId: string): Promise<void> {
    await request(this.fetcher, `${this.hosts.api}/v1.0/me/events/${encodeURIComponent(eventId)}`, { method: 'DELETE', accessToken, expected: [404] });
  }
}
