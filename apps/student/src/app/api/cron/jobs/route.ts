import { COLLEGE_PLANS } from '@campus/core/billing/chores';
import { cronJobsRoute } from '@campus/core/routes/cron-jobs';
import { SETTLE_LEAGUE } from '@campus/core/league/tables';
import { UNUSED_UPLOADS } from '@campus/core/uploads/service';
import { DAILY_READINESS } from '@/lib/readiness/report';
import { drainJobs } from '@/lib/jobs/handlers';
import { NEW_YEAR } from '@campus/core/membership/new-year';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = cronJobsRoute(drainJobs, [COLLEGE_PLANS, UNUSED_UPLOADS, DAILY_READINESS, NEW_YEAR, SETTLE_LEAGUE]);
