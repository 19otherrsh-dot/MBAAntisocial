import { bulkMailer } from '@campus/core/mail/bulk';
import { calendarHandler } from '@campus/core/calendars/job';
import { drain, type JobHandler } from '@campus/core/jobs/queue';
import { applyHandler, checkHandler, undoHandler } from './imports/jobs';
import { campaignHandler } from './mail/job';

/** Every kind of background job this app can do. A new kind is a new entry. */
export const JOB_HANDLERS = [checkHandler, applyHandler, undoHandler, campaignHandler(bulkMailer), calendarHandler] as readonly JobHandler[];

export const drainJobs = (budgetMs: number) => drain(JOB_HANDLERS, budgetMs);
