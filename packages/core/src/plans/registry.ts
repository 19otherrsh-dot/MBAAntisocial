/**
 * What each plan allows. Limits protect the shared service from one college
 * using it all; nothing here is a price. Prices are set on the platform page. A new plan or a
 * new thing to count is an entry in one of these tables.
 */
export const METRICS = ['members', 'records', 'ai', 'emails', 'storageMb'] as const;
export type Metric = (typeof METRICS)[number];

export const METRIC_META: Record<Metric, { label: string; period: string }> = {
  members: { label: 'Members', period: 'in total' },
  records: { label: 'Alumni records', period: 'in total' },
  ai: { label: 'AI requests', period: 'this month' },
  emails: { label: 'Bulk emails', period: 'this month' },
  storageMb: { label: 'Uploaded files (MB)', period: 'in total' },
};

/** `ai` is left out of the pilot so AI_MONTHLY_LIMIT_PER_CAMPUS keeps deciding it. */
export const PLANS = {
  pilot: { label: 'Pilot', limits: { members: 5_000, records: 100_000, emails: 20_000, storageMb: 5_000 } },
  standard: { label: 'Standard', limits: { members: 25_000, records: 500_000, ai: 30_000, emails: 100_000, storageMb: 25_000 } },
  large: { label: 'Large', limits: { members: 200_000, records: 2_000_000, ai: 100_000, emails: 1_000_000, storageMb: 200_000 } },
} as const satisfies Record<string, { label: string; limits: Partial<Record<Metric, number>> }>;
export type PlanId = keyof typeof PLANS;
export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export type Limits = Record<Metric, number>;

/** Nothing more of anything. What a college already has is untouched: these only ever stop it adding. */
const NOTHING_MORE: Limits = { members: 0, records: 0, ai: 0, emails: 0, storageMb: 0 };

/** A college's limits: none left when its plan has run out, else what was agreed for it, else its plan's, else the server's. Pure. */
export function limitsFor(institute: { plan: string; limits: Partial<Record<string, number>>; limited?: boolean }, fallback: { ai: number }): Limits {
  if (institute.limited) return { ...NOTHING_MORE };
  const plan: Partial<Record<Metric, number>> = (PLANS[institute.plan as PlanId] ?? PLANS.pilot).limits;
  const pick = (metric: Metric) => institute.limits[metric] ?? plan[metric];
  return {
    members: pick('members') ?? PLANS.pilot.limits.members,
    records: pick('records') ?? PLANS.pilot.limits.records,
    ai: pick('ai') ?? fallback.ai,
    emails: pick('emails') ?? PLANS.pilot.limits.emails,
    storageMb: pick('storageMb') ?? PLANS.pilot.limits.storageMb,
  };
}
