import { drain, type JobHandler } from '@campus/core/jobs/queue';
import { calendarHandler } from '@campus/core/calendars/job';
import { refundHandler } from '@campus/core/payments/refunds';
import { digestHandler } from './digest';
import { readinessHandler } from '../readiness/report';

/** Every kind of background job this app can do. A new kind is a new entry. Refunds are here because deleting an account cancels its tickets. */
export const JOB_HANDLERS: readonly JobHandler[] = [digestHandler() as JobHandler, calendarHandler, refundHandler as JobHandler, readinessHandler as JobHandler];

export const drainJobs = (budgetMs: number) => drain(JOB_HANDLERS, budgetMs);
