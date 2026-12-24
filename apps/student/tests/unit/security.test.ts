import { test } from 'node:test';
import { demoPassword, isLocalDatabase } from '../../../../scripts/demo-password';
import assert from 'node:assert/strict';
import { authConfig } from '@campus/core/auth.config';
import { hashToken, issueToken } from '@campus/core/tokens';

type JwtParams = Parameters<typeof authConfig.callbacks.jwt>[0];

const baseToken = {
  id: 'u1',
  campus: 'IIM Ahmedabad',
  batch: '2025-27',
  year: 1 as const,
  role: 'student' as const,
  onboardedAt: null,
  authAt: 1,
};

test('a session update cannot set role or campus from the client', () => {
  // The escalation: POST /api/auth/session { data: { role: "admin" } }.
  const token = authConfig.callbacks.jwt({
    token: { ...baseToken },
    trigger: 'update',
    session: { role: 'admin', campus: 'IIM Bangalore', year: 2 },
  } as unknown as JwtParams);

  assert.equal((token as typeof baseToken).role, 'student');
  assert.equal((token as typeof baseToken).campus, 'IIM Ahmedabad');
  assert.equal((token as typeof baseToken).year, 1);
});

test('sign-in copies identity from the authorised user', () => {
  const token = authConfig.callbacks.jwt({
    token: {},
    user: { id: 'u2', campus: 'IIM Ahmedabad', batch: '2024-26', year: 2, role: 'mentor', onboardedAt: null },
  } as unknown as JwtParams) as typeof baseToken;
  assert.equal(token.role, 'mentor');
  assert.ok(token.authAt > 0);
});

test('each sign-in gets its own session id, which step-up grants are bound to', () => {
  const signIn = () =>
    authConfig.callbacks.jwt({
      token: {},
      user: { id: 'u3', campus: 'IIM Ahmedabad', batch: '2024-26', year: 2, role: 'admin', onboardedAt: null },
    } as unknown as JwtParams) as { sid: string };
  const first = signIn().sid;
  assert.match(first, /^[0-9a-f-]{36}$/);
  assert.notEqual(signIn().sid, first);
});

test('emailed tokens: only the hash is stored, and it is not the token', () => {
  const issued = issueToken(60_000);
  assert.equal(issued.tokenHash, hashToken(issued.raw));
  assert.notEqual(issued.tokenHash, issued.raw);
  assert.ok(issued.raw.length >= 40);
  assert.notEqual(issueToken(60_000).raw, issued.raw);
});

test('the demo password everyone can read is refused for a database others can reach', () => {
  for (const uri of ['mongodb://127.0.0.1:27017/x', 'mongodb://localhost/x', 'mongodb://user:p%40ss@mongo:27017/x']) assert.equal(isLocalDatabase(uri), true, uri);
  for (const uri of ['mongodb+srv://u:p@staging.abc.mongodb.net/x', 'mongodb://u:p@10.0.0.5:27017/x', 'mongodb://localhost,db.example.com/x', 'mongodb://localhost@db.example.com/x', '']) assert.equal(isLocalDatabase(uri), false, uri);
  assert.throws(() => demoPassword('SEED_PASSWORD', 'usual', 'mongodb+srv://u:p@staging.abc.mongodb.net/x'), /Set SEED_PASSWORD/);
  assert.equal(demoPassword('SEED_PASSWORD', 'usual', 'mongodb://127.0.0.1/x'), 'usual');
});
