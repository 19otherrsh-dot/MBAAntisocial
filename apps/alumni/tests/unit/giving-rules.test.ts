/** The arithmetic and wording of giving and of college bills, with nothing else running. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canBuy, standingOf, withTax } from '@campus/core/billing/standing';
import { DONOR_ID_META, isApproved, statementDue, taxNote, taxYearLabel, taxYearOf } from '@campus/core/giving/law';
import { rankBatches } from '@campus/core/giving/read';
import { dueOn, nextDue } from '@campus/core/giving/rhythm';
import { statementRows } from '@campus/core/giving/statement';
import { taxLine } from '@campus/core/payments/gst';

const DAY = 86_400_000;
const on = (day: string) => new Date(`${day}T06:00:00Z`);

test('where a college stands with its bill', () => {
  const now = on('2027-03-10');
  const base = { openedAt: on('2027-01-01'), graceDays: 15, pilot: null, paidUntil: null, transferBy: null };
  const pilot = (startedAt: string, weeks = 8) => ({ startedAt: on(startedAt), weeks });
  assert.equal(standingOf({ ...base, openedAt: null, pilot: pilot('2026-01-01') }, now).state, 'free', 'nobody is asked before charging opens');
  assert.equal(standingOf(base, now).state, 'free', 'nor a college nobody has put on a trial');
  assert.deepEqual([standingOf({ ...base, pilot: pilot('2027-02-01') }, now).state, standingOf({ ...base, pilot: pilot('2027-01-10') }, now).state, standingOf({ ...base, pilot: pilot('2026-12-01') }, now).state], ['trial', 'grace', 'limited']);
  // Over long before charging began: its days of grace start when charging does.
  const late = standingOf({ ...base, openedAt: on('2027-03-05'), pilot: pilot('2026-01-01') }, now);
  assert.deepEqual([late.state, late.limitedAt], ['grace', on('2027-03-20')]);
  // A transfer on its way holds things open.
  assert.equal(standingOf({ ...base, pilot: pilot('2026-12-01'), transferBy: on('2027-03-30') }, now).state, 'grace');
  assert.deepEqual([standingOf({ ...base, paidUntil: on('2027-09-01') }, now).state, standingOf({ ...base, pilot: pilot('2027-03-01'), paidUntil: on('2027-03-01') }, now).trial], ['paid', false]);
  assert.deepEqual([canBuy(standingOf({ ...base, paidUntil: on('2027-09-01') }, now), now), canBuy(standingOf({ ...base, paidUntil: on('2027-05-01') }, now), now)], [false, true]);
});

test('tax on a whole-rupee price comes off again to the paisa', () => {
  for (const rupees of [1, 333, 49_999, 1_25_001]) {
    const line = { label: 'x', quantity: 1, price: withTax(rupees * 100, 18), gstRate: 18 };
    for (const sameState of [true, false]) {
      const { taxable, cgst, sgst, igst, total } = taxLine(line, { registered: true, sameState });
      assert.equal(taxable + cgst + sgst + igst, total);
      assert.ok(Math.abs(taxable - rupees * 100) <= 1, `${rupees}`);
    }
  }
});

test('a promise falls due on the same day each time, and short months do not move it', () => {
  const start = on('2027-01-31');
  assert.deepEqual([1, 2, 3, 13].map((n) => dueOn(start, 'month', n).toISOString().slice(0, 10)), ['2027-02-28', '2027-03-31', '2027-04-30', '2028-02-29']);
  assert.equal(dueOn(on('2028-02-29'), 'year', 1).toISOString().slice(0, 10), '2029-02-28');
  assert.equal(dueOn(start, 'quarter', 1).toISOString().slice(0, 10), '2027-04-30');
  const promise = { startsOn: start, every: 'month' as const, times: 3 };
  // Two missed out of three promised are still owed, oldest first.
  assert.equal(nextDue(promise, 1, on('2027-06-15'))!.toISOString().slice(0, 10), '2027-02-28');
  assert.equal(nextDue(promise, 3, on('2027-06-15')), null);
  // With no end, months gone by are gone.
  assert.equal(nextDue({ ...promise, times: null }, 1, on('2027-06-15'))!.toISOString().slice(0, 10), '2027-06-30');
  assert.equal(nextDue({ ...promise, times: null }, 0, on('2027-01-01'))!.toISOString().slice(0, 10), '2027-01-31');
});

test('what a receipt says about tax promises nothing it should not', () => {
  const gift = { fund: 'main' as const, at: on('2026-12-24'), amount: 500_000, mode: 'electronic' as const, hasId: true, approval: 'AAATI1234F2026', fcra: 'F-1' };
  assert.match(taxNote(gift), /section 133 of the Income-tax Act, 2025.*Form 114.*31 May 2027/);
  assert.match(taxNote({ ...gift, hasId: false }), /add your PAN by 30 April 2027/);
  assert.match(taxNote({ ...gift, approval: '' }), /does not give you a tax deduction/);
  assert.match(taxNote({ ...gift, approvedUntil: on('2026-12-01') }), /does not give you/);
  assert.match(taxNote({ ...gift, mode: 'cash', amount: 200_001 }), /more than ₹2,000 in cash/);
  assert.doesNotMatch(taxNote({ ...gift, mode: 'cash', amount: 200_000 }), /cash/);
  assert.match(taxNote({ ...gift, fund: 'foreign' }), /^Received as a foreign contribution, under FCRA registration F-1\. /);
  assert.equal(isApproved('X', undefined, new Date()), true);
});

test('tax years turn over at midnight in India', () => {
  assert.deepEqual([new Date('2027-03-31T18:29:59Z'), new Date('2027-03-31T18:30:00Z')].map(taxYearOf), [2026, 2027]);
  assert.deepEqual([taxYearLabel(2026), taxYearLabel(2099), statementDue(2026)], ['2026-27', '2099-00', '31 May 2027']);
  // Aadhaar is twelve digits, and nothing here accepts it.
  for (const { shape } of [DONOR_ID_META.pan, DONOR_ID_META.voter]) assert.equal(shape.test('123412341234'), false);
});

test('batches are ranked by how many of them gave, and small numbers are not shown', () => {
  const rows = rankBatches([{ gradYear: 2010, givers: 4, raised: 900_000_000 }, { gradYear: 2012, givers: 10, raised: 100 }, { gradYear: 2014, givers: 6, raised: 5_000 }, { gradYear: 1990, givers: 7, raised: 1 }], new Map([[2010, 5], [2012, 100], [2014, 12], [1990, 3]]));
  assert.deepEqual(rows.map(({ gradYear, share }) => [gradYear, share]), [[1990, 100], [2014, 50], [2012, 10], [2010, null]]);
  assert.deepEqual([rows[3].givers, rows[3].raised], [null, null]);
});

test('the yearly statement adds up each donor, by kind of gift and how it came', () => {
  const donor = { name: 'Asha', email: '', citizen: true, address: '1 Road', city: 'Pune', state: 'Maharashtra', country: 'India', pin: '411001', idType: 'pan' as const, idTail: '234F' };
  const gift = (over: object) => ({ id: 'ABCDE1234F', donor, giftType: 'general' as const, mode: 'electronic' as const, amount: 100, ...over });
  const rows = statementRows([gift({}), gift({ amount: 50 }), gift({ mode: 'cash' }), gift({ giftType: 'corpus' }), gift({ id: 'ZZZZZ9999Z' })]);
  assert.deepEqual(rows.map(({ id, type, mode, amount }) => [id, type.slice(0, 6), mode.slice(0, 4), amount]), [
    ['ABCDE1234F', 'Volunt', 'Elec', 150], ['ABCDE1234F', 'Volunt', 'Cash', 100], ['ABCDE1234F', 'Corpus', 'Elec', 100], ['ZZZZZ9999Z', 'Volunt', 'Elec', 100],
  ]);
  assert.equal(rows[0].code, '1-Permanent Account Number');
  assert.equal(rows[0].address, '1 Road, Pune, Maharashtra 411001, India');
  void DAY;
});
