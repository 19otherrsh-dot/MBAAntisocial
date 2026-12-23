import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holdsFor, openTimes, isTimeZone } from '@campus/core/sessions/times';
import { matchOf, type Wants } from '@campus/core/mentoring/matching';
import { mayMove } from '@campus/core/mentoring/states';
import { mayBecome, nextFor, REFERRAL_STATUS_META, REFERRAL_STATUSES } from '@campus/core/referrals/states';
import { isPdf, tidyName } from '@campus/core/referrals/cvs';
import { helpInWords, helpLevel } from '@campus/core/reputation/levels';
import { rubricFor } from '@campus/core/constants';
import { GoogleCalendar, googleEventId } from '@campus/core/calendars/google';
import { MicrosoftCalendar } from '@campus/core/calendars/microsoft';
import { PermissionGone, type Entry } from '@campus/core/calendars/provider';
import { generateIcs } from '@campus/core/calendar';

const iso = (dates: Date[]) => dates.map((date) => date.toISOString());

test('office hours become start times on the mentor’s own clock', () => {
  // Monday 4 January 2027, six to seven in the evening in Kolkata.
  const times = openTimes({
    hours: [{ day: 1, from: 18 * 60, to: 19 * 60 }], timeZone: 'Asia/Kolkata', minutes: 15, busy: [],
    from: new Date('2027-01-03T00:00:00Z'), to: new Date('2027-01-09T00:00:00Z'),
  });
  assert.deepEqual(iso(times), ['2027-01-04T12:30:00.000Z', '2027-01-04T12:45:00.000Z', '2027-01-04T13:00:00.000Z', '2027-01-04T13:15:00.000Z']);
});

test('they stay put when the clocks change, and the moment moves', () => {
  // London goes forward on 28 March 2027. Six in the evening is 18:00Z before and 17:00Z after.
  const times = openTimes({
    hours: [{ day: 6, from: 18 * 60, to: 18 * 60 + 15 }, { day: 1, from: 18 * 60, to: 18 * 60 + 15 }], timeZone: 'Europe/London', minutes: 15, busy: [],
    from: new Date('2027-03-26T00:00:00Z'), to: new Date('2027-03-31T00:00:00Z'),
  });
  assert.deepEqual(iso(times), ['2027-03-27T18:00:00.000Z', '2027-03-29T17:00:00.000Z']);
});

test('a time that touches something busy is not offered, and one right after it is', () => {
  const times = openTimes({
    hours: [{ day: 1, from: 9 * 60, to: 10 * 60 }], timeZone: 'UTC', minutes: 30,
    busy: [{ start: new Date('2027-01-04T09:10:00Z'), end: new Date('2027-01-04T09:30:00Z') }],
    from: new Date('2027-01-04T00:00:00Z'), to: new Date('2027-01-05T00:00:00Z'),
  });
  assert.deepEqual(iso(times), ['2027-01-04T09:30:00.000Z']);
});

test('nothing is offered outside the window asked about', () => {
  const window = { hours: [{ day: 1, from: 0, to: 1440 }], timeZone: 'UTC', minutes: 30, busy: [] };
  const at = new Date('2027-01-04T10:00:00Z');
  assert.deepEqual(iso(openTimes({ ...window, from: at, to: at })), ['2027-01-04T10:00:00.000Z']);
  assert.equal(openTimes({ ...window, from: new Date('2027-01-05T00:00:00Z'), to: new Date('2027-01-10T23:00:00Z') }).length, 0);
});

test('a booking holds each quarter hour it touches', () => {
  assert.equal(holdsFor(new Date('2027-01-04T10:00:00Z'), new Date('2027-01-04T10:15:00Z')).length, 1);
  assert.equal(holdsFor(new Date('2027-01-04T10:05:00Z'), new Date('2027-01-04T10:35:00Z')).length, 3);
});

test('only real time zones are accepted', () => {
  assert.equal(isTimeZone('America/New_York'), true);
  assert.equal(isTimeZone('Mars/Olympus'), false);
});

test('a match is scored only by things it can explain', () => {
  const wants: Wants = { tracks: ['product'], companies: new Map([['acme', 'Acme']]), city: 'pune' };
  const both = matchOf(wants, { tracks: ['product', 'marketing'], companies: ['Globex', 'Acme Ltd'], companyKeys: ['globex', 'acme'], city: 'Pune' });
  assert.deepEqual(both, { score: 90, reasons: ['Works in product', 'Knows Acme Ltd', 'In Pune'] });
  assert.deepEqual(matchOf(wants, { tracks: ['hr'], companies: [], companyKeys: [], city: '' }), { score: 0, reasons: [] });
});

test('a programme can only be moved by the right person at the right time', () => {
  assert.equal(mayMove('accept', 'mentor', 'requested'), true);
  assert.equal(mayMove('accept', 'student', 'requested'), false);
  assert.equal(mayMove('accept', 'mentor', 'declined'), false);
  assert.equal(mayMove('withdraw', 'student', 'active'), false);
  assert.equal(mayMove('finish', 'student', 'active'), true);
});

test('a referral moves forward only, and a finished one not at all', () => {
  assert.equal(mayBecome('asked', 'accepted', 'author'), true);
  assert.equal(mayBecome('asked', 'accepted', 'student'), false);
  assert.equal(mayBecome('asked', 'offer', 'author'), false);
  assert.equal(mayBecome('referred', 'offer', 'student'), true);
  assert.equal(mayBecome('accepted', 'asked', 'author'), false);
  for (const status of REFERRAL_STATUSES) {
    const moves = [...nextFor(status, 'author'), ...nextFor(status, 'student')];
    assert.equal(moves.length > 0, REFERRAL_STATUS_META[status].open, status);
    // Once it is over the alum has no more use for the CV.
    assert.equal(REFERRAL_STATUS_META[status].cv, REFERRAL_STATUS_META[status].open, status);
  }
});

test('a CV is what it is, not what it says it is', () => {
  assert.equal(isPdf(Buffer.from('%PDF-1.7 …')), true);
  assert.equal(isPdf(Buffer.from('<html>%PDF-')), false);
  assert.equal(tidyName('Résumé "final"\r\nX: y.pdf'), 'Resume finalX y.pdf');
  assert.equal(tidyName('../../etc/passwd'), '....etcpasswd.pdf');
  assert.equal(tidyName('मेरा'), 'CV.pdf');
});

test('help is described only where there is some', () => {
  const none = { sessions: 0, programmes: 0, referrals: 0, questions: 0, resources: 0 };
  assert.equal(helpInWords({ counts: none, total: 0, level: null }), '');
  assert.equal(helpInWords({ counts: { ...none, sessions: 2, referrals: 1 }, total: 3, level: helpLevel(3) }), '2 useful sessions, 1 referral made');
  assert.deepEqual([helpLevel(2), helpLevel(3)?.id, helpLevel(10)?.id, helpLevel(99)?.id], [null, 'helper', 'trusted', 'pillar']);
});

test('a chat is not marked like an interview', () => {
  assert.ok(rubricFor('mock_interview', 'mentor').some(({ key }) => key === 'structure'));
  assert.ok(!rubricFor('career_chat', 'mentor').some(({ key }) => key === 'structure'));
  // What a guest thought of it decides whether it counts as help, so every kind must ask.
  for (const type of ['mock_interview', 'mock_gd', 'resume_review', 'general_qa', 'career_chat', 'check_in'] as const) assert.ok(rubricFor(type, 'mentee').some(({ key }) => key === 'usefulness'), type);
});

test('an invite escapes what the format reserves', () => {
  assert.match(generateIcs({ uid: 'a', title: 'a; b, c', description: '', startTime: new Date(), endTime: new Date() }), /SUMMARY:a\\; b\\, c/);
});

// ───────────── Calendars ─────────────

type Call = { url: string; method: string; headers: Record<string, string>; body: string };
/** Answers in turn, and remembers what it was asked. */
function answers(...replies: Array<[number, unknown]>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method!, headers: init.headers as Record<string, string>, body: String(init.body ?? '') });
    const [status, body] = replies.shift() ?? [500, {}];
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}
const entry: Entry = {
  key: 'slot:user', title: 'Quick chat', description: 'd', location: '', wantsMeeting: true, start: new Date('2027-01-04T10:00:00Z'), end: new Date('2027-01-04T10:15:00Z'),
};

test('Google: asks for as little as it can, and makes one event however often it tries', async () => {
  const google = (fetcher: typeof fetch) => new GoogleCalendar({ id: 'id', secret: 'secret' }, fetcher);
  const consent = new URL(google(fetch).consentUrl({ state: 's', challenge: 'c', redirectUri: 'https://x/cb' }));
  assert.equal(consent.searchParams.get('scope'), 'https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/calendar.freebusy');
  assert.equal(consent.searchParams.get('code_challenge_method'), 'S256');
  assert.match(googleEventId('x'), /^[a-v0-9]{5,}$/);

  const first = answers([200, { id: 'e' }], [200, { id: 'e', hangoutLink: 'https://meet.google.com/abc' }]);
  assert.deepEqual(await google(first.fetcher).create('token', entry), { eventId: 'e', joinUrl: 'https://meet.google.com/abc' });
  assert.equal(JSON.parse(first.calls[0].body).id, googleEventId('slot:user'));
  assert.equal(first.calls[1].method, 'GET', 'looks again when the call was not ready');

  const again = answers([409, {}], [200, { id: 'e', hangoutLink: 'https://meet.google.com/abc' }]);
  assert.equal((await google(again.fetcher).create('token', entry)).joinUrl, 'https://meet.google.com/abc');
  assert.equal(again.calls[1].method, 'PATCH');

  assert.equal(await google(answers([404, {}]).fetcher).update('token', 'e', entry), null);
  await google(answers([410, {}]).fetcher).remove('token', 'e');
  await assert.rejects(google(answers([400, { error: 'invalid_grant' }]).fetcher).refresh('old'), PermissionGone);
  // What was sent never ends up in a log.
  await assert.rejects(google(answers([500, { echo: 'secret' }]).fetcher).refresh('old'), (error: Error) => !error.message.includes('secret'));
});

test('Outlook: only makes a Teams call where the account can, and never rewrites the joining details', async () => {
  const outlook = (fetcher: typeof fetch) => new MicrosoftCalendar({ id: 'id', secret: 'secret', tenant: 'common' }, fetcher);
  const work = answers([200, { defaultOnlineMeetingProvider: 'teamsForBusiness' }], [201, { id: 'm', onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/x' } }]);
  assert.equal((await outlook(work.fetcher).create('token', entry)).joinUrl, 'https://teams.microsoft.com/l/x');
  const sent = JSON.parse(work.calls[1].body);
  assert.deepEqual([sent.isOnlineMeeting, sent.transactionId, sent.start], [true, 'slot:user', { dateTime: '2027-01-04T10:00:00.000', timeZone: 'UTC' }]);

  const personal = answers([200, { defaultOnlineMeetingProvider: 'unknown' }], [201, { id: 'm' }]);
  assert.equal((await outlook(personal.fetcher).create('token', entry)).joinUrl, '');
  assert.equal('isOnlineMeeting' in JSON.parse(personal.calls[1].body), false);

  const change = answers([200, { id: 'm' }]);
  await outlook(change.fetcher).update('token', 'm', entry);
  assert.equal('body' in JSON.parse(change.calls[0].body), false);

  const rows = [['busy', false], ['free', false], ['oof', false], ['tentative', false], ['busy', true]].map(([showAs, isCancelled]) => ({
    showAs, isCancelled, start: { dateTime: '2027-01-04T10:00:00.0000000' }, end: { dateTime: '2027-01-04T11:00:00.0000000' },
  }));
  const busy = await outlook(answers([200, { value: rows }]).fetcher).busy('token', new Date(), new Date());
  assert.equal(busy.length, 2);
  assert.equal(busy[0].start.toISOString(), '2027-01-04T10:00:00.000Z');
});
