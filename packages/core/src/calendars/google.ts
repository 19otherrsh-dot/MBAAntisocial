import { createHash } from 'node:crypto';
import type { Interval } from '../sessions/times';
import { request, safeLink, tokensFrom, type CalendarProvider, type Entry, type Fetch, type Saved, type Tokens } from './provider';

const HOME = { accounts: 'https://accounts.google.com', oauth: 'https://oauth2.googleapis.com', api: 'https://www.googleapis.com' };
/** The least that does the job: entries in their own calendars, and when they are busy but not with what. */
const SCOPES = ['calendar.events.owned', 'calendar.freebusy'].map((name) => `https://www.googleapis.com/auth/${name}`).join(' ');

/** Google lets the caller choose the id: letters a to v and digits, which hex is. */
export const googleEventId = (key: string): string => createHash('sha256').update(key).digest('hex');

export class GoogleCalendar implements CalendarProvider {
  readonly id = 'google';
  readonly label = 'Google Calendar';
  readonly meetings = 'Google Meet';

  constructor(
    private readonly client: { id: string; secret: string },
    private readonly fetcher: Fetch = fetch,
    private readonly hosts: typeof HOME = HOME
  ) {}

  consentUrl({ state, challenge, redirectUri }: { state: string; challenge: string; redirectUri: string }): string {
    const params = new URLSearchParams({
      client_id: this.client.id, redirect_uri: redirectUri, response_type: 'code', scope: SCOPES, state,
      code_challenge: challenge, code_challenge_method: 'S256',
      // Without both of these there is no refresh token on a second connection.
      access_type: 'offline', prompt: 'consent',
    });
    return `${this.hosts.accounts}/o/oauth2/v2/auth?${params}`;
  }

  private async token(form: Record<string, string>): Promise<Tokens> {
    const { body } = await request(this.fetcher, `${this.hosts.oauth}/token`, { form: { client_id: this.client.id, client_secret: this.client.secret, ...form } });
    return tokensFrom(body);
  }
  exchange({ code, verifier, redirectUri }: { code: string; verifier: string; redirectUri: string }) {
    return this.token({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri });
  }
  refresh(refreshToken: string) {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }
  async revoke(refreshToken: string) {
    await request(this.fetcher, `${this.hosts.oauth}/revoke`, { form: { token: refreshToken }, expected: [400] });
  }

  async busy(accessToken: string, from: Date, to: Date): Promise<Interval[]> {
    const { body } = await request(this.fetcher, `${this.hosts.api}/calendar/v3/freeBusy`, {
      accessToken, json: { timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] },
    });
    const calendars = body.calendars as Record<string, { busy?: Array<{ start: string; end: string }> }> | undefined;
    return Object.values(calendars ?? {}).flatMap((calendar) => (calendar.busy ?? []).map(({ start, end }) => ({ start: new Date(start), end: new Date(end) })));
  }

  private readonly events = (path = '') => `${this.hosts.api}/calendar/v3/calendars/primary/events${path}`;
  private readonly shape = (entry: Entry) => ({
    summary: entry.title, description: entry.description, location: entry.location,
    start: { dateTime: entry.start.toISOString() }, end: { dateTime: entry.end.toISOString() },
    status: 'confirmed',
  });
  private readonly saved = (body: Record<string, unknown>): Saved => ({ eventId: String(body.id), joinUrl: safeLink(body.hangoutLink) });

  async create(accessToken: string, entry: Entry): Promise<Saved> {
    const eventId = googleEventId(entry.key);
    const meeting = entry.wantsMeeting
      ? { conferenceData: { createRequest: { requestId: eventId, conferenceSolutionKey: { type: 'hangoutsMeet' } } } }
      : {};
    const { status, body } = await request(this.fetcher, this.events('?conferenceDataVersion=1'), {
      accessToken, json: { id: eventId, ...this.shape(entry), ...meeting }, expected: [409],
    });
    // Already there from an earlier try whose answer was lost, or one they deleted: bring it up to date.
    if (status === 409) return (await this.update(accessToken, eventId, entry)) ?? { eventId, joinUrl: '' };
    // A call can take a moment to be made.
    if (entry.wantsMeeting && !body.hangoutLink) return this.saved((await request(this.fetcher, this.events(`/${eventId}`), { accessToken })).body);
    return this.saved(body);
  }

  async update(accessToken: string, eventId: string, entry: Entry): Promise<Saved | null> {
    const { status, body } = await request(this.fetcher, this.events(`/${encodeURIComponent(eventId)}`), {
      method: 'PATCH', accessToken, json: this.shape(entry), expected: [404, 410],
    });
    return status === 404 || status === 410 ? null : this.saved(body);
  }

  async remove(accessToken: string, eventId: string): Promise<void> {
    await request(this.fetcher, this.events(`/${encodeURIComponent(eventId)}`), { method: 'DELETE', accessToken, expected: [404, 410] });
  }
}
