import type { QueryFilter } from 'mongoose';
import { pageMeta, paginate, type Pagination } from '../api/handler';
import type { SessionType } from '../constants';
import InterviewSlot, { type IInterviewSlot } from '../models/InterviewSlot';
import { MENTEE_FIELDS, MENTOR_FIELDS, serialiseSlot } from './serialise';

export type SessionView = 'open' | 'bookings' | 'hosting';

/** What each view holds. Every one stays inside the caller's college. */
const VIEWS: Record<SessionView, (userId: string) => QueryFilter<IInterviewSlot>> = {
  open: (userId) => ({ status: 'available', startAt: { $gte: new Date() }, mentor: { $ne: userId } }),
  bookings: (userId) => ({ bookedBy: userId }),
  hosting: (userId) => ({ mentor: userId }),
};

export async function listSessions(viewer: { id: string; campus: string }, query: Pagination & { view: SessionView; sessionType?: SessionType }) {
  const { skip, limit } = paginate(query);
  const filter = { campus: viewer.campus, ...VIEWS[query.view](viewer.id), ...(query.sessionType ? { sessionType: query.sessionType } : {}) };
  const [slots, total] = await Promise.all([
    InterviewSlot.find(filter)
      // Open slots read soonest first; personal history newest first.
      .sort({ startAt: query.view === 'open' ? 1 : -1 })
      .skip(skip).limit(limit)
      .populate('mentor', MENTOR_FIELDS).populate('bookedBy', MENTEE_FIELDS)
      .lean(),
    InterviewSlot.countDocuments(filter),
  ]);
  return { slots: slots.map((slot) => serialiseSlot(slot, viewer.id)), pagination: pageMeta(query, total) };
}
