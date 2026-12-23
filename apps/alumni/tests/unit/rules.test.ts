import assert from 'node:assert/strict';
import { test } from 'node:test';
import { batchOf, gradYearOf } from '@campus/core/alumni/batch';
import { compare, keysOf, nameKey } from '@campus/core/alumni/identity';
import { LEVEL_IDS, mayRead, readableWhere, redact, type Owner } from '@campus/core/alumni/visibility';
import { parseCsv, toCsv } from '@campus/core/csv';
import { senderFor, toProvider } from '@campus/core/email';
import { openLink, peekLink, signLink } from '@campus/core/security/signed';
import { audiencesOf, mayWriteTo, parseAudience } from '@campus/core/alumni/audiences';
import { guessMapping, readRow } from '@/lib/imports/fields';
import { ON_MATCH } from '@/lib/imports/merge';

test('graduating years are read the way colleges write them', () => {
  const cases: Array<[string, number | null]> = [
    ['2021', 2021], ['2019-21', 2021], ['2019-2021', 2021], ['2019 – 2021', 2021], ['Batch of 2021', 2021], ['Class of 1998', 1998],
    ['1999-01', 2001], ['1998-2000', 2000], ['2009-12-31', 2009], ['2021-04', 2021], ['31/05/2021', 2021], ['44377', 2021],
    ['', null], ['MBA', null], ['21', null], ['2015 or 2016', null], ['9876543210', null],
  ];
  for (const [text, year] of cases) assert.equal(gradYearOf(text), year, text);
  assert.equal(batchOf(2021), '2019-21');
  assert.equal(batchOf(2001, 2), '1999-01');
});

test('names match whatever their order, titles and accents', () => {
  assert.equal(nameKey('Dr. Sharma, Rahul'), nameKey('rahul  SHARMA'));
  assert.equal(nameKey('José Álvarez'), nameKey('Alvarez Jose'));
  assert.notEqual(nameKey('Rahul Sharma'), nameKey('Rohit Sharma'));
  // Vowel signs carry meaning in Indian scripts and must not be stripped like accents.
  assert.notEqual(nameKey('राम'), nameKey('रमा'));
});

const person = (over = {}) => ({ name: 'Rahul Sharma', email: '', rollNumber: '', programme: '', gradYear: 2015, ...over });

test('two people are the same only when two things agree', () => {
  assert.equal(compare(person({ email: 'r@x.in' }), person({ email: 'R@x.in', gradYear: 2016 })), 'same');
  assert.equal(compare(person({ rollNumber: 'PGP/15-001' }), person({ rollNumber: 'pgp15001', name: 'R. Sharma' })), 'same');
  assert.equal(compare(person(), person()), 'same');
  // A shared address, or a common name, is not enough.
  assert.equal(compare(person({ email: 'office@x.in' }), person({ email: 'office@x.in', name: 'Asha Rao', gradYear: 1999 })), 'maybe');
  assert.equal(compare(person({ rollNumber: '1' }), person({ rollNumber: '2' })), 'different');
  assert.equal(compare(person({ programme: 'MBA' }), person({ programme: 'PhD' })), 'maybe');
  assert.equal(compare(person(), person({ gradYear: 2016 })), 'different');
  assert.equal(compare(person({ rollNumber: '1', programme: 'MBA' }), person({ rollNumber: '1', programme: 'PhD', name: 'Asha Rao' })), 'different');
  assert.ok(keysOf(person({ email: 'r@x.in' })).some((key) => keysOf(person({ email: 'r@x.in', gradYear: 1 })).includes(key)));
});

const owner = (over: Partial<Owner> = {}) => ({
  user: 'them', gradYear: 2015, visibility: { email: 'me', phone: 'batch', employer: 'alumni' }, phone: '98', employer: 'Infosys', jobTitle: 'PM', name: 'A', ...over,
}) as Owner & Record<string, unknown>;

test('a profile shows each reader only what its owner chose', () => {
  const batchmate = { userId: 'b', gradYear: 2015 };
  const other = { userId: 'o', gradYear: 2016 };
  const staff = { userId: 's', gradYear: null };
  assert.equal(redact(batchmate, owner()).phone, '98');
  for (const viewer of [other, staff]) assert.equal('phone' in redact(viewer, owner()), false);
  const shy = redact(other, owner({ visibility: { email: 'me', phone: 'me', employer: 'me' } }));
  assert.equal('employer' in shy || 'jobTitle' in shy, false);
  assert.equal('visibility' in shy, false, 'how private someone is, is private');
  assert.equal(redact({ userId: 'them', gradYear: 2015 }, owner({ visibility: { email: 'me', phone: 'me', employer: 'me' } })).phone, '98');
  assert.equal(mayRead(other, owner({ visibility: { email: 'me', phone: 'oops' as 'me', employer: 'me' } }), 'phone'), false);
});

test('the search rule and the reading rule never disagree', () => {
  const fits = (where: Record<string, unknown>, it: ReturnType<typeof owner>): boolean =>
    Object.entries(where).every(([key, value]) =>
      key === '$or' ? (value as Record<string, unknown>[]).some((part) => fits(part, it)) : key.startsWith('visibility.') ? it.visibility[key.slice(11) as 'phone'] === value : it[key] === value);
  for (const level of LEVEL_IDS) for (const gradYear of [2015, 2016, null]) for (const userId of ['them', 'x']) {
    const viewer = { userId, gradYear };
    const it = owner({ visibility: { email: level, phone: level, employer: level } });
    assert.equal(fits(readableWhere(viewer, 'phone'), it), mayRead(viewer, it, 'phone'), `${level} ${gradYear} ${userId}`);
  }
});

test('a signed link works for one purpose, unchanged', () => {
  const token = signLink('claim', ['id', 'email', '99'], 'a@x.in');
  assert.deepEqual(openLink('claim', token, 'a@x.in'), ['id', 'email', '99']);
  assert.deepEqual(peekLink(token), ['id', 'email', '99']);
  assert.equal(openLink('claim', token, 'b@x.in'), null, 'the address it was for has changed');
  assert.equal(openLink('unsubscribe', token, 'a@x.in'), null);
  const [, signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify(['other', 'email', '99'])).toString('base64url');
  assert.equal(openLink('claim', `${forged}.${signature}`, 'a@x.in'), null);
  for (const junk of ['', '.', 'a.b', 'x']) assert.equal(openLink('claim', junk), null);
});

test('CSV survives commas, quotes, line breaks and other separators', () => {
  const rows = [['Name', 'Note'], ['Rao, Asha', 'said "hi"\nand left'], ['', 'x']];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
  assert.deepEqual(parseCsv('\uFEFFa;b\r\n1;"2;3"\r\n'), [['a', 'b'], ['1', '2;3']]);
  assert.deepEqual(parseCsv('a\tb\n1\t'), [['a', 'b'], ['1', '']]);
  // A cell that a spreadsheet would run is defused; a phone number is left alone.
  assert.match(toCsv([['=HYPERLINK("x")']]), /^"'=/);
  assert.equal(toCsv([['+91 98765 43210']]), '"+91 98765 43210"');
});

test('columns are recognised by the names colleges give them', () => {
  const mapping = guessMapping(['S.No', 'Student Name', 'E-mail ID', 'Mobile No.', 'Year of Birth', 'Batch', 'Current Company', 'Designation']);
  assert.deepEqual(mapping, { name: 1, email: 2, phone: 3, gradYear: 5, employer: 6, jobTitle: 7 });
  assert.deepEqual(guessMapping(['First Name', 'Last Name', 'Passing Year', 'Email (personal)']), { name: 0, lastName: 1, gradYear: 2, email: 3 });
});

test('a row is tidied, and what cannot be read is left out and explained', () => {
  const mapping = { name: 0, lastName: 1, gradYear: 2, email: 3, phone: 4 };
  const good = readRow(['RAHUL', 'SHARMA', '2019-21', ' Rahul@X.in ', '9.87654321E9'], mapping);
  assert.ok('fields' in good);
  assert.deepEqual([good.fields.name, good.fields.gradYear, good.fields.email, good.fields.phone, good.notes], ['Rahul Sharma', 2021, 'rahul@x.in', '9876543210', []]);
  const partly = readRow(['Asha McKenzie', '', '2020', 'n/a', '12'], mapping);
  assert.ok('fields' in partly);
  assert.deepEqual([partly.fields.name, partly.fields.email, partly.fields.phone, partly.notes.length], ['Asha McKenzie', '', '', 2]);
  assert.deepEqual(readRow(['', '', '2020'], mapping), { problem: 'Name is empty' });
  assert.ok('problem' in readRow(['Asha', '', 'soon'], mapping));
});

test('people already on the list are treated the way the college chose', () => {
  const base = { name: 'A', email: 'old@x.in', phone: '', rollNumber: '', programme: '', department: '', gradYear: 2015, employer: '', jobTitle: '', industry: '', city: 'Pune' };
  const file = { ...base, email: 'new@x.in', phone: '9876543210', city: '' };
  assert.deepEqual(ON_MATCH.fill.merge(base, file), { phone: '9876543210' });
  assert.deepEqual(ON_MATCH.replace.merge(base, file), { email: 'new@x.in', phone: '9876543210' }, 'an empty cell never erases');
  assert.deepEqual(ON_MATCH.leave.merge(base, file), {});
});

test('posts go only to groups the writer is in, unless they are the office', () => {
  const chapter = 'a'.repeat(24);
  const alum = { gradYear: 2015, chapters: [chapter], isOffice: false };
  assert.deepEqual(audiencesOf(alum), ['college', 'batch:2015', `chapter:${chapter}`]);
  assert.equal(mayWriteTo(alum, 'batch:2016'), false);
  const office = { gradYear: null, chapters: [], isOffice: true };
  assert.deepEqual(audiencesOf(office), ['college'], 'running the office does not open every batch’s posts');
  assert.equal(mayWriteTo(office, 'batch:2016'), true);
  for (const junk of ['', 'batch', 'batch:x', 'college:1', 'toString', 'batch:2015:1', 'constructor:1']) assert.equal(parseAudience(junk), null, junk);
});

test('a college’s name cannot smuggle anything into the sender', () => {
  assert.match(senderFor({ from: { name: 'IIM "X"\r\nBcc: a@b.c <evil@x>' } }), /^"IIM XBcc: a@b\.c evil@x" <[^<>]+>$/);
  const { html } = toProvider({ to: 'a@b.c', subject: 's', intro: '<b>One</b>\n\nTwo', footnote: 'f', from: { name: 'X', colour: 'red;}' } });
  assert.ok(html.includes('&lt;b&gt;One') && !html.includes('red;}'));
});
