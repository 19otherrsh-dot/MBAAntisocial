import { Types } from 'mongoose';
import InstituteModel, { type Pilot } from '../models/Institute';
import { ApiError } from '../api/errors';
import { recordAudit } from '../audit';
import { env } from '../env';
import { institutes, slugify, type Institute } from '../institutes/directory';
import { usageOf } from '../plans/usage';
import type { BrandingFields, CollegeFields } from './schemas';
import { mapInParallel } from '../batches';

/**
 * Creating and changing colleges. Every change is written to that college's
 * own audit log, so its admins can see what the platform team did.
 */
export interface Operator {
  id: string;
  name: string;
}

const auditAs = (by: Operator, campus: string) => ({ id: by.id, name: by.name, role: 'operator', campus });

/** Says which field clashed, since a web address and a domain can each belong to one college only. */
function explainClash(error: unknown): never {
  const clash = error as { code?: number; keyPattern?: Record<string, unknown>; keyValue?: Record<string, unknown> };
  if (clash?.code !== 11000) throw error;
  const field = Object.keys(clash.keyPattern ?? {})[0];
  const value = String(Object.values(clash.keyValue ?? {})[0] ?? '');
  const messages: Record<string, [string, string]> = {
    emailDomains: ['emailDomains', `${value} already belongs to another college.`],
    hosts: ['hosts', `${value} already belongs to another college.`],
  };
  const [name, message] = messages[field] ?? ['name', 'There is already a college with that name.'];
  throw ApiError.unprocessable('Some fields need fixing.', { [name]: message });
}

async function freeSlug(name: string): Promise<string> {
  const base = slugify(name) || 'college';
  const taken = new Set((await institutes.list()).map((institute) => institute.slug));
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base.slice(0, 55)}-${n}`;
    if (!taken.has(slug)) return slug;
  }
}

async function assertHostIsFree(hosts: string[]) {
  const own = new URL(env.APP_URL).hostname;
  if (hosts.includes(own)) throw ApiError.unprocessable('Some fields need fixing.', { hosts: `${own} is the platform’s own address.` });
}

export async function createCollege(by: Operator, input: CollegeFields): Promise<{ id: string; key: string }> {
  await assertHostIsFree(input.hosts);
  institutes.forget();
  const doc = await InstituteModel.create({
    ...input,
    key: input.name,
    slug: await freeSlug(input.name),
    createdBy: new Types.ObjectId(by.id),
  }).catch(explainClash);
  institutes.forget();
  await recordAudit({
    actor: auditAs(by, doc.key),
    action: 'college.created',
    target: { type: 'college', id: String(doc._id), label: doc.name },
    detail: { plan: doc.plan },
  });
  return { id: String(doc._id), key: doc.key };
}

/** Which parts differ, for the audit log. Order inside an object does not count as a change. */
function changedFields(before: Institute, after: Record<string, unknown>): string[] {
  const canonical = (value: unknown): string =>
    JSON.stringify(value, (_, item) =>
      item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort()) : item
    );
  return Object.keys(after).filter((field) => canonical(before[field as keyof Institute]) !== canonical(after[field]));
}

export async function collegeById(id: string): Promise<Institute> {
  institutes.forget();
  const institute = (await institutes.list()).find((entry) => entry.id === id);
  if (!institute) throw ApiError.notFound('That college no longer exists.');
  return institute;
}

async function save(by: { id: string; name: string; role: string }, institute: Institute, change: Partial<CollegeFields>, action: 'college.updated' | 'college.branded') {
  const fields = changedFields(institute, change);
  if (fields.length === 0) return;
  await InstituteModel.updateOne({ _id: institute.id! }, { $set: change }, { runValidators: true }).catch(explainClash);
  institutes.forget();
  await recordAudit({
    actor: { ...by, campus: institute.key },
    action,
    target: { type: 'college', id: institute.id!, label: change.name ?? institute.name },
    detail: { fields },
  });
}

export async function updateCollege(by: Operator, id: string, input: CollegeFields): Promise<void> {
  await assertHostIsFree(input.hosts);
  await save({ ...by, role: 'operator' }, await collegeById(id), input, 'college.updated');
}

/** A college's admin changing how their own college looks. */
export async function brandCollege(by: { id: string; name: string; role: string; campus: string }, branding: BrandingFields): Promise<void> {
  const institute = await institutes.byKey(by.campus);
  if (!institute?.id) throw ApiError.notFound('Your college has no record yet. Ask the platform team to run the latest migration.');
  await save({ id: by.id, name: by.name, role: by.role }, institute, { branding }, 'college.branded');
}

/** Pausing keeps everything and lets nobody in until it is resumed. */
export async function setCollegeStatus(by: Operator, id: string, status: 'active' | 'paused', reason: string): Promise<void> {
  const institute = await collegeById(id);
  if (institute.status === status) return;
  await InstituteModel.updateOne({ _id: id }, { $set: { status } });
  institutes.forget();
  await recordAudit({
    actor: auditAs(by, institute.key),
    action: status === 'paused' ? 'college.paused' : 'college.resumed',
    target: { type: 'college', id, label: institute.name },
    detail: { reason },
  });
}

/** Begins a trial, changes what it is measured by, or ends it. */
export async function setPilot(by: Operator, id: string, pilot: Pilot | null): Promise<void> {
  const institute = await collegeById(id);
  await InstituteModel.updateOne({ _id: id }, pilot ? { $set: { pilot } } : { $unset: { pilot: 1 } }, { runValidators: true });
  institutes.forget();
  await recordAudit({
    actor: auditAs(by, institute.key),
    action: 'college.pilot',
    target: { type: 'college', id, label: institute.name },
    detail: pilot ? { weeks: pilot.weeks, ...pilot.goals } : { ended: true },
  });
}

export async function listColleges() {
  institutes.forget();
  const all = await institutes.list();
  // A few at a time: with hundreds of colleges, all at once would leave nobody else a turn at the database.
  return mapInParallel(all, 10, async (institute) => ({
    ...institute,
    // Set in the server's settings, so they cannot be removed from the screen.
    serverDomains: [...env.campusDomains].filter(([, key]) => key === institute.key).map(([domain]) => domain),
    usage: await usageOf(institute),
  }));
}

export async function collegeKey(id: string): Promise<string> {
  return (await collegeById(id)).key;
}
