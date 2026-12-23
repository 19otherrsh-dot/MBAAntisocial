import { Types } from 'mongoose';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { audiencesOf } from '../alumni/audiences';
import type { IAlumniProfile } from '../models/AlumniProfile';

/** An alum, or staff of the college, who might come to something. */
export interface Visitor {
  actor: Pick<Actor, 'id' | 'name' | 'email' | 'campus'>;
  profile: Pick<IAlumniProfile, 'gradYear' | 'chapters'> | null;
}

/** What they may see: published events for a group they are in. */
export const openTo = ({ actor, profile }: Visitor) => ({
  campus: actor.campus,
  audiences: { $in: audiencesOf({ gradYear: profile?.gradYear ?? null, chapters: (profile?.chapters ?? []).map(String), isOffice: false }) },
});

/**
 * Someone running events. The alumni office runs any at the college; a chapter
 * lead, only those of the chapters they lead. Every query for organisers starts
 * from `runBy`, so an event out of reach is simply not found.
 */
export interface Organiser {
  actor: Actor;
  /** The chapters they lead, or null for the whole college. */
  chapters: readonly string[] | null;
}

export const runBy = ({ actor, chapters }: Organiser) => ({
  campus: actor.campus,
  ...(chapters ? { chapter: { $in: chapters.map((id) => new Types.ObjectId(id)) } } : {}),
});

/** The college's money is the office's business. */
export function assertOffice(organiser: Organiser, message: string): void {
  if (organiser.chapters !== null) throw ApiError.forbidden(message);
}
