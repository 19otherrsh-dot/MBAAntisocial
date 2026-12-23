import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { guessMapping, readRow } from '@/lib/imports/fields';
import { readFile } from '@/lib/imports/read-file';

const fixture = path.join(__dirname, '../fixtures/alumni-list.xlsx');

test('an Excel file is read with every digit, past a title, and its columns recognised', async () => {
  const { headers, rows } = await readFile(new File([readFileSync(fixture)], 'alumni-list.xlsx'));
  assert.deepEqual(headers, ['Full Name', 'Passing Year', 'Email ID', 'Mobile No.', 'Roll No', 'Current Company', 'Blood Group']);
  assert.equal(rows.length, 4);
  const mapping = guessMapping(headers);
  assert.deepEqual(mapping, { name: 0, gradYear: 1, email: 2, phone: 3, rollNumber: 4, employer: 5 });
  const [first, second, , last] = rows.map((row) => readRow(row, mapping));
  assert.ok('fields' in first && 'fields' in second);
  assert.deepEqual([first.fields.name, first.fields.gradYear, first.fields.phone, first.fields.rollNumber], ['Anika Bose', 2012, '9876543210', '12001']);
  assert.equal(second.fields.gradYear, 2013, 'a date is as good as a year');
  assert.ok('problem' in last);
});

test('CSV saved by Excel on Windows keeps its accents, and other files are refused in words', async () => {
  const csv = Uint8Array.from([...'Name;Year\nJos'].map((c) => c.charCodeAt(0)).concat(0xe9, ...[...';2014\n'].map((c) => c.charCodeAt(0))));
  assert.deepEqual((await readFile(new File([csv], 'list.csv'))).rows, [['José', '2014']]);
  await assert.rejects(readFile(new File(['x'], 'list.xls')), /old Excel format/);
  await assert.rejects(readFile(new File(['x'], 'list.pdf')), /Choose an Excel/);
  await assert.rejects(readFile(new File(['not a zip'], 'list.xlsx')), /could not be read/);
  await assert.rejects(readFile(new File(['Name,Year\n'], 'list.csv')), /nobody in that file/);
});
