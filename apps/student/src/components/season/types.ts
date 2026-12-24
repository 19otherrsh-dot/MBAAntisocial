import type { RoundType, SeasonAudience, VisitKind } from '@campus/core/constants';
import type { SeasonPhase } from '@/lib/season/phase';
import type { PlanItem } from '@/lib/season/plan';

/** `/api/season` as the browser receives it. */
export interface Season {
  _id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  audience: SeasonAudience;
}

export interface Visit {
  _id: string;
  company: string;
  companyKey: string;
  kind: VisitKind;
  startsAt: string;
  endsAt: string | null;
  venue: string;
  note: string;
  audience: SeasonAudience;
  cancelled: boolean;
  tracking: boolean;
}

export interface SeasonOverview {
  season: Season | null;
  phase: SeasonPhase;
  plan: PlanItem[];
  visits: Visit[];
  shortlists: Array<{
    _id: string;
    company: string;
    companyKey: string;
    role: string;
    nextRound: { type: RoundType; label: string; scheduledAt: string } | null;
  }>;
  /** What being ready comes down to. Null for people who are not being placed. */
  readiness: Array<{ id: string; label: string; href: string; done: boolean }> | null;
  canManage: boolean;
}
