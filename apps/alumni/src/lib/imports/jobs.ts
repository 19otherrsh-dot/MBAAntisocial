import { Types, type AnyBulkWriteOperation } from 'mongoose';
import type { JobHandler } from '@campus/core/jobs/queue';
import { compare, keysOf } from '@campus/core/alumni/identity';
import AlumniImport, { AlumniImportRow, type IAlumniImport, type IAlumniImportRow, type ImportCounts, type RowOutcome } from '@campus/core/models/AlumniImport';
import AlumniRecord, { type IAlumniRecord, type RecordFields } from '@campus/core/models/AlumniRecord';
import { recordAudit } from '@campus/core/audit';
import { readRow } from './fields';
import { ON_MATCH, type OnMatch } from './merge';

/**
 * The slow parts of an import, done in the background a slice at a time. Each
 * can stop at any row and be picked up by another server, and doing a slice
 * twice has the same result as doing it once.
 */
const SLICE = 500;
/** So requests are answered between slices when the same server does both. */
const breathe = () => new Promise<void>((resolve) => setImmediate(resolve));

interface Payload {
  importId: string;
}

interface Read {
  row: IAlumniImportRow;
  fields: RecordFields;
  keys: string[];
  notes: string[];
}

function byKey<T extends { keys: string[] }>(items: readonly T[]): (keys: string[]) => T[] {
  const index = new Map<string, T[]>();
  for (const item of items) for (const key of item.keys) index.set(key, [...(index.get(key) ?? []), item]);
  return (keys) => [...new Set(keys.flatMap((key) => index.get(key) ?? []))];
}

const pickMatch = <T extends IAlumniRecord>(fields: RecordFields, candidates: T[]) => {
  const ranked = candidates.map((record) => ({ record, likeness: compare(fields, record) }));
  return ranked.find(({ likeness }) => likeness === 'same') ?? ranked.find(({ likeness }) => likeness === 'maybe') ?? null;
};

const recordsFor = (campus: string, keys: string[]) =>
  AlumniRecord.find({ campus, keys: { $in: keys } }).lean<IAlumniRecord[]>();

async function eachSlice(
  importId: string,
  filter: Record<string, unknown>,
  { cursor, save, shouldStop }: Parameters<JobHandler['run']>[1],
  work: (rows: IAlumniImportRow[]) => Promise<void>
): Promise<'finished' | 'paused'> {
  let line = typeof cursor === 'number' ? cursor : 0;
  for (;;) {
    const rows = await AlumniImportRow.find({ importId, ...filter, line: { $gt: line } }).sort({ line: 1 }).limit(SLICE).lean<IAlumniImportRow[]>();
    if (rows.length === 0) return 'finished';
    await work(rows);
    line = rows[rows.length - 1].line;
    await save(line, rows.length);
    if (shouldStop()) return 'paused';
    await breathe();
  }
}

/** Runs one stage, and moves the import on when it is finished. A discarded import has no document, so its job just ends. */
function stage(
  type: string,
  during: IAlumniImport['status'],
  filter: Record<string, unknown>,
  work: (doc: IAlumniImport, rows: IAlumniImportRow[]) => Promise<void>,
  finish: (doc: IAlumniImport) => Promise<void>
): JobHandler<Payload> {
  return {
    type,
    async run({ importId }, context) {
      const doc = await AlumniImport.findOne({ _id: importId, status: during }).lean<IAlumniImport>();
      if (!doc) return { done: true };
      if ((await eachSlice(importId, filter, context, (rows) => work(doc, rows))) === 'paused') return { done: false };
      await finish(doc);
      return { done: true };
    },
  };
}

/* ───────────────────────── Checking ───────────────────────── */

async function check(doc: IAlumniImport, rows: IAlumniImportRow[]): Promise<void> {
  const outcomes: Array<{ row: IAlumniImportRow; outcome: RowOutcome; keys: string[]; notes: string[]; record?: Types.ObjectId }> = [];
  const people: Read[] = [];
  for (const row of rows) {
    const read = readRow(row.cells, doc.mapping);
    if ('problem' in read) outcomes.push({ row, outcome: 'problem', keys: [], notes: [read.problem] });
    else people.push({ row, fields: read.fields, notes: read.notes, keys: keysOf(read.fields) });
  }

  const keys = [...new Set(people.flatMap((person) => person.keys))];
  const [records, earlier] = await Promise.all([
    recordsFor(doc.campus, keys),
    AlumniImportRow.find({ importId: doc._id, keys: { $in: keys }, line: { $lt: rows[0].line } }).lean<IAlumniImportRow[]>(),
  ]);
  const onList = byKey(records);
  const inFile = byKey([
    ...earlier.flatMap((row) => {
      const read = readRow(row.cells, doc.mapping);
      return 'problem' in read ? [] : [{ row, fields: read.fields, keys: row.keys, notes: [] }];
    }),
    ...people,
  ]);

  for (const { row, fields, notes, keys: own } of people) {
    const twin = inFile(own).find((other) => other.row.line < row.line && compare(fields, other.fields) === 'same');
    if (twin) {
      outcomes.push({ row, outcome: 'repeat', keys: own, notes: [`The same person as row ${twin.row.line}`] });
      continue;
    }
    const match = pickMatch(fields, onList(own));
    if (match?.likeness === 'same') {
      const change = ON_MATCH[doc.onMatch as OnMatch].merge(match.record, fields);
      outcomes.push({ row, outcome: Object.keys(change).length ? 'update' : 'same', keys: own, notes, record: match.record._id });
    } else {
      const doubt = match ? [`Like ${match.record.name} (${match.record.gradYear}), who is already on your list. Added separately.`] : [];
      outcomes.push({ row, outcome: 'new', keys: own, notes: [...notes, ...doubt] });
    }
  }

  await AlumniImportRow.bulkWrite(
    outcomes.map(({ row, outcome, keys: own, notes, record }) => ({
      updateOne: { filter: { _id: row._id }, update: { $set: { outcome, keys: own, notes, ...(record ? { record } : {}) }, ...(record ? {} : { $unset: { record: 1 } }) } },
    })),
    { ordered: false }
  );
}

async function countRows(importId: Types.ObjectId) {
  const [groups, withNotes] = await Promise.all([
    AlumniImportRow.aggregate<{ _id: keyof ImportCounts; n: number }>([{ $match: { importId } }, { $group: { _id: '$outcome', n: { $sum: 1 } } }]),
    AlumniImportRow.countDocuments({ importId, outcome: { $in: ['new', 'update', 'same'] }, 'notes.0': { $exists: true } }),
  ]);
  const counts: ImportCounts = { new: 0, update: 0, same: 0, repeat: 0, problem: 0 };
  for (const { _id, n } of groups) if (_id in counts) counts[_id] = n;
  return { counts, withNotes };
}

export const checkHandler = stage('alumni-import-check', 'checking', {}, check, async (doc) => {
  await AlumniImport.updateOne({ _id: doc._id, status: 'checking' }, { $set: { status: 'ready', ...(await countRows(doc._id)) } });
});

/* ───────────────────────── Importing ───────────────────────── */

async function apply(doc: IAlumniImport, rows: IAlumniImportRow[]): Promise<void> {
  const people = rows.flatMap((row): Read[] => {
    const read = readRow(row.cells, doc.mapping);
    return 'problem' in read ? [] : [{ row, fields: read.fields, keys: row.keys, notes: [] }];
  });
  // Looked up again: the list may have changed since the check, by hand or by people joining.
  const onList = byKey(await recordsFor(doc.campus, [...new Set(people.flatMap((person) => person.keys))]));

  const rowWrites: AnyBulkWriteOperation<IAlumniImportRow>[] = [];
  const recordWrites: AnyBulkWriteOperation<IAlumniRecord>[] = [];
  for (const { row, fields, keys } of people) {
    // Done already, by a slice that was cut short before it could say so.
    if (row.after && row.record) {
      recordWrites.push({ updateOne: { filter: { _id: row.record, campus: doc.campus }, update: { $set: row.after } } });
      continue;
    }
    const match = pickMatch(fields, onList(keys).filter((record) => !record._id.equals(row._id)));
    if (match?.likeness === 'same') {
      const change = ON_MATCH[doc.onMatch as OnMatch].merge(match.record, fields);
      if (Object.keys(change).length === 0) {
        rowWrites.push({ updateOne: { filter: { _id: row._id }, update: { $set: { outcome: 'same', record: match.record._id } } } });
        continue;
      }
      const after = { ...change, keys: keysOf({ ...match.record, ...change }) };
      const before = Object.fromEntries(Object.keys(after).map((field) => [field, match.record[field as keyof IAlumniRecord] ?? '']));
      rowWrites.push({ updateOne: { filter: { _id: row._id }, update: { $set: { outcome: 'update', record: match.record._id, before, after } } } });
      recordWrites.push({ updateOne: { filter: { _id: match.record._id, campus: doc.campus }, update: { $set: after } } });
      // Two rows may touch one record; the second must see what the first did.
      Object.assign(match.record, after);
    } else {
      // The record takes the row's id, so adding it twice is impossible.
      rowWrites.push({ updateOne: { filter: { _id: row._id }, update: { $set: { outcome: 'new', record: row._id } } } });
      recordWrites.push({
        updateOne: {
          filter: { _id: row._id },
          update: { $setOnInsert: { ...fields, campus: doc.campus, keys, source: 'import', importId: doc._id } },
          upsert: true,
        },
      });
    }
  }
  // What is about to change is written down before it changes.
  if (rowWrites.length) await AlumniImportRow.bulkWrite(rowWrites, { ordered: false });
  if (recordWrites.length) await AlumniRecord.bulkWrite(recordWrites, { ordered: true });
}

const by = (doc: IAlumniImport) => ({ id: String(doc.createdBy), name: doc.createdByName, campus: doc.campus });

export const applyHandler = stage('alumni-import-apply', 'importing', { outcome: { $in: ['new', 'update'] } }, apply, async (doc) => {
  const tally = await countRows(doc._id);
  const finished = await AlumniImport.updateOne({ _id: doc._id, status: 'importing' }, { $set: { status: 'done', finishedAt: new Date(), ...tally }, $unset: { active: 1 } });
  if (finished.modifiedCount === 0) return;
  await recordAudit({ actor: by(doc), action: 'records.imported', target: { type: 'import', id: String(doc._id), label: doc.fileName }, detail: { ...tally.counts } });
});

/* ───────────────────────── Undoing ───────────────────────── */

async function undo(doc: IAlumniImport, rows: IAlumniImportRow[]): Promise<void> {
  const added = rows.filter((row) => row.outcome === 'new').map((row) => row._id);
  // Someone who has joined stays: their account depends on it.
  if (added.length) await AlumniRecord.deleteMany({ _id: { $in: added }, importId: doc._id, claimedBy: { $exists: false } });

  const changed = rows.filter((row) => row.outcome === 'update' && row.before && row.after && row.record);
  if (changed.length === 0) return;
  const current = new Map(
    (await AlumniRecord.find({ _id: { $in: changed.map((row) => row.record!) }, campus: doc.campus }).lean<IAlumniRecord[]>()).map((record) => [String(record._id), record])
  );
  const writes: AnyBulkWriteOperation<IAlumniRecord>[] = [];
  // Last first, so a record two rows changed goes back through both.
  for (const row of [...changed].reverse()) {
    const record = current.get(String(row.record));
    if (!record) continue;
    // Only what is still as the import left it. A correction made since then is kept.
    const back = Object.fromEntries(
      Object.entries(row.before!).filter(([field]) => field !== 'keys' && record[field as keyof IAlumniRecord] === row.after![field])
    ) as Partial<RecordFields>;
    if (Object.keys(back).length === 0) continue;
    Object.assign(record, back);
    writes.push({ updateOne: { filter: { _id: record._id }, update: { $set: { ...back, keys: keysOf(record) } } } });
  }
  if (writes.length) await AlumniRecord.bulkWrite(writes, { ordered: true });
}

export const undoHandler = stage('alumni-import-undo', 'undoing', { outcome: { $in: ['new', 'update'] } }, undo, async (doc) => {
  await AlumniImport.updateOne({ _id: doc._id, status: 'undoing' }, { $set: { status: 'undone', finishedAt: new Date() }, $unset: { active: 1 } });
  await recordAudit({ actor: by(doc), action: 'records.import_undone', target: { type: 'import', id: String(doc._id), label: doc.fileName }, detail: {} });
});
