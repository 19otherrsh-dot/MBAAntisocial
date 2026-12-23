import { randomUUID } from 'node:crypto';
import BackgroundJob, { type IBackgroundJob } from '../models/BackgroundJob';
import { ApiError } from '../api/errors';

/**
 * Background work: emailing twenty thousand people, importing a spreadsheet.
 * Anything too long for a web request is written down as a job and worked
 * through in slices, by whatever is running: the end of a request, a scheduled
 * call, or `npm run worker`. Several can work at once.
 *
 * Handlers are resumable. They save a cursor as they go, so a server that
 * stops half way through costs nothing but time.
 */
export interface JobContext {
  /** What was last saved, or undefined on the first run. */
  cursor: unknown;
  /** Records progress and keeps the job claimed. Throws if another worker has taken over. */
  save(cursor: unknown, processed?: number): Promise<void>;
  /** True when the time for this slice is up: save and return `{ done: false }`. */
  shouldStop(): boolean;
}

export type JobOutcome =
  | { done: true; result?: unknown }
  /** Not finished. Carries on as soon as someone is free, or not before `resumeAt`. */
  | { done: false; resumeAt?: Date };

export interface JobHandler<P = unknown> {
  type: string;
  run(payload: P, context: JobContext): Promise<JobOutcome>;
}

export interface NewJob {
  type: string;
  payload?: unknown;
  campus?: string;
  runAt?: Date;
  dedupeKey?: string;
}

const LOCK_MS = 2 * 60_000;
export const MAX_ATTEMPTS = 5;
const backoffMs = (attempts: number) => Math.min(60, 2 ** attempts) * 60_000;

/** Adds a job. False when one with the same key already exists. */
export async function enqueue(job: NewJob): Promise<boolean> {
  try {
    await BackgroundJob.create(job);
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

/** Takes the next job that is due, including one whose worker disappeared. */
async function claim(types: string[], now: Date): Promise<IBackgroundJob | null> {
  return BackgroundJob.findOneAndUpdate(
    {
      type: { $in: types },
      $or: [
        { status: 'queued', runAt: { $lte: now } },
        { status: 'running', lockedUntil: { $lt: now } },
      ],
    },
    { $set: { status: 'running', lockId: randomUUID(), lockedUntil: new Date(now.getTime() + LOCK_MS) }, $inc: { attempts: 1 } },
    { sort: { runAt: 1 }, returnDocument: 'after' }
  ).lean<IBackgroundJob>();
}

class LostClaim extends Error {}

async function work(job: IBackgroundJob, handler: JobHandler, deadline: number): Promise<'done' | 'paused' | 'failed'> {
  const mine = { _id: job._id, lockId: job.lockId };
  const release = { $unset: { lockId: 1, lockedUntil: 1 } } as const;
  if (job.attempts > MAX_ATTEMPTS) {
    // Its worker stopped without a word every time, so nothing recorded why.
    await BackgroundJob.updateOne(mine, { $set: { status: 'failed', error: 'Stopped part way through too many times.', finishedAt: new Date() }, ...release });
    return 'failed';
  }
  try {
    const outcome = await handler.run(job.payload, {
      cursor: job.cursor,
      shouldStop: () => Date.now() >= deadline,
      async save(cursor, processed = 1) {
        const held = await BackgroundJob.updateOne(mine, {
          // Getting somewhere resets the count: only being stuck uses up attempts.
          $set: { cursor, attempts: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
          $inc: { processed },
        });
        if (held.matchedCount === 0) throw new LostClaim();
      },
    });
    await BackgroundJob.updateOne(
      mine,
      outcome.done
        ? { $set: { status: 'done', result: outcome.result, error: '', finishedAt: new Date() }, ...release }
        : { $set: { status: 'queued', runAt: outcome.resumeAt ?? new Date() }, ...release }
    );
    return outcome.done ? 'done' : 'paused';
  } catch (error) {
    if (error instanceof LostClaim) return 'paused';
    const current = await BackgroundJob.findOne(mine).select('attempts').lean();
    const attempts = current?.attempts ?? job.attempts;
    const givenUp = attempts >= MAX_ATTEMPTS;
    console.error(JSON.stringify({ level: 'error', msg: 'job failed', type: job.type, job: String(job._id), attempts, givenUp, error: String(error) }));
    await BackgroundJob.updateOne(mine, {
      $set: {
        status: givenUp ? 'failed' : 'queued',
        error: String(error instanceof Error ? error.message : error).slice(0, 500),
        ...(givenUp ? { finishedAt: new Date() } : { runAt: new Date(Date.now() + backoffMs(attempts)) }),
      },
      ...release,
    });
    return 'failed';
  }
}

export interface DrainResult {
  done: number;
  paused: number;
  failed: number;
}

/** Works through whatever is due until the time is up. */
export async function drain(handlers: readonly JobHandler[], budgetMs: number): Promise<DrainResult> {
  const byType = new Map(handlers.map((handler) => [handler.type, handler]));
  const deadline = Date.now() + budgetMs;
  const tally: DrainResult = { done: 0, paused: 0, failed: 0 };
  while (Date.now() < deadline) {
    const job = await claim([...byType.keys()], new Date());
    if (!job) break;
    tally[await work(job, byType.get(job.type)!, deadline)] += 1;
  }
  return tally;
}

/** For the platform page: what is waiting, and what gave up. */
export async function jobOverview() {
  const [counts, failed] = await Promise.all([
    BackgroundJob.aggregate<{ _id: IBackgroundJob['status']; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    BackgroundJob.find({ status: 'failed' }).sort({ finishedAt: -1 }).limit(20).lean(),
  ]);
  return {
    counts: Object.fromEntries(counts.map((row) => [row._id, row.count])) as Partial<Record<IBackgroundJob['status'], number>>,
    failed: failed.map((job) => ({
      _id: String(job._id), type: job.type, campus: job.campus ?? '', error: job.error, processed: job.processed, finishedAt: job.finishedAt ?? null,
    })),
  };
}

/** Puts a job that gave up back in the queue, from where it stopped. */
export async function retryJob(id: string): Promise<void> {
  const result = await BackgroundJob.updateOne(
    { _id: id, status: 'failed' },
    { $set: { status: 'queued', attempts: 0, runAt: new Date(), error: '' }, $unset: { finishedAt: 1 } }
  );
  if (result.matchedCount === 0) throw ApiError.notFound('That job is no longer waiting.');
}
