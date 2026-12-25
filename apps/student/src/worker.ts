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
import { runWorker } from '@campus/core/jobs/worker';
import { UNUSED_UPLOADS } from '@campus/core/uploads/service';
import { drainJobs } from '@/lib/jobs/handlers';
import { NEW_YEAR } from '@campus/core/membership/new-year';

void runWorker(drainJobs, [UNUSED_UPLOADS, NEW_YEAR]);
