import mongoose from 'mongoose';
import connectDB from '../mongodb';
import { runChores, type Chore } from './chores';
import type { DrainResult } from './queue';

const IDLE_MS = 5_000;
const CHORES_EVERY_MS = 10 * 60_000;

/** Works through an app's background jobs until told to stop. Run as many as you like. */
export async function runWorker(drainJobs: (budgetMs: number) => Promise<DrainResult>, chores: readonly Chore[] = []): Promise<void> {
  let stopping = false;
  let wake = () => {};
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      stopping = true;
      wake();
    });
  }

  await connectDB();
  console.info('Worker started. Press Ctrl+C to stop.');
  let choresAt = 0;
  while (!stopping) {
    if (Date.now() >= choresAt) {
      await runChores(chores);
      choresAt = Date.now() + CHORES_EVERY_MS;
    }
    // Short slices, so a stop request is noticed quickly and progress is kept.
    const { done, paused, failed } = await drainJobs(10_000).catch((error: unknown) => {
      console.error('Worker could not reach the queue:', error);
      return { done: 0, paused: 0, failed: 0 };
    });
    if (done || failed) console.info(`Finished ${done}, failed ${failed}.`);
    if (!done && !paused && !stopping) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, IDLE_MS);
        wake = () => { clearTimeout(timer); resolve(); };
      });
    }
  }
  await mongoose.disconnect();
}
