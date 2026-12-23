import { after, NextResponse } from 'next/server';
import { isCronAuthorized } from '@campus/core/cron';
import connectDB from '@campus/core/mongodb';
import { env } from '@campus/core/env';
import { queueDigests } from '@/lib/jobs/digest';
import { drainJobs } from '@/lib/jobs/handlers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Queues the weekly digest and starts on it. Called by the scheduler on Mondays. */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  if (!env.emailConfigured) {
    return NextResponse.json(
      { error: 'Email is not configured. Set RESEND_API_KEY to enable the digest.' },
      { status: 503 }
    );
  }
  await connectDB();
  const queued = await queueDigests();
  after(() => drainJobs(45_000));
  return NextResponse.json({ success: true, queued });
}
