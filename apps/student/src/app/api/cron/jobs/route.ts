import { NextResponse } from 'next/server';
import connectDB from '@campus/core/mongodb';
import { isCronAuthorized } from '@campus/core/cron';
import { drainJobs } from '@/lib/jobs/handlers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Leaves room inside `maxDuration` for the last email to finish. */
const BUDGET_MS = 45_000;

/** Works through queued jobs for a while. Called by the scheduler; anything left waits for the next call. */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) return new NextResponse('Unauthorized', { status: 401 });
  await connectDB();
  const result = await drainJobs(BUDGET_MS);
  console.info(JSON.stringify({ level: 'info', msg: 'jobs run', ...result }));
  return NextResponse.json({ ok: true, ...result });
}
