import { z } from 'zod';
import type { Actor } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { recordAudit } from '@campus/core/audit';
import { APPLICATION_STAGES, APPLICATION_STAGE_META, SEASON_AUDIENCES, VISIT_KINDS, VISIT_KIND_META } from '@campus/core/constants';
import { companyHref, companyKeyOf } from '@campus/core/company';
import { notifyMany } from '@campus/core/notifications';
import { formatDateTime } from '@campus/core/utils';
import Application from '@campus/core/models/Application';
import CompanyVisit, { type ICompanyVisit } from '@campus/core/models/CompanyVisit';
import PlacementSeason from '@campus/core/models/PlacementSeason';

/**
 * What the placement office publishes: the season's dates and who is visiting.
 * Every change is campus-scoped and written to the audit log here, so a route
 * cannot do one without the other.
 */
const DAY = 86_400_000;

export const seasonInputSchema = z
  .object({
    name: z.string().trim().min(3, 'Give it a name.').max(80),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    audience: z.enum(SEASON_AUDIENCES).default('all'),
  })
  .refine((v) => v.endsAt >= v.startsAt, { message: 'It cannot end before it starts.', path: ['endsAt'] })
  .refine((v) => v.endsAt.getTime() - v.startsAt.getTime() <= 200 * DAY, {
    message: 'Keep a season under 200 days.',
    path: ['endsAt'],
  });
export type SeasonInput = z.infer<typeof seasonInputSchema>;

export const visitInputSchema = z
  .object({
    company: z
      .string()
      .trim()
      .min(1, 'Which company?')
      .max(120)
      .refine((name) => companyKeyOf(name) !== '', 'That name does not contain any letters.'),
    kind: z.enum(VISIT_KINDS),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date().optional().nullable(),
    venue: z.string().trim().max(160).default(''),
    note: z.string().trim().max(500).default(''),
    audience: z.enum(SEASON_AUDIENCES).default('all'),
  })
  .refine((v) => !v.endsAt || v.endsAt >= v.startsAt, { message: 'It cannot end before it starts.', path: ['endsAt'] });
export type VisitInput = z.infer<typeof visitInputSchema>;

const auditActor = (actor: Actor) => ({ id: actor.id, campus: actor.campus, name: actor.name, role: actor.role });

/** Creates a season, or updates the one named by `seasonId`. */
export async function saveSeason(actor: Actor, input: SeasonInput, seasonId?: string) {
  const season = seasonId
    ? await PlacementSeason.findOneAndUpdate(
        { _id: seasonId, campus: actor.campus },
        { $set: { ...input, setBy: actor.id } },
        { returnDocument: 'after', runValidators: true }
      )
    : await PlacementSeason.create({ ...input, campus: actor.campus, setBy: actor.id });
  if (!season) throw ApiError.notFound('That season is not on your campus calendar.');
  await recordAudit({
    actor: auditActor(actor),
    action: 'season.saved',
    target: { type: 'season', id: String(season._id), label: season.name },
    detail: { startsAt: season.startsAt, endsAt: season.endsAt, audience: season.audience },
  });
  return season;
}

export async function removeSeason(actor: Actor, seasonId: string): Promise<void> {
  const season = await PlacementSeason.findOneAndDelete({ _id: seasonId, campus: actor.campus });
  if (!season) throw ApiError.notFound('That season is not on your campus calendar.');
  await recordAudit({
    actor: auditActor(actor),
    action: 'season.removed',
    target: { type: 'season', id: seasonId, label: season.name },
  });
}

async function ownVisit(actor: Actor, visitId: string) {
  const visit = await CompanyVisit.findOne({ _id: visitId, campus: actor.campus });
  if (!visit) throw ApiError.notFound('That visit is not on your campus calendar.');
  return visit;
}

const OPEN_STAGES = APPLICATION_STAGES.filter((stage) => !APPLICATION_STAGE_META[stage].closed);

/** Who is actively pursuing this company here. Used to deliver, never to display. */
export async function trackersOf(visit: Pick<ICompanyVisit, 'campus' | 'companyKey'>): Promise<string[]> {
  const ids = await Application.distinct('user', {
    campus: visit.campus,
    companyKey: visit.companyKey,
    stage: { $in: OPEN_STAGES },
  });
  return ids.map(String);
}

/** Tells the people chasing this company that something they planned around has moved. */
async function tellTrackers(visit: ICompanyVisit, title: string) {
  if (visit.startsAt < new Date()) return;
  const trackers = await trackersOf(visit);
  await notifyMany(
    trackers.map((user) => ({
      user,
      kind: 'company_visit' as const,
      title,
      body: visit.venue,
      href: companyHref(visit.company),
      entityType: 'visit',
      entity: String(visit._id),
    }))
  );
}

const labelOf = (visit: ICompanyVisit) => `${visit.company} ${VISIT_KIND_META[visit.kind].label.toLowerCase()}`;

export async function createVisit(actor: Actor, input: VisitInput) {
  const visit = await CompanyVisit.create({
    ...input,
    endsAt: input.endsAt ?? undefined,
    campus: actor.campus,
    addedBy: actor.id,
  });
  await recordAudit({
    actor: auditActor(actor),
    action: 'visit.created',
    target: { type: 'visit', id: String(visit._id), label: labelOf(visit) },
    detail: { startsAt: visit.startsAt },
  });
  return visit;
}

export async function updateVisit(actor: Actor, visitId: string, input: VisitInput) {
  const visit = await ownVisit(actor, visitId);
  const moved = visit.startsAt.getTime() !== input.startsAt.getTime();
  visit.set({ ...input, endsAt: input.endsAt ?? undefined });
  await visit.save();
  await recordAudit({
    actor: auditActor(actor),
    action: 'visit.updated',
    target: { type: 'visit', id: visitId, label: labelOf(visit) },
    detail: { startsAt: visit.startsAt, moved },
  });
  if (moved && !visit.cancelledAt) {
    await tellTrackers(visit, `Moved: ${labelOf(visit)} is now ${formatDateTime(visit.startsAt)}`);
  }
  return visit;
}

export async function cancelVisit(actor: Actor, visitId: string) {
  const visit = await ownVisit(actor, visitId);
  if (visit.cancelledAt) return visit;
  visit.cancelledAt = new Date();
  await visit.save();
  await recordAudit({
    actor: auditActor(actor),
    action: 'visit.cancelled',
    target: { type: 'visit', id: visitId, label: labelOf(visit) },
  });
  await tellTrackers(visit, `Cancelled: ${labelOf(visit)}, ${formatDateTime(visit.startsAt)}`);
  return visit;
}
