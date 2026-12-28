import { z } from 'zod';
import { carryName } from '@campus/core/account/rename';
import { choose, consentHistory } from '@campus/core/alumni/consent';
import { keepFindable } from '@campus/core/alumni/findable';
import { CHOICE_IDS, type Choice } from '@campus/core/alumni/purposes';
import { HELP_TOPIC_IDS } from '@campus/core/alumni/topics';
import { GUARDED_FIELDS, LEVEL_IDS } from '@campus/core/alumni/visibility';
import { ApiError } from '@campus/core/api/errors';
import { forget } from '@campus/core/cache';
import AlumniProfile from '@campus/core/models/AlumniProfile';
import User from '@campus/core/models/User';
import type { Member } from '../member';
import { optionsOf } from './directory';

/** What a person says about themselves. Name and batch came from the college; the name can be changed, the batch is the college's to correct. */
const text = (max: number) => z.string().trim().max(max);
export const profileSchema = z.object({
  name: text(80).min(2, 'Name must be at least 2 characters.'),
  employer: text(160),
  jobTitle: text(160),
  industry: text(80),
  city: text(80),
  phone: z.union([z.literal(''), text(30).regex(/^[\d\s()+./-]{7,}$/, 'Use digits, spaces and + only.')]),
  about: text(600),
  skills: z.array(text(40).min(1)).max(20).transform((skills) => [...new Set(skills)]),
  helpWith: z.array(z.enum(HELP_TOPIC_IDS)).max(HELP_TOPIC_IDS.length),
  visibility: z.object(Object.fromEntries(GUARDED_FIELDS.map((field) => [field, z.enum(LEVEL_IDS)])) as Record<(typeof GUARDED_FIELDS)[number], z.ZodEnum<{ alumni: 'alumni'; batch: 'batch'; me: 'me' }>>),
}).partial();
export type ProfileChange = z.infer<typeof profileSchema>;

function own(member: Member) {
  if (!member.profile) throw ApiError.forbidden('You are here as staff. Profiles are for people who graduated from here.');
  return member.profile;
}

export async function ownProfile(member: Member) {
  const { name, programme, department, gradYear, employer, jobTitle, industry, city, phone, about, skills, helpWith, visibility, listed, collegeEmail } = own(member);
  return {
    name, programme, department, gradYear, employer, jobTitle, industry, city, phone, about, skills, helpWith, visibility, listed, collegeEmail,
    id: member.actor.id, image: (await User.findById(member.actor.id).select('image').lean())?.image ?? '',
    email: member.actor.email, consents: await consentHistory(member.actor.id, member.actor.campus),
  };
}
export type OwnProfile = Awaited<ReturnType<typeof ownProfile>>;

export async function updateProfile(member: Member, change: ProfileChange): Promise<void> {
  const { _id } = own(member);
  const { visibility, name, ...rest } = change;
  // Set one by one, so a request naming only some of them leaves the others alone.
  const levels = Object.fromEntries(Object.entries(visibility ?? {}).map(([field, level]) => [`visibility.${field}`, level]));
  await AlumniProfile.updateOne({ _id }, { $set: { ...rest, ...levels, ...(name || Object.keys(rest).length ? { detailsAt: new Date() } : {}) } }, { runValidators: true });
  if (name && name !== member.actor.name) {
    await User.updateOne({ _id: member.actor.id }, { $set: { name } }, { runValidators: true });
    await carryName(member.actor.id, name);
  } else if (Object.keys(rest).length) await keepFindable(member.actor.id);
  forget(optionsOf(member.actor.campus));
}

export const choiceSchema = z.object({ choice: z.enum(CHOICE_IDS), granted: z.boolean() });

export async function setChoice(member: Member, choice: Choice, granted: boolean): Promise<void> {
  own(member);
  await choose(member.actor.id, member.actor.campus, choice, granted, 'settings');
  forget(optionsOf(member.actor.campus));
}
