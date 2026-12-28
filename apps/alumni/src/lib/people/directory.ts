import { helpGivenBy } from '@campus/core/reputation/help';
import { Types } from 'mongoose';
import { z } from 'zod';
import { criteriaSchema, profilesWhere } from '@campus/core/alumni/criteria';
import { directorySize, profilesMatching } from '@campus/core/alumni/findable';
import { HELP_TOPIC_IDS } from '@campus/core/alumni/topics';
import { mayRead, redact } from '@campus/core/alumni/visibility';
import { ApiError } from '@campus/core/api/errors';
import { pageMeta, paginate, paginationSchema } from '@campus/core/api/handler';
import { FIVE_MINUTES, remember } from '@campus/core/cache';
import { membersOf } from '@campus/core/membership/access';
import AlumniProfile, { type IAlumniProfile } from '@campus/core/models/AlumniProfile';
import Chapter from '@campus/core/models/Chapter';
import User from '@campus/core/models/User';
import { apartFrom } from '@campus/core/safety/blocks';
import type { Member } from '../member';

/**
 * Finding people. Everyone here agreed to be listed. Everything returned goes
 * through `present`, and everything searched goes through `readableWhere`, so
 * a hidden field can neither be read nor guessed at.
 */
export const directoryQuery = paginationSchema.extend({
  /** One screenful, so copying the whole directory is slow and shows up as such. */
  limit: z.coerce.number().int().min(1).max(24).default(24),
  ...criteriaSchema.shape,
  q: z.string().trim().max(80).optional(),
  helpWith: z.enum(HELP_TOPIC_IDS).optional(),
  chapter: z.string().regex(/^[0-9a-f]{24}$/i).optional(),
});
type DirectoryQuery = z.infer<typeof directoryQuery>;

/** Suspended people keep their profile and drop out of sight. So does anyone there is a block between. */
const outOfSight = async ({ actor }: Member) => [...(await User.find(membersOf(actor.campus, { active: false })).distinct('_id')), ...(await apartFrom(actor.id))];

async function emailsOf(member: Member, profiles: IAlumniProfile[]): Promise<Map<string, string>> {
  const open = profiles.filter((profile) => mayRead(member.viewer, profile, 'email')).map((profile) => profile.user);
  const users = open.length ? await User.find({ _id: { $in: open } }).select('email').lean() : [];
  return new Map(users.map((user) => [String(user._id), user.email]));
}

/** A picture is there to be seen by whoever may see the page it is on. Someone who would rather not adds none. */
const picturesOf = async (profiles: IAlumniProfile[]) =>
  new Map((await User.find({ _id: { $in: profiles.map(({ user }) => user) }, image: { $nin: ['', null] } }).select('image').lean()).map((user) => [String(user._id), user.image]));

async function present(member: Member, profiles: IAlumniProfile[]) {
  const [emails, pictures] = await Promise.all([emailsOf(member, profiles), picturesOf(profiles)]);
  return profiles.map((profile) => {
    // Named one by one, so a field added to the model later is not shown by accident.
    const { user, name, programme, department, gradYear, employer, jobTitle, industry, city, phone, about, skills, helpWith, chapters } =
      redact(member.viewer, profile) as Partial<IAlumniProfile> & Pick<IAlumniProfile, 'user' | 'name' | 'gradYear' | 'chapters'>;
    return {
      id: String(user), image: pictures.get(String(user)), name, programme, department, gradYear, employer, jobTitle, industry, city, phone, about, skills, helpWith,
      chapters: chapters.map(String), email: emails.get(String(user)),
    };
  });
}
export type Person = Awaited<ReturnType<typeof present>>[number];

export async function searchDirectory(member: Member, query: DirectoryQuery) {
  const { q, helpWith, chapter, page, limit, ...criteria } = query;
  const me = new Types.ObjectId(member.actor.id);
  const unseen = await outOfSight(member);
  const narrowed = Boolean(q || helpWith || chapter) || Object.values(criteria).some(Boolean);
  const where = (user?: object) =>
    profilesWhere(
      member.viewer,
      criteria,
      [
        { listed: true, ...(user ? { user } : {}) },
        ...(q ? profilesMatching(member.viewer, q, me) : []),
        ...(helpWith ? [{ helpWith }] : []),
        ...(chapter ? [{ chapters: new Types.ObjectId(chapter) }] : []),
      ],
      me
    );
  const { skip } = paginate({ page, limit });
  // Everyone, less the few out of sight: counted that way, the whole directory is a number the index already knows.
  const [profiles, all, less] = await Promise.all([
    AlumniProfile.find(where({ $nin: unseen })).sort({ name: 1, _id: 1 }).skip(skip).limit(limit).lean<IAlumniProfile[]>(),
    narrowed ? AlumniProfile.countDocuments(where()) : directorySize(member.actor.campus),
    unseen.length ? AlumniProfile.countDocuments(where({ $in: unseen })) : 0,
  ]);
  return { people: await present(member, profiles), pagination: pageMeta({ page, limit }, Math.max(0, all - less)) };
}

/** Where a college's filters are remembered. */
export const optionsOf = (campus: string) => `directory:${campus}:`;

/** What the filters offer: only what is there to be found, and nothing anyone hides. */
export const directoryOptions = ({ actor: { campus } }: Member) =>
  remember(optionsOf(campus), FIVE_MINUTES, async () => {
    const where = { campus, listed: true };
    const [years, programmes, cities] = await Promise.all([
      AlumniProfile.distinct('gradYear', where),
      AlumniProfile.distinct('programme', where),
      AlumniProfile.distinct('city', where),
    ]);
    return { years: years.sort((a, b) => b - a), programmes: programmes.filter(Boolean).sort(), cities: cities.filter(Boolean).sort().slice(0, 300) };
  });

export async function personPage(member: Member, id: string) {
  const { campus } = member.actor;
  const isMe = id === member.actor.id;
  const profile = await AlumniProfile.findOne({ campus, user: id, ...(isMe ? {} : { listed: true }) }).lean<IAlumniProfile>();
  const hidden = !profile || (!isMe && (await outOfSight(member)).some((user) => String(user) === id));
  if (hidden) throw ApiError.notFound('There is no one here by that link, or they have left the directory.');
  const [[person], chapters, help] = await Promise.all([
    present(member, [profile]),
    Chapter.find({ campus, _id: { $in: profile.chapters }, archivedAt: { $exists: false } }).select('name').lean(),
    helpGivenBy(campus, [id]),
  ]);
  return { ...person, isMe, help: help.get(id)!, listed: profile.listed, chapters: chapters.map(({ _id, name }) => ({ id: String(_id), name })) };
}
export type PersonPage = Awaited<ReturnType<typeof personPage>>;
