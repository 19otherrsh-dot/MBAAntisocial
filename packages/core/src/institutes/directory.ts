import mongoose from 'mongoose';
import type { CvFormat } from '../cv/format';
import InstituteModel, { type AppId, type FeedReach, type IInstitute, type Pilot, type Programme } from '../models/Institute';
import { CAMPUSES } from '../constants';
import type { PortalId } from '../portals';
import { env } from '../env';
import connectDB from '../mongodb';

/** A college, as the rest of the code sees it. Plain data. */
export interface Institute {
  id: string | null;
  key: string;
  name: string;
  slug: string;
  emailDomains: string[];
  openSignup: boolean;
  hosts: string[];
  branding: { logoUrl: string; colour: string };
  /** None picked means every field: see `portalsAt`. */
  portals: PortalId[];
  programmes: Programme[];
  departments: string[];
  apps: Record<AppId, boolean>;
  feed: FeedReach;
  /** Where replies to college email go, and whether its join page takes requests. */
  alumniOffice: { replyTo: string; joinOpen: boolean };
  plan: string;
  limits: Record<string, number>;
  /** Null when no trial is under way. */
  pilot: Pilot | null;
  /** Null means the usual one. */
  cvFormat: CvFormat | null;
  /** Its plan has run out. See `billing/standing.ts`. */
  limited: boolean;
  /** Made up, for showing to colleges. See `demo.ts`. */
  demo: boolean;
  status: 'active' | 'paused';
}

/** Finds colleges. Callers depend on this, not on where the list is kept. */
export interface InstituteDirectory {
  list(): Promise<Institute[]>;
  byKey(key: string): Promise<Institute | null>;
  byHost(host: string): Promise<Institute | null>;
  /** The college an email address proves membership of. */
  byEmail(email: string): Promise<Institute | null>;
}

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** A college nobody has configured yet: what every college was before they were records. */
export function defaultInstitute(key: string): Institute {
  return {
    id: null, key, name: key, slug: slugify(key), emailDomains: [], openSignup: true, hosts: [],
    branding: { logoUrl: '', colour: '' }, portals: [], programmes: [], departments: [],
    apps: { student: true, alumni: false }, feed: 'platform', alumniOffice: { replyTo: '', joinOpen: true }, plan: 'pilot', limits: {}, pilot: null, cvFormat: null, limited: false, demo: false, status: 'active',
  };
}

/** The college whose domain the address is at. The most specific domain wins, so `alumni.x.edu` can differ from `x.edu`. */
export function matchDomain<T extends { emailDomains: string[] }>(institutes: readonly T[], email: string): T | null {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return null;
  let best: { institute: T; length: number } | null = null;
  for (const institute of institutes) {
    for (const bound of institute.emailDomains) {
      if ((domain === bound || domain.endsWith(`.${bound}`)) && bound.length > (best?.length ?? 0)) {
        best = { institute, length: bound.length };
      }
    }
  }
  return best?.institute ?? null;
}

/** Adds domains still set through CAMPUS_EMAIL_DOMAINS, unless a college record already claims them. */
export function withEnvDomains(institutes: Institute[], bound: ReadonlyMap<string, string>): Institute[] {
  const claimed = new Set(institutes.flatMap((institute) => institute.emailDomains));
  const extra = [...bound].filter(([domain]) => !claimed.has(domain));
  if (extra.length === 0) return institutes;
  return institutes.map((institute) => {
    const own = extra.filter(([, key]) => key === institute.key).map(([domain]) => domain);
    return own.length ? { ...institute, emailDomains: [...institute.emailDomains, ...own] } : institute;
  });
}

function toInstitute(doc: IInstitute): Institute {
  return {
    id: String(doc._id), key: doc.key, name: doc.name, slug: doc.slug,
    emailDomains: doc.emailDomains ?? [], openSignup: doc.openSignup ?? false, hosts: doc.hosts ?? [],
    branding: { logoUrl: doc.branding?.logoUrl ?? '', colour: doc.branding?.colour ?? '' },
    portals: doc.portals ?? [],
    programmes: (doc.programmes ?? []).map(({ name, durationYears }) => ({ name, durationYears })),
    departments: doc.departments ?? [],
    apps: { student: doc.apps?.student ?? true, alumni: doc.apps?.alumni ?? false },
    feed: doc.feed ?? 'platform',
    alumniOffice: { replyTo: doc.alumniOffice?.replyTo ?? '', joinOpen: doc.alumniOffice?.joinOpen ?? true },
    plan: doc.plan, limits: { ...(doc.limits as Record<string, number>) }, pilot: doc.pilot ?? null, cvFormat: doc.cvFormat ?? null, limited: doc.limited ?? false, demo: doc.demo ?? false, status: doc.status,
  };
}

/**
 * Colleges from the database, held in memory for a short while: they are read
 * on every request and change a few times a year. `forget()` makes a change
 * visible at once on this server; others catch up within the window.
 */
export class MongoInstituteDirectory implements InstituteDirectory {
  private cached: { at: number; value: Promise<Institute[]> } | null = null;

  constructor(private readonly ttlMs = 15_000, private readonly clock: () => number = Date.now) {}

  list(): Promise<Institute[]> {
    const now = this.clock();
    if (this.cached && now - this.cached.at < this.ttlMs) return this.cached.value;
    const value = this.load();
    this.cached = { at: now, value };
    // A failed read must not be remembered.
    value.catch(() => { if (this.cached?.value === value) this.cached = null; });
    return value;
  }

  async byKey(key: string) {
    return (await this.list()).find((institute) => institute.key === key) ?? null;
  }

  async byHost(host: string) {
    const name = host.toLowerCase().replace(/:\d+$/, '');
    return (await this.list()).find((institute) => institute.hosts.includes(name)) ?? null;
  }

  async byEmail(email: string) {
    return matchDomain(await this.list(), email);
  }

  forget(): void {
    this.cached = null;
  }

  private async load(): Promise<Institute[]> {
    // Whoever asks first after the server wakes is often a page about a college, before anyone has signed in.
    if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) await connectDB();
    const docs = await InstituteModel.find().sort({ name: 1 }).lean<IInstitute[]>();
    // Before the migration has run there are no records; the built-in list still works.
    const institutes = docs.length ? docs.map(toInstitute) : CAMPUSES.map(defaultInstitute);
    return withEnvDomains(institutes, env.campusDomains);
  }
}

declare global {
  var instituteDirectory: MongoInstituteDirectory | undefined;
}

/**
 * One per server. Next.js bundles pages and API routes separately, so a plain
 * module variable would exist twice, and a change saved through one would stay
 * invisible to the other until its copy expired.
 */
export const institutes = (globalThis.instituteDirectory ??= new MongoInstituteDirectory());

/** A college's settings, or the defaults for one that has no record. */
export async function instituteFor(key: string): Promise<Institute> {
  return (await institutes.byKey(key)) ?? defaultInstitute(key);
}

/** Turns stored college keys into the names people see. */
export async function instituteNames(): Promise<(key: string) => string> {
  const names = new Map((await institutes.list()).map((institute) => [institute.key, institute.name]));
  return (key) => names.get(key) ?? key;
}
