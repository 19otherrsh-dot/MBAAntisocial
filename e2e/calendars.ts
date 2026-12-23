import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { CALENDARS } from './places';

/**
 * Stands in for Google Calendar: just enough of it to say yes, be busy, and
 * keep entries. Everyone who connects gets a calendar of their own, which the
 * tests read back at /all.
 */
interface Event {
  id: string;
  summary: string;
  start: { dateTime: string };
  end: { dateTime: string };
  hangoutLink?: string;
}
const calendars = new Map<string, Map<string, Event>>();

createServer(async (request, response) => {
  const url = new URL(request.url!, CALENDARS);
  let raw = '';
  for await (const chunk of request) raw += chunk;
  const send = (status: number, body: unknown = {}) => {
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(status === 204 ? undefined : JSON.stringify(body));
  };

  if (url.pathname === '/all') return send(200, [...calendars.values()].map((events) => [...events.values()]));
  if (url.pathname === '/o/oauth2/v2/auth') {
    // Says yes at once, as someone would.
    const back = new URL(url.searchParams.get('redirect_uri')!);
    back.searchParams.set('state', url.searchParams.get('state')!);
    back.searchParams.set('code', randomUUID());
    return response.writeHead(302, { Location: back.href }).end();
  }
  if (url.pathname === '/token') {
    const form = new URLSearchParams(raw);
    // The code becomes the refresh token, and names the calendar from then on.
    const owner = form.get('refresh_token') ?? form.get('code')!;
    if (!calendars.has(owner)) calendars.set(owner, new Map());
    return send(200, { access_token: owner, refresh_token: owner, expires_in: 3600 });
  }

  const events = calendars.get(request.headers.authorization?.replace('Bearer ', '') ?? '');
  if (!events) return send(401);
  const id = url.pathname.match(/\/events\/(.+)$/)?.[1];
  if (url.pathname === '/calendar/v3/freeBusy') {
    return send(200, { calendars: { primary: { busy: [...events.values()].map(({ start, end }) => ({ start: start.dateTime, end: end.dateTime })) } } });
  }
  if (request.method === 'POST') {
    const { conferenceData, ...event } = JSON.parse(raw) as Event & { conferenceData?: unknown };
    if (events.has(event.id)) return send(409);
    events.set(event.id, { ...event, ...(conferenceData ? { hangoutLink: `https://meet.google.com/${event.id.slice(0, 10)}` } : {}) });
    return send(200, events.get(event.id));
  }
  if (!id || !events.has(id)) return send(404);
  if (request.method === 'DELETE') {
    events.delete(id);
    return send(204);
  }
  if (request.method === 'PATCH') events.set(id, { ...events.get(id)!, ...JSON.parse(raw) });
  return send(200, events.get(id));
}).listen(Number(new URL(CALENDARS).port));
