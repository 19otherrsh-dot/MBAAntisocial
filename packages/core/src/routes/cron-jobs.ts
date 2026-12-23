import { NextResponse } from 'next/server';
import { isCronAuthorized } from '../cron';
import { runChores, type Chore } from '../jobs/chores';
import type { DrainResult } from '../jobs/queue';
import connectDB from '../mongodb';

/** Leaves room inside a 60-second limit for the last piece of work to finish. */
const BUDGET_MS = 45_000;

/** Does the regular chores, then works through queued jobs for a while. Called by the scheduler; anything left waits for the next call. */
export const cronJobsRoute = (drainJobs: (budgetMs: number) => Promise<DrainResult>, chores: readonly Chore[] = []) =>
  async function GET(request: Request) {
    if (!isCronAuthorized(request)) return new NextResponse('Unauthorized', { status: 401 });
    await connectDB();
    const startedAt = Date.now();
    const failed = await runChores(chores);
    const result = await drainJobs(Math.max(5_000, BUDGET_MS - (Date.now() - startedAt)));
    console.info(JSON.stringify({ level: 'info', msg: 'jobs run', ...result, choresFailed: failed }));
    return NextResponse.json({ ok: true, ...result, choresFailed: failed });
  };
