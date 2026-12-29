import { METRICS, type Metric, type PlanId } from '@campus/core/plans/registry';
import { PORTAL_IDS, type PortalId } from '@campus/core/portals';
import type { Branding } from '@/components/college/BrandingFields';
import type { UsageLine } from '@/components/college/UsageBars';

/** Kept apart from the model, which the browser must not load. */
export type FeedReach = 'platform' | 'open' | 'college';

/** A college as the platform page receives it. */
export interface CollegeRow {
  id: string | null;
  key: string;
  name: string;
  emailDomains: string[];
  serverDomains: string[];
  openSignup: boolean;
  hosts: string[];
  branding: Branding;
  /** None means all of them. */
  portals: PortalId[];
  programmes: Array<{ name: string; durationYears: number }>;
  departments: string[];
  apps: { student: boolean; alumni: boolean };
  feed: FeedReach;
  plan: string;
  limits: Partial<Record<string, number>>;
  /** Made up, for showing to colleges. */
  demo: boolean;
  status: 'active' | 'paused';
  usage: UsageLine[];
}

/** The same college as someone types it: lists are lines of text, and an empty limit means the plan's. */
export interface CollegeForm {
  name: string;
  emailDomains: string;
  openSignup: boolean;
  hosts: string;
  apps: { student: boolean; alumni: boolean };
  feed: FeedReach;
  portals: PortalId[];
  programmes: string;
  departments: string;
  plan: PlanId;
  limits: Record<Metric, string>;
  branding: Branding;
}

const lines = (text: string) => text.split(/\n/).map((line) => line.trim()).filter(Boolean);
const words = (text: string) => text.split(/[\s,]+/).filter(Boolean);

export function toForm(college: CollegeRow | null): CollegeForm {
  return {
    name: college?.name ?? '',
    emailDomains: college?.emailDomains.join('\n') ?? '',
    openSignup: college?.openSignup ?? false,
    hosts: college?.hosts.join('\n') ?? '',
    apps: college?.apps ?? { student: true, alumni: false },
    feed: college?.feed ?? 'platform',
    portals: college?.portals.length ? college.portals : [...PORTAL_IDS],
    programmes: college?.programmes.map((programme) => `${programme.name}, ${programme.durationYears}`).join('\n') ?? '',
    departments: college?.departments.join('\n') ?? '',
    plan: (college?.plan as PlanId) ?? 'pilot',
    limits: Object.fromEntries(METRICS.map((metric) => [metric, String(college?.limits[metric] ?? '')])) as Record<Metric, string>,
    branding: college?.branding ?? { logoUrl: '', colour: '' },
  };
}

export function toRequest(form: CollegeForm) {
  return {
    ...form,
    emailDomains: words(form.emailDomains),
    hosts: words(form.hosts),
    departments: lines(form.departments),
    // "MBA, 2". The last comma splits, so a name may contain one; without a length it is two years.
    programmes: lines(form.programmes).map((line) => {
      const [, name, years] = /^(.*),\s*(\d+)$/.exec(line) ?? [null, line, '2'];
      return { name: name!.trim(), durationYears: Number(years) };
    }),
    limits: Object.fromEntries(Object.entries(form.limits).filter(([, value]) => value.trim() !== '')),
  };
}

/** The first message for a field, whether it is about the field or one line in it. */
export function errorFor(errors: Record<string, string>, field: string): string | undefined {
  const key = Object.keys(errors).find((path) => {
    const own = path.replace(/^college\./, '');
    return own === field || own.startsWith(`${field}.`);
  });
  return key && errors[key];
}
