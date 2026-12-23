import { drain, type JobHandler } from '@campus/core/jobs/queue';
import { digestHandler } from './digest';

/** Every kind of background job this app can do. A new kind is a new entry. */
export const JOB_HANDLERS: readonly JobHandler[] = [digestHandler() as JobHandler];

export const drainJobs = (budgetMs: number) => drain(JOB_HANDLERS, budgetMs);
