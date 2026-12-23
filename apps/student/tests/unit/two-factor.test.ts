import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, seal } from '@campus/core/security/secret-box';
import { generateRecoveryCodes } from '@campus/core/security/two-factor';

test('sealed secrets round-trip, and each seal is different', () => {
  const a = seal('JBSWY3DPEHPK3PXP');
  const b = seal('JBSWY3DPEHPK3PXP');
  assert.notEqual(a, b);
  assert.equal(open(a), 'JBSWY3DPEHPK3PXP');
  assert.equal(open(b), 'JBSWY3DPEHPK3PXP');
});

test('a tampered or foreign value does not open', () => {
  const sealed = seal('secret');
  const [version, iv, tag, body] = sealed.split('.');
  const flipped = body.slice(0, -2) + (body.endsWith('A') ? 'BA' : 'AA');
  assert.equal(open([version, iv, tag, flipped].join('.')), null);
  assert.equal(open('v2.x.y.z'), null);
  assert.equal(open('not sealed'), null);
});

test('recovery codes are ten distinct, readable codes', () => {
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  for (const code of codes) assert.match(code, /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
});
