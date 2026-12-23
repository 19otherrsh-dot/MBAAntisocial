import { NextResponse } from 'next/server';
import { isCronAuthorized } from '../cron';
import type { DrainResult } from '../jobs/queue';
import connectDB from '../mongodb';

/** Leaves room inside a 60-second limit for the last piece of work to finish. */
const BUDGET_MS = 45_000;

/** Works through queued jobs for a while. Called by the scheduler; anything left waits for the next call. */
export const cronJobsRoute = (drainJobs: (budgetMs: number) => Promise<DrainResult>) =>
  async function GET(request: Request) {
    if (!isCronAuthorized(request)) return new NextResponse('Unauthorized', { status: 401 });
    await connectDB();
    const result = await drainJobs(BUDGET_MS);
    console.info(JSON.stringify({ level: 'info', msg: 'jobs run', ...result }));
    return NextResponse.json({ ok: true, ...result });
  };
