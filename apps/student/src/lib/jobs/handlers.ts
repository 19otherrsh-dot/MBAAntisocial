import { drain, type JobHandler } from '@campus/core/jobs/queue';
import { calendarHandler } from '@campus/core/calendars/job';
import { digestHandler } from './digest';

/** Every kind of background job this app can do. A new kind is a new entry. */
export const JOB_HANDLERS: readonly JobHandler[] = [digestHandler() as JobHandler, calendarHandler];

export const drainJobs = (budgetMs: number) => drain(JOB_HANDLERS, budgetMs);
