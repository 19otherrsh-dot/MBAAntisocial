import type { ICompanyVisit } from '@campus/core/models/CompanyVisit';

/** A visit as the browser receives it. `tracking` is the viewer's own answer, never anyone else's. */
export function serialiseVisit(visit: ICompanyVisit, tracked: ReadonlySet<string>) {
  return {
    _id: String(visit._id),
    company: visit.company,
    companyKey: visit.companyKey,
    kind: visit.kind,
    startsAt: visit.startsAt,
    endsAt: visit.endsAt ?? null,
    venue: visit.venue,
    note: visit.note,
    audience: visit.audience,
    cancelled: Boolean(visit.cancelledAt),
    tracking: tracked.has(visit.companyKey),
  };
}
export type VisitView = ReturnType<typeof serialiseVisit>;
