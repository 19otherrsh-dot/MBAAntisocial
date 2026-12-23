import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Delivery } from '@campus/core/notify/channel';
import { deliverPush, WebPushChannel } from '@campus/core/notify/push';
import { deviceLabel, isPushEndpoint } from '@campus/core/push/endpoint';
import type { PushOutcome, PushSender, PushTarget } from '@campus/core/push/sender';
import type { SubscriptionStore } from '@campus/core/push/subscriptions';

test('push endpoints: only browser vendors, so the server cannot be pointed elsewhere', () => {
  for (const good of [
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-pn1p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/QAbc',
  ]) assert.equal(isPushEndpoint(good), true, good);
  for (const bad of [
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://169.254.169.254/latest/meta-data',
    'https://fcm.googleapis.com.evil.example/x',
    'https://evil.example/?fcm.googleapis.com',
    'https://fcm.googleapis.com@evil.example/x',
    'https://fcm.googleapis.com:8443/x',
    'https://evilpush.apple.com/x',
    'not a url',
  ]) assert.equal(isPushEndpoint(bad), false, bad);
});

test('push devices get a readable name', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'), 'Chrome on Android');
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605 Version/17.5 Mobile Safari/604'), 'Safari on iPhone');
  assert.equal(deviceLabel(''), 'Browser on this device');
});

class FakeSender implements PushSender {
  sent: Array<{ endpoint: string; payload: string }> = [];
  constructor(private readonly outcomes: Record<string, PushOutcome> = {}) {}
  async send(target: PushTarget, payload: string) {
    this.sent.push({ endpoint: target.endpoint, payload });
    return this.outcomes[target.endpoint] ?? 'sent';
  }
}
class FakeStore implements SubscriptionStore {
  constructor(public endpoints: string[]) {}
  async forUser() {
    return this.endpoints.map((endpoint) => ({ endpoint, p256dh: '', auth: '' }));
  }
  async remove(endpoint: string) {
    this.endpoints = this.endpoints.filter((entry) => entry !== endpoint);
  }
}

test('push: a dead device is forgotten, a failing one is kept, and long text is cut to fit', async () => {
  const sender = new FakeSender({ dead: 'gone', flaky: 'failed' });
  const store = new FakeStore(['phone', 'dead', 'flaky']);
  const reached = await deliverPush(sender, store, 'u1', { title: 'T', body: 'x'.repeat(9000), href: '/home', tag: '1' });
  assert.equal(reached, 1);
  assert.deepEqual(store.endpoints, ['phone', 'flaky']);
  assert.ok(sender.sent[0].payload.length < 4000);
});

const delivery = (kind: Delivery['notification']['kind']): Delivery => ({
  notification: { _id: 'n1', kind, title: 'Hello', body: 'There', href: '/sessions' },
  recipient: { id: 'u1', name: 'A', email: 'a@iima.ac.in', prefs: { email: false } },
});

test('push channel: carries what is worth a buzz, never badges, and is silent when not set up', async () => {
  const sender = new FakeSender();
  const channel = new WebPushChannel(sender, new FakeStore(['phone']));
  assert.equal(channel.accepts(delivery('session_reminder')), true);
  assert.equal(channel.accepts(delivery('company_visit')), true);
  assert.equal(channel.accepts(delivery('badge_earned')), false);
  assert.equal(channel.accepts(delivery('question_upvoted')), false);
  await channel.send(delivery('session_reminder'));
  assert.deepEqual(JSON.parse(sender.sent[0].payload), { title: 'Hello', body: 'There', href: '/sessions', tag: 'n1' });
  assert.equal(new WebPushChannel(null, new FakeStore(['phone'])).accepts(delivery('session_reminder')), false);
});
