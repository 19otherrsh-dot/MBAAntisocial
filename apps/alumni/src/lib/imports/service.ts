import { Types } from 'mongoose';
import { ApiError } from '@campus/core/api/errors';
import type { Actor } from '@campus/core/api/handler';
import { toCsv } from '@campus/core/csv';
import { instituteFor } from '@campus/core/institutes/directory';
import { enqueue } from '@campus/core/jobs/queue';
import AlumniImport, { AlumniImportRow, KEEP_DAYS, type IAlumniImport, type ImportStatus, type RowOutcome } from '@campus/core/models/AlumniImport';
import BackgroundJob from '@campus/core/models/BackgroundJob';
import { instituteLimits, usageOf } from '@campus/core/plans/usage';
import type { Mapping } from './fields';
import type { OnMatch } from './merge';
import { applyHandler, checkHandler, undoHandler } from './jobs';

/** An import, from the first row uploaded to the last one undone. Every step belongs to one college. */
type By = Pick<Actor, 'id' | 'name' | 'campus'>;

const BUSY: Partial<Record<ImportStatus, string>> = {
  checking: checkHandler.type,
  importing: applyHandler.type,
  undoing: undoHandler.type,
};

async function find(campus: string, id: string): Promise<IAlumniImport> {
  const doc = await AlumniImport.findOne({ _id: id, campus }).lean<IAlumniImport>();
  if (!doc) throw ApiError.notFound('That import no longer exists.');
  return doc;
}

export async function startImport(by: By, input: { fileName: string; headers: string[]; rowCount: number }): Promise<{ id: string }> {
  try {
    const doc = await AlumniImport.create({ ...input, campus: by.campus, createdBy: by.id, createdByName: by.name, active: true });
    return { id: String(doc._id) };
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw ApiError.conflict('Another import is under way. Finish or discard it first.');
    throw error;
  }
}

/** Stores some rows. Sending the same ones again changes nothing, so a dropped connection can simply retry. */
export async function addRows(campus: string, id: string, from: number, rows: string[][]): Promise<void> {
  const doc = await find(campus, id);
  if (doc.status !== 'uploading') throw ApiError.conflict('This file has already been uploaded.');
  if (from + rows.length > doc.rowCount) throw ApiError.badRequest('That is more rows than the file had.');
  await AlumniImportRow.bulkWrite(
    rows.map((cells, index) => ({
      updateOne: {
        // Row 1 is the headings, as the person sees it in their spreadsheet.
        filter: { importId: new Types.ObjectId(id), line: from + index + 2 },
        update: { $setOnInsert: { cells, campus, keys: [], notes: [], outcome: 'waiting', createdAt: new Date() } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
}

/** Moves to a stage that is done in the background. Only one request can win the move, so only one job is made. */
async function advance(campus: string, id: string, from: ImportStatus[], to: ImportStatus, set: Record<string, unknown> = {}): Promise<void> {
  const before = await AlumniImport.findOneAndUpdate({ _id: id, campus, status: { $in: from } }, { $set: { ...set, status: to } }).lean<IAlumniImport>();
  if (!before) throw ApiError.conflict('This import has moved on. Refresh to see where it is.');
  try {
    await enqueue({ type: BUSY[to]!, campus, payload: { importId: id } });
  } catch (error) {
    await AlumniImport.updateOne({ _id: id, status: to }, { $set: { status: before.status } });
    throw error;
  }
}

/** Works out what the import would do, without doing it. */
export async function checkImport(campus: string, id: string, mapping: Mapping, onMatch: OnMatch): Promise<void> {
  const doc = await find(campus, id);
  if (Object.values(mapping).some((column) => column >= doc.headers.length)) throw ApiError.badRequest('That column is not in the file.');
  const stored = await AlumniImportRow.countDocuments({ importId: doc._id });
  if (stored < doc.rowCount) throw ApiError.conflict(`Only ${stored} of ${doc.rowCount} rows arrived. Upload the file again.`);
  await advance(campus, id, ['uploading', 'ready'], 'checking', { mapping, onMatch });
}

export async function applyImport(campus: string, id: string): Promise<void> {
  const [doc, institute] = await Promise.all([find(campus, id), instituteFor(campus)]);
  const used = (await usageOf(institute)).find((line) => line.metric === 'records')!.used;
  const limit = instituteLimits(institute).records;
  if (used + doc.counts.new > limit) {
    throw new ApiError(403, 'records_full', `This would take you past the ${limit.toLocaleString('en-IN')} records your plan includes. Ask us to raise it.`);
  }
  await advance(campus, id, ['ready'], 'importing');
}

export async function undoImport(campus: string, id: string): Promise<void> {
  const doc = await find(campus, id);
  if (Date.now() - doc.createdAt.getTime() > KEEP_DAYS * 86_400_000) {
    throw ApiError.conflict(`Imports can be undone for ${KEEP_DAYS} days. This one is older.`);
  }
  await advance(campus, id, ['done'], 'undoing', { active: true }).catch((error: { code?: unknown }) => {
    if (error.code === 11000) throw ApiError.conflict('Another import is under way. Finish or discard it first.');
    throw error;
  });
}

/** Forgets an upload that has not changed anything yet. */
export async function discardImport(campus: string, id: string): Promise<void> {
  const removed = await AlumniImport.findOneAndDelete({ _id: id, campus, status: { $in: ['uploading', 'checking', 'ready'] } }).lean();
  if (!removed) throw ApiError.conflict('This import has already gone in. You can undo it instead.');
  await AlumniImportRow.deleteMany({ importId: removed._id });
}

export async function listImports(campus: string) {
  const docs = await AlumniImport.find({ campus }).sort({ createdAt: -1 }).limit(30).lean<IAlumniImport[]>();
  return docs.map((doc) => summarise(doc));
}

const summarise = (doc: IAlumniImport) => ({
  id: String(doc._id), fileName: doc.fileName, headers: doc.headers, rowCount: doc.rowCount, mapping: doc.mapping as Mapping, onMatch: doc.onMatch as OnMatch,
  status: doc.status, counts: doc.counts, withNotes: doc.withNotes, by: doc.createdByName, at: doc.createdAt,
  canUndo: doc.status === 'done' && Date.now() - doc.createdAt.getTime() < KEEP_DAYS * 86_400_000,
});
export type ImportSummary = ReturnType<typeof summarise>;

/** Where an import has got to, with a few rows to look at once there is something to see. */
export async function importProgress(campus: string, id: string) {
  const doc = await find(campus, id);
  const busy = BUSY[doc.status];
  const job = busy ? await BackgroundJob.findOne({ type: busy, 'payload.importId': id }).sort({ createdAt: -1 }).lean() : null;
  const total = doc.status === 'checking' ? doc.rowCount : doc.counts.new + doc.counts.update;
  const samples = async (outcome: RowOutcome) =>
    (await AlumniImportRow.find({ importId: doc._id, outcome }).sort({ line: 1 }).limit(5).lean<IAlumniImportRowLean[]>()).map(({ line, cells, notes }) => ({ line, cells, notes }));
  return {
    ...summarise(doc),
    progress: busy ? { done: Math.min(job?.processed ?? 0, total), total } : null,
    failed: job?.status === 'failed',
    samples: doc.status === 'ready' ? { new: await samples('new'), update: await samples('update'), repeat: await samples('repeat'), problem: await samples('problem') } : null,
  };
}
type IAlumniImportRowLean = { line: number; cells: string[]; notes: string[] };
export type ImportProgress = Awaited<ReturnType<typeof importProgress>>;

/** Puts a stage that gave up back in the queue, from where it stopped. */
export async function retryImport(campus: string, id: string): Promise<void> {
  const doc = await find(campus, id);
  await BackgroundJob.updateOne(
    { type: BUSY[doc.status], 'payload.importId': id, status: 'failed' },
    { $set: { status: 'queued', attempts: 0, runAt: new Date(), error: '' }, $unset: { finishedAt: 1 } }
  );
}

/** Every row that needs a person's attention, as they uploaded it, with why. Fix it and upload it again. */
export async function problemFile(campus: string, id: string): Promise<{ name: string; csv: string }> {
  const doc = await find(campus, id);
  const rows = await AlumniImportRow.find({
    importId: doc._id,
    $or: [{ outcome: { $in: ['problem', 'repeat'] } }, { 'notes.0': { $exists: true } }],
  }).sort({ line: 1 }).lean<IAlumniImportRowLean[]>();
  const csv = toCsv([
    [...doc.headers, 'Row', 'What happened'],
    ...rows.map(({ cells, line, notes }) => [...doc.headers.map((_, column) => cells[column] ?? ''), line, notes.join('. ')]),
  ]);
  return { name: `${doc.fileName.replace(/\.[^.]+$/, '').replace(/[^\w -]+/g, '_')}-to-fix.csv`, csv: `\uFEFF${csv}` };
}
