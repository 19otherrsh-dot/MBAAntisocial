/**
 * Works through the alumni app's background jobs until stopped:
 *
 *   npm run worker:alumni
 *
 * Importing lists and sending email to many people. Optional: the app starts
 * this work itself after a request, and the scheduled call to /api/cron/jobs
 * picks up what is left. Run this beside it once colleges import or email often.
 */
import '../../../scripts/load-env';
import { ALUMNI_CHORES } from '@campus/core/alumni/chores';
import { runWorker } from '@campus/core/jobs/worker';
import { drainJobs } from '@/lib/jobs';

void runWorker(drainJobs, ALUMNI_CHORES);
