/** Uploading a college's list: checking, importing, duplicates, undoing, and keeping colleges apart. */
import assert from 'node:assert/strict';
import { isolatedDatabase, it } from '@campus/core/testing/db';
import { helpers, load, status, type Lib } from './support';

let lib: Lib;
isolatedDatabase('alumni-imports', async () => { lib = await load(); });
const { college, office, upload, drain, tokenOf } = helpers(() => lib);

const HEAD = ['Name', 'Batch', 'Email', 'Mobile', 'Roll', 'Company'];
const MAP = { name: 0, gradYear: 1, email: 2, phone: 3, rollNumber: 4, employer: 5 };
const list = (campus: string) => lib.Record.find({ campus }).sort({ name: 1 }).lean();

it('a list is checked before anything changes, then imported', async () => {
  const by = await office(await college('Import A'));
  const { id, progress } = await upload(by, HEAD, [
    ['ASHA RAO', '2013-15', 'asha@x.in', '9876543210', 'P1', 'Infosys'],
    ['Rahul Sharma', '2015', 'not an email', '', 'P2', ''],
    ['', '2015', 'nobody@x.in', '', '', ''],
    ['Rao, Asha', '2015', 'asha@x.in', '', '', ''],
    ['Vikram Iyer', 'soon', '', '', '', ''],
  ], MAP, 'fill', false);
  assert.equal(progress.status, 'ready');
  assert.deepEqual(progress.counts, { new: 2, update: 0, same: 0, repeat: 1, problem: 2 });
  assert.equal(progress.withNotes, 1);
  assert.match(progress.samples!.repeat[0].notes[0], /row 2/);
  assert.equal((await list('Import A')).length, 0, 'checking must not import');

  await lib.importing.applyImport(by.campus, id);
  await drain();
  const records = await list('Import A');
  assert.deepEqual(records.map(({ name, gradYear, email }) => [name, gradYear, email]), [['Asha Rao', 2015, 'asha@x.in'], ['Rahul Sharma', 2015, '']]);

  const { csv } = await lib.importing.problemFile(by.campus, id);
  assert.equal(csv.split('\n').length, 1 + 4, 'headings, two problems, one repeat, one with something left out');
  assert.match(csv, /Name is empty/);
  const [entry] = await lib.Audit.find({ campus: 'Import A', action: 'records.imported' }).lean();
  assert.equal(entry.detail?.new, 2);
});

it('importing again updates people instead of adding them twice, and can be undone', async () => {
  const by = await office(await college('Import B'));
  await upload(by, HEAD, [['Asha Rao', '2015', 'asha@x.in', '', 'P1', 'Infosys'], ['Rahul Sharma', '2015', '', '', 'P2', '']], MAP);
  const second = await upload(by, HEAD, [
    ['Asha Rao', '2015', 'asha@new.in', '9876543210', 'P1', 'TCS'],
    ['Rahul Sharma', '2015', '', '', 'P2', ''],
    ['Meera Nair', '2016', 'meera@x.in', '', 'P3', ''],
    ['Dev Patel', '2016', 'dev@x.in', '', 'P4', ''],
  ], MAP, 'replace');
  assert.deepEqual(second.progress.counts, { new: 2, update: 1, same: 1, repeat: 0, problem: 0 });
  const find = (name: string) => lib.Record.findOne({ campus: 'Import B', name }).lean();
  assert.deepEqual([(await find('Asha Rao'))!.email, (await find('Asha Rao'))!.employer], ['asha@new.in', 'TCS']);

  // Someone joins, and staff correct a phone number, before the import is undone.
  const meera = (await find('Meera Nair'))!;
  await lib.claims.claimAsNewcomer(tokenOf(lib.links.claimUrl(meera, 'email')), { name: 'Meera Nair', email: '', password: 'a long password', corrections: {}, choices: { directory: true, college_email: false }, language: 'en' });
  await lib.Record.updateOne({ campus: 'Import B', name: 'Asha Rao' }, { $set: { phone: '1112223334' } });

  await lib.importing.undoImport(by.campus, second.id);
  await drain();
  const asha = (await find('Asha Rao'))!;
  assert.deepEqual([asha.email, asha.employer, asha.phone], ['asha@x.in', 'Infosys', '1112223334'], 'a correction made since is kept');
  assert.ok(asha.keys.includes('e:asha@x.in') && !asha.keys.includes('e:asha@new.in'));
  assert.equal(await find('Dev Patel'), null);
  assert.ok(await find('Meera Nair'), 'someone who joined is not deleted');
  assert.equal((await lib.importing.importProgress(by.campus, second.id)).status, 'undone');
});

it('a slice done twice has the same result as once', async () => {
  const by = await office(await college('Import C'));
  const { id } = await upload(by, HEAD, [['Asha Rao', '2015', 'asha@x.in', '', 'P1', '']], MAP);
  await upload(by, HEAD, [['Asha Rao', '2015', 'asha@x.in', '98765432', 'P1', 'TCS'], ['New Person', '2015', '', '', 'P9', '']], MAP);
  // As if the server had stopped after writing and before saying so.
  await lib.imports.default.updateMany({ campus: 'Import C', _id: { $ne: id } }, { $set: { status: 'importing', active: true } });
  const again = await lib.imports.default.findOne({ campus: 'Import C', status: 'importing' }).lean();
  await lib.queue.enqueue({ type: 'alumni-import-apply', payload: { importId: String(again!._id) } });
  await drain();
  assert.equal(await lib.Record.countDocuments({ campus: 'Import C' }), 2);
  await lib.importing.undoImport(by.campus, String(again!._id));
  await drain();
  const [asha, ...rest] = await list('Import C');
  assert.deepEqual([asha.phone, asha.employer, rest.length], ['', '', 0], 'and it can still be undone');
});

it('one import at a time, retried rows are stored once, and a short upload is refused', async () => {
  const by = await office(await college('Import D'));
  const { id } = await lib.importing.startImport(by, { fileName: 'a.csv', headers: HEAD, rowCount: 2 });
  await assert.rejects(lib.importing.startImport(by, { fileName: 'b.csv', headers: HEAD, rowCount: 1 }), status(409));
  const row = ['Asha', '2015', '', '', '', ''];
  await lib.importing.addRows(by.campus, id, 0, [row]);
  await lib.importing.addRows(by.campus, id, 0, [row]);
  await assert.rejects(lib.importing.checkImport(by.campus, id, MAP, 'fill'), /Only 1 of 2/);
  await assert.rejects(lib.importing.addRows(by.campus, id, 1, [row, row]), status(400));
  await lib.importing.discardImport(by.campus, id);
  assert.equal(await lib.imports.AlumniImportRow.countDocuments({ campus: 'Import D' }), 0);
  await lib.importing.startImport(by, { fileName: 'b.csv', headers: HEAD, rowCount: 1 });
});

it('one college cannot see or touch another’s import, and matching stays inside a college', async () => {
  const a = await office(await college('Import E'));
  const b = await office(await college('Import F'));
  const row = [['Asha Rao', '2015', 'asha@x.in', '', 'P1', 'Infosys']];
  const { id } = await upload(a, HEAD, row, MAP);
  const calls: Array<() => Promise<unknown>> = [
    () => lib.importing.importProgress(b.campus, id), () => lib.importing.addRows(b.campus, id, 0, row), () => lib.importing.undoImport(b.campus, id),
    () => lib.importing.problemFile(b.campus, id), () => lib.importing.checkImport(b.campus, id, MAP, 'fill'), () => lib.importing.applyImport(b.campus, id),
  ];
  for (const call of calls) await assert.rejects(call(), status(404));
  await assert.rejects(lib.importing.discardImport(b.campus, id));
  assert.deepEqual((await upload(b, HEAD, row, MAP)).progress.counts.new, 1);
  assert.equal(await lib.Record.countDocuments({ campus: 'Import E' }), 1);
});

it('a list that would go past the plan is refused before it starts', async () => {
  const by = await office(await college('Import G'));
  await lib.Institute.updateOne({ key: 'Import G' }, { $set: { limits: { records: 1 } } });
  lib.institutes.forget();
  await assert.rejects(upload(by, HEAD, [['A One', '2015', '', '', '', ''], ['B Two', '2015', '', '', '', '']], MAP), status(403));
  assert.equal(await lib.Record.countDocuments({ campus: 'Import G' }), 0);
});
