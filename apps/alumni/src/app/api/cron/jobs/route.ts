import { ALUMNI_CHORES } from '@campus/core/alumni/chores';
import { cronJobsRoute } from '@campus/core/routes/cron-jobs';
import { drainJobs } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = cronJobsRoute(drainJobs, ALUMNI_CHORES);
