import type { Types } from 'mongoose';
import { oneMore, pageFrom, paginate } from '@campus/core/api/handler';
import type { ReportReason } from '@campus/core/constants';
import Report, { type IReport, type ReportTarget, type Resolution } from '@campus/core/models/Report';
import User from '@campus/core/models/User';
import { canPutBack } from './decide';
import { REPORT_TARGETS, type Preview } from './targets';

const GONE: Preview = { subject: '', text: 'This no longer exists. Whoever wrote it has deleted it.', available: false };
/** What each report says, of the many there may be about one thing. */
const SHOWN = 10;

type Page = { page: number; limit: number };
const previewOf = (report: Parameters<(typeof REPORT_TARGETS)[ReportTarget]['preview']>[0] & { targetType: ReportTarget }) => REPORT_TARGETS[report.targetType].preview(report);

async function peopleNamed(ids: readonly unknown[]) {
  const people = await User.find({ _id: { $in: ids as string[] } }).select('name image').lean();
  const byId = new Map(people.map(({ _id, name, image }) => [String(_id), { _id: String(_id), name, image: image || undefined }]));
  return (id: unknown) => byId.get(String(id)) ?? { _id: String(id), name: 'Someone who has left', image: undefined };
}

/** One thing waiting for a decision, with everything people said about it. */
export interface Case {
  /** The latest report. Deciding it settles the rest. */
  _id: string;
  targetType: ReportTarget;
  preview: Preview;
  count: number;
  reports: Array<{ reason: ReportReason; detail: string; createdAt: Date; reporter: { _id: string; name: string; image?: string } }>;
}

/**
 * What is waiting, the latest first. Each carries the thing it is about, so
 * that a moderator never chooses without seeing it, and is there once however
 * many people reported it.
 */
export async function openCases(campus: string, query: Page) {
  type Told = Pick<IReport, 'reason' | 'detail' | 'createdAt' | 'reporter'>;
  const found = await Report.aggregate<{ latest: IReport; count: number; told: Told[] }>([
    { $match: { campus, status: 'open' } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$target', latest: { $first: '$$ROOT' }, count: { $sum: 1 }, told: { $push: { reason: '$reason', detail: '$detail', createdAt: '$createdAt', reporter: '$reporter' } } } },
    { $sort: { 'latest.createdAt': -1, _id: 1 } },
    { $skip: paginate(query).skip },
    { $limit: oneMore(query) },
    { $set: { told: { $slice: ['$told', SHOWN] } } },
  ]);
  const { rows, pagination } = pageFrom(query, found);
  const [previews, person] = await Promise.all([
    Promise.all(rows.map(({ latest }) => previewOf(latest))),
    peopleNamed(rows.flatMap(({ told }) => told.map(({ reporter }) => reporter))),
  ]);
  const reports: Case[] = rows.map(({ latest, count, told }, i) => ({
    _id: String(latest._id), targetType: latest.targetType, preview: previews[i] ?? GONE, count,
    reports: told.map(({ reason, detail, createdAt, reporter }) => ({ reason, detail, createdAt, reporter: person(reporter) })),
  }));
  return { reports, pagination };
}

export interface Decided {
  _id: string;
  targetType: ReportTarget;
  preview: Pick<Preview, 'subject' | 'text'>;
  reason: ReportReason;
  decision: Resolution;
  note: string;
  by: string;
  at: Date;
  /** Hidden, and put back since. */
  undone: { by: string; at: Date } | null;
  canPutBack: boolean;
}

/** From before the decision itself was kept. */
const decisionOf = ({ decision, status, targetType }: IReport): Resolution =>
  decision ?? (status === 'dismissed' ? 'dismiss' : targetType === 'user' ? 'suspend_user' : 'hide_content');

/** What has been decided, the latest first, so that a wrong call can be found and put right. */
export async function decidedCases(campus: string, query: Page) {
  const found = await Report.find({ campus, resolvedAt: { $exists: true }, settledWith: { $exists: false } })
    .sort({ resolvedAt: -1 }).skip(paginate(query).skip).limit(oneMore(query)).lean<IReport[]>();
  const { rows, pagination } = pageFrom(query, found);
  const [previews, person] = await Promise.all([
    Promise.all(rows.map(previewOf)),
    peopleNamed(rows.flatMap(({ resolvedBy, undoneBy }) => [resolvedBy, undoneBy].filter((id): id is Types.ObjectId => Boolean(id)))),
  ]);
  const decided: Decided[] = rows.map((report, i) => ({
    _id: String(report._id), targetType: report.targetType, reason: report.reason, decision: decisionOf(report), note: report.resolutionNote,
    preview: { subject: previews[i]?.subject ?? '', text: previews[i]?.text ?? GONE.text },
    by: person(report.resolvedBy).name, at: report.resolvedAt!,
    undone: report.undoneAt ? { by: person(report.undoneBy).name, at: report.undoneAt } : null,
    canPutBack: canPutBack(report, previews[i]?.available === false),
  }));
  return { decided, pagination };
}

/** How many things are waiting, up to the number anyone needs to know. */
export async function casesWaiting(campus: string): Promise<number> {
  return (await Report.distinct('target', { campus, status: 'open' })).length;
}
