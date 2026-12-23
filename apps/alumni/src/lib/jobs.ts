import { after } from 'next/server';
import { bulkMailer } from '@campus/core/mail/bulk';
import { calendarHandler } from '@campus/core/calendars/job';
import { eventHandler } from '@campus/core/events/manage';
import { refundHandler } from '@campus/core/payments/refunds';
import { drain, type JobHandler } from '@campus/core/jobs/queue';
import { applyHandler, checkHandler, undoHandler } from './imports/jobs';
import { campaignHandler } from './mail/job';

/** Every kind of background job this app can do. A new kind is a new entry. */
export const JOB_HANDLERS = [checkHandler, applyHandler, undoHandler, campaignHandler(bulkMailer), calendarHandler, refundHandler, eventHandler] as readonly JobHandler[];

export const drainJobs = (budgetMs: number) => drain(JOB_HANDLERS, budgetMs);

/** Gets going on what this request has just queued, once it has been answered. */
export const drainSoon = () => after(() => drainJobs(40_000));
