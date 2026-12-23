import { z } from 'zod';
import { readableWhere, type Viewer } from './visibility';

/** A choice of alumni: what the records screen filters by, a segment saves, and an email goes to. */
const words = z.string().trim().max(80).optional();
const year = z.coerce.number().int().min(1900).max(2100).optional();
export const criteriaSchema = z.object({
  gradFrom: year,
  gradTo: year,
  programme: words,
  city: words,
  industry: words,
  employer: words,
});
export type Criteria = z.infer<typeof criteriaSchema>;

export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const containing = (value: string) => new RegExp(escapeRegex(value), 'i');

type Filter = Record<string, unknown>;

function open({ gradFrom, gradTo, programme, city, industry }: Criteria): Filter[] {
  return [
    ...(gradFrom || gradTo ? [{ gradYear: { ...(gradFrom ? { $gte: gradFrom } : {}), ...(gradTo ? { $lte: gradTo } : {}) } }] : []),
    ...(programme ? [{ programme: containing(programme) }] : []),
    ...(city ? [{ city: containing(city) }] : []),
    ...(industry ? [{ industry: containing(industry) }] : []),
  ];
}

const all = (campus: string, clauses: Filter[]): Filter => ({ campus, ...(clauses.length ? { $and: clauses } : {}) });

/** Against the college's own list. */
export function recordsWhere(campus: string, criteria: Criteria, also: Filter[] = []): Filter {
  return all(campus, [...open(criteria), ...(criteria.employer ? [{ employer: containing(criteria.employer) }] : []), ...also]);
}

/** Against what members say about themselves, so an employer someone hides cannot be used to pick them out. */
export function profilesWhere(viewer: Viewer & { campus: string }, criteria: Criteria, also: Filter[] = [], userId?: unknown): Filter {
  const employer = criteria.employer
    ? [{ employer: containing(criteria.employer) }, readableWhere(viewer, 'employer', userId)]
    : [];
  return all(viewer.campus, [...open(criteria), ...employer, ...also]);
}

/** In words, e.g. "MBA, 2015 to 2020, in Pune". */
export function describe({ gradFrom, gradTo, programme, city, industry, employer }: Criteria): string {
  const years = gradFrom && gradTo ? (gradFrom === gradTo ? `${gradFrom}` : `${gradFrom} to ${gradTo}`) : gradFrom ? `${gradFrom} onwards` : gradTo ? `up to ${gradTo}` : '';
  const parts = [programme, years, city && `in ${city}`, industry && `working in ${industry}`, employer && `at ${employer}`];
  return parts.filter(Boolean).join(', ') || 'Everyone';
}
