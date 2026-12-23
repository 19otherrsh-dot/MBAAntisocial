import { cronJobsRoute } from '@campus/core/routes/cron-jobs';
import { drainJobs } from '@/lib/jobs/handlers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = cronJobsRoute(drainJobs);
