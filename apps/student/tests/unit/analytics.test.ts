import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screenFor } from '@campus/core/analytics/events';
import { PostHogSink } from '@campus/core/analytics/sinks';
import { pseudonym } from '@campus/core/analytics/track';

test('screens are named without ids, companies, or query strings', () => {
  assert.equal(screenFor('/home'), 'home');
  assert.equal(screenFor('/companies'), 'companies');
  assert.equal(screenFor('/companies/bain'), 'company');
  assert.equal(screenFor('/something/new'), null);
  assert.equal(screenFor('/'), null);
});

test('a person’s code is stable and does not contain their id', () => {
  const id = '665f1c2ab7e4c90012345678';
  assert.equal(pseudonym(id), pseudonym(id));
  assert.notEqual(pseudonym(id), pseudonym('665f1c2ab7e4c90012345679'));
  assert.ok(!pseudonym(id).includes(id));
});

test('PostHog receives only the event, the code, the campus, and the role', async () => {
  let sent: { url: string; body: Record<string, unknown> } | undefined;
  const request = (async (url: string, init: RequestInit) => {
    sent = { url, body: JSON.parse(String(init.body)) };
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;

  await new PostHogSink('phc_test', 'https://eu.i.posthog.com/', request).send({
    name: 'screen_viewed',
    props: { screen: 'season' },
    person: 'abc',
    campus: 'IIM Ahmedabad',
    role: 'student',
    at: new Date('2026-12-23T00:00:00Z'),
  });
  assert.equal(sent?.url, 'https://eu.i.posthog.com/i/v0/e/');
  assert.deepEqual(sent?.body, {
    api_key: 'phc_test',
    event: 'screen_viewed',
    distinct_id: 'abc',
    timestamp: '2026-12-23T00:00:00.000Z',
    properties: { screen: 'season', campus: 'IIM Ahmedabad', role: 'student', $process_person_profile: false, $geoip_disable: true },
  });
});
