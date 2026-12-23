import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RunView } from '@campus/core/events/manage';
import { draftOf, emptyDraft, newTicket, toRequest } from '../../src/components/organise/form';
import { hashOf, matching, noteFor, withNotes, type Guest } from '../../src/lib/door/list';

const guest = (over: Partial<Guest> = {}): Guest => ({ id: 'a', hash: 'h', name: 'Ishaan Gupta', with: '', type: 'Alum', inAt: null, doorAt: null, ...over });

test('a phone recognises exactly the tickets the server issued', async () => {
  process.env.AUTH_SECRET ??= 'a-secret-for-tests-that-is-long-enough';
  process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/unused';
  const { ticketCode, codeHash } = await import('@campus/core/events/checkin');
  // Codes can hold any of the characters their encoding allows, so more than one is tried.
  for (let n = 0; n < 50; n += 1) {
    const code = ticketCode(n.toString(16).padStart(24, '0'));
    assert.equal(await hashOf(code), codeHash(code), code);
  }
  for (const other of ['', 'https://example.com/menu', 'x'.repeat(5000), '../../etc/passwd']) assert.equal(await hashOf(other), null);
});

test('this phone’s notes show at once, unless another door has said something later', () => {
  const people = [guest(), guest({ id: 'b', doorAt: '2026-01-01T10:05:00.000Z', inAt: null })];
  const seen = withNotes(people, [{ person: 'a', in: true, at: '2026-01-01T10:00:00.000Z' }, { person: 'b', in: true, at: '2026-01-01T10:00:00.000Z' }]);
  assert.equal(seen[0].inAt, '2026-01-01T10:00:00.000Z');
  assert.equal(seen[1].inAt, null);
});

test('a note is later than what it corrects, even on a phone with a slow clock', () => {
  const note = noteFor(guest({ inAt: '2026-01-01T10:00:00.000Z', doorAt: '2026-01-01T10:00:00.000Z' }), false, new Date('2026-01-01T09:00:00Z'));
  assert.ok(note.at > '2026-01-01T10:00:00.000Z');
  assert.equal(note.in, false);
});

test('people are found by any part of their name, or of whoever brought them', () => {
  const people = [guest(), guest({ id: 'b', name: 'Rhea', with: 'Ishaan Gupta' }), guest({ id: 'c', name: 'Lakshmi Menon' })];
  assert.deepEqual(matching(people, 'gup ish').map(({ id }) => id), ['a', 'b']);
  assert.equal(matching(people, '  ').length, 3);
});

test('the event form sends money in paise, and an amount that makes no sense as one that is refused', () => {
  const draft = { ...emptyDraft(), startsAt: '2026-01-10T19:00', endsAt: '2026-01-10T22:00', tickets: [{ ...newTicket('alum', 'x'), price: '1,180.50', memberPrice: 'lots' }] };
  const sent = toRequest(draft);
  assert.equal(sent.ticketTypes[0].price, 118_050);
  assert.equal(sent.ticketTypes[0].memberPrice, -1);
  assert.equal(sent.closesAt, sent.startsAt);
  assert.deepEqual(toRequest({ ...draft, audience: 'batches', batches: '2015, 2016' }).audiences, ['batch:2015', 'batch:2016']);
});

test('opening an event to change it and saving it untouched changes nothing', () => {
  const at = (hour: number) => new Date(2026, 0, 10, hour);
  const event = {
    title: 'Reunion', kind: 'reunion', about: '', startsAt: at(19), endsAt: at(22), venue: 'Lawn', city: '', state: '', link: '', chapterId: null, audiences: ['batch:2015'], capacity: 10, maxGuests: 0, closesAt: at(18), refundUntil: at(12),
    ticketTypes: [{ id: 't', name: 'Alum', who: 'alum', price: 50_000, memberPrice: null, gstRate: 18, limit: 0, taken: 2 }],
  } as unknown as RunView;
  const sent = toRequest(draftOf(event));
  assert.deepEqual([sent.closesAt, sent.refundUntil, sent.audiences, sent.chapter], [at(18).toISOString(), at(12).toISOString(), ['batch:2015'], null]);
  assert.deepEqual(sent.ticketTypes, [{ id: 't', name: 'Alum', who: 'alum', price: 50_000, memberPrice: null, gstRate: 18, limit: 0 }]);
});
