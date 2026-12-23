/**
 * Works through background jobs until stopped:
 *
 *   npm run worker
 *
 * Optional. The scheduled call to /api/cron/jobs does the same work in short
 * bursts, which is enough for a few colleges. Run this beside the app once
 * there is a lot of email or importing to do. Run as many as you like.
 */
import '../../../scripts/load-env';
import mongoose from 'mongoose';
import connectDB from '@campus/core/mongodb';
import { drainJobs } from '@/lib/jobs/handlers';

const IDLE_MS = 5_000;
let stopping = false;
let wake = () => {};

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopping = true;
    wake();
  });
}

(async () => {
  await connectDB();
  console.info('Worker started. Press Ctrl+C to stop.');
  while (!stopping) {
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
})();
