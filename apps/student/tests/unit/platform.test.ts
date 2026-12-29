import '@campus/core/testing/setup-env';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandCss, contrast, shadesOf } from '@campus/core/branding/palette';
import { defaultInstitute, matchDomain, withEnvDomains } from '@campus/core/institutes/directory';
import { mayUse } from '@campus/core/apps';
import { isMadeUp, mayEmail } from '@campus/core/email';
import { decideSignup, joinable } from '@campus/core/institutes/signup';
import { limitsFor, PLANS } from '@campus/core/plans/registry';
import { collegeFields } from '@campus/core/platform/schemas';

test('any college colour gives readable text, in light and dark', () => {
  for (const colour of ['#ffff00', '#000000', '#ffffff', '#7a1f3d', '#00ff88', '#0b1f4b', '#808080', '#ff6600']) {
    const { light, dark } = shadesOf(colour);
    for (const [shades, surface, page] of [[light, '#ffffff', '#faf9f6'], [dark, '#211f28', '#100f14']] as const) {
      const pairs = [[shades.onAccent, shades.accent], [shades.accentText, surface], [shades.accentText, page], [shades.accentText, shades.accentSoft]];
      for (const [text, background] of pairs) {
        assert.ok(contrast(text, background) >= 4.5, `${colour}: ${text} on ${background} is ${contrast(text, background).toFixed(2)}`);
      }
    }
  }
});

test('a colour is the only thing that can reach the page as CSS', () => {
  assert.equal(brandCss(''), '');
  assert.equal(brandCss('red;}body{display:none'), '');
  assert.match(brandCss('#7a1f3d'), /--accent:#7a1f3d/);
});

test('the most specific domain decides the college, and look-alikes do not match', () => {
  const colleges = [
    { ...defaultInstitute('Main'), emailDomains: ['uni.edu'] },
    { ...defaultInstitute('Business School'), emailDomains: ['bschool.uni.edu'] },
  ];
  assert.equal(matchDomain(colleges, 'a@bschool.uni.edu')?.key, 'Business School');
  assert.equal(matchDomain(colleges, 'a@cs.uni.edu')?.key, 'Main');
  assert.equal(matchDomain(colleges, 'a@notuni.edu'), null);
});

test('a college’s own record wins over a domain in the server settings', () => {
  const colleges = [{ ...defaultInstitute('A'), emailDomains: ['a.edu'] }, defaultInstitute('B')];
  const merged = withEnvDomains(colleges, new Map([['a.edu', 'B'], ['b.edu', 'B']]));
  assert.deepEqual(merged.map((college) => college.emailDomains), [['a.edu'], ['b.edu']]);
});

test('who may sign up on their own', () => {
  const open = defaultInstitute('Open');
  const bound = { ...defaultInstitute('Bound'), emailDomains: ['bound.edu'] };
  const invited = { ...defaultInstitute('Invited'), openSignup: false };
  const paused = { ...open, status: 'paused' as const };

  assert.equal(decideSignup(open, null).allow, true);
  assert.equal(decideSignup(bound, bound).allow, true);
  const refusals: Array<[Parameters<typeof decideSignup>, 'campus' | 'email', RegExp]> = [
    [[null, null], 'campus', /Pick/], [[paused, null], 'campus', /Pick/], [[bound, null], 'email', /institute email/],
    [[open, bound], 'campus', /belongs to Bound/], [[invited, null], 'campus', /by invitation/],
  ];
  for (const [args, field, message] of refusals) {
    const decision = decideSignup(...args);
    assert.ok(!decision.allow && decision.field === field && message.test(decision.message), JSON.stringify(decision));
  }
  assert.deepEqual(joinable([open, bound, invited, paused], 'student').map((college) => college.key), ['Open', 'Bound']);
  assert.deepEqual(joinable([open], 'alumni'), []);
});

test('limits come from the agreement, then the plan, then the server', () => {
  assert.deepEqual(limitsFor({ plan: 'pilot', limits: { members: 10 } }, { ai: 7 }), { ...PLANS.pilot.limits, members: 10, ai: 7 });
  assert.equal(limitsFor({ plan: 'standard', limits: {} }, { ai: 7 }).ai, PLANS.standard.limits.ai);
  assert.equal(limitsFor({ plan: 'standard', limits: { ai: 0 } }, { ai: 7 }).ai, 0, 'zero is a limit, not a gap');
  assert.equal(limitsFor({ plan: 'retired', limits: {} }, { ai: 7 }).members, PLANS.pilot.limits.members);
});

test('the college form refuses what would break the boundary', () => {
  const base = {
    name: 'Test College', emailDomains: ['Test.edu', 'test.edu'], openSignup: false, hosts: [], apps: { student: true, alumni: false },
    programmes: [], departments: [], plan: 'pilot', limits: {}, branding: { logoUrl: '', colour: '' },
  };
  assert.deepEqual(collegeFields.parse(base).emailDomains, ['test.edu']);
  const bad = [
    { emailDomains: ['gmail.com'] }, { emailDomains: ['edu'] }, { hosts: ['https://x.edu'] }, { name: '@platform' }, { plan: 'free' },
    { apps: { student: false, alumni: false } }, { branding: { logoUrl: 'javascript:alert(1)', colour: '' } }, { branding: { logoUrl: '', colour: 'red' } },
    { limits: { members: -1 } }, { limits: { price: 5 } },
  ];
  for (const change of bad) assert.equal(collegeFields.safeParse({ ...base, ...change }).success, false, JSON.stringify(change));
});

test('an app opens for the right people at an open college', () => {
  const both = { status: 'active' as const, apps: { student: true, alumni: true } };
  assert.equal(mayUse('alumni', both, { role: 'alumni' }), true);
  assert.equal(mayUse('alumni', both, { role: 'student' }), false);
  assert.equal(mayUse('student', both, { role: 'alumni' }), true);
  assert.equal(mayUse('alumni', { ...both, apps: { student: true, alumni: false } }, { role: 'admin' }), false);
  assert.equal(mayUse('student', { ...both, status: 'paused' }, { role: 'admin' }), false);
});

test('an address nobody can have is known for one, and a real one never is', () => {
  for (const address of ['nikhil@demo.example', 'a@example', 'B@Load.Example', 'x@y.invalid', 'me@localhost', 'a@b.test']) assert.equal(isMadeUp(address), true, address);
  for (const address of ['a@example.com', 'a@test.edu', 'a@sample.in', 'example@college.ac.in', 'a@example.ac.in', 'test@localhost.in']) assert.equal(isMadeUp(address), false, address);
});

test('staging writes to nobody but the addresses it was given', () => {
  const staging = { isStaging: true, stagingEmailAllow: ['me@example.com', 'team.example.org'] };
  assert.equal(mayEmail('Me@Example.com', staging), true);
  assert.equal(mayEmail('anyone@team.example.org', staging), true);
  assert.equal(mayEmail('student@iima.ac.in', staging), false);
  assert.equal(mayEmail('x@evilteam.example.org', staging), false);
  assert.equal(mayEmail('student@iima.ac.in', { isStaging: true, stagingEmailAllow: [] }), false);
  assert.equal(mayEmail('student@iima.ac.in', { isStaging: false, stagingEmailAllow: [] }), true);
});
