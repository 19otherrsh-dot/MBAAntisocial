import { z } from 'zod';
import { recordChoice } from '../alumni/consent';
import { companyKeyOf } from '../company';
import { ROLE_TRACKS } from '../constants';
import MentorOffer, { type IMentorOffer } from '../models/MentorOffer';
import User from '../models/User';
import { requestsThisMonth } from '../sessions/allowance';
import { isTimeZone } from '../sessions/times';
import { APP_TIME_ZONE } from '../time';
import { httpsLink } from '../routes/schemas';
import { FORMAT_IDS } from './formats';

const quarter = z.number().int().min(0).max(1440).multipleOf(15, 'Use quarter hours.');
const unique = <T>(items: T[]) => [...new Set(items)];

export const offerSchema = z
  .object({
    active: z.boolean(),
    formats: z.array(z.enum(FORMAT_IDS)).max(FORMAT_IDS.length).transform(unique),
    headline: z.string().trim().max(120),
    about: z.string().trim().max(600),
    tracks: z.array(z.enum(ROLE_TRACKS)).max(4, 'Pick at most four.').transform(unique),
    companies: z.array(z.string().trim().min(1).max(80)).max(6, 'List at most six.').transform(unique),
    city: z.string().trim().max(80),
    hours: z
      .array(z.object({ day: z.number().int().min(0).max(6), from: quarter, to: quarter }).refine((block) => block.to > block.from, 'It must end after it starts.'))
      .max(14, 'That is more than two a day.'),
    timeZone: z.string().max(60).refine(isTimeZone, 'Pick a time zone from the list.'),
    monthlyLimit: z.number().int().min(1, 'At least one, or switch it off.').max(30, 'Thirty is the most.'),
    meetingLink: z.union([z.literal(''), httpsLink]),
    /** Email when someone asks. The same setting as in the student app. */
    email: z.boolean(),
  })
  // Only someone students will see has to be complete; a half-finished one can be saved.
  .superRefine((offer, context) => {
    if (!offer.active) return;
    const need = (path: string, missing: boolean, message: string) => missing && context.addIssue({ code: 'custom', path: [path], message });
    need('headline', offer.headline.length < 5, 'Say what you do, so students know whether to ask you.');
    need('formats', offer.formats.length === 0, 'Pick at least one way to help.');
    need('hours', offer.hours.length === 0, 'Add at least one time you are free.');
  });
export type OfferInput = z.infer<typeof offerSchema>;

export async function ownOffer(userId: string, campus: string) {
  const [offer, user, used] = await Promise.all([
    MentorOffer.findOne({ user: userId, campus }).lean<IMentorOffer>(),
    User.findById(userId).select('notificationPrefs').lean(),
    requestsThisMonth(campus, [userId]),
  ]);
  const input: OfferInput = {
    active: offer?.active ?? false, formats: offer?.formats ?? [...FORMAT_IDS], headline: offer?.headline ?? '', about: offer?.about ?? '',
    tracks: offer?.tracks ?? [], companies: offer?.companies ?? [], city: offer?.city ?? '',
    hours: (offer?.hours ?? []).map(({ day, from, to }) => ({ day, from, to })), timeZone: offer?.timeZone ?? APP_TIME_ZONE,
    monthlyLimit: offer?.monthlyLimit ?? 4, meetingLink: offer?.meetingLink ?? '', email: user?.notificationPrefs?.email !== false,
  };
  return { offer: input, isNew: !offer, usedThisMonth: used.get(userId) ?? 0 };
}

export async function saveOffer(userId: string, campus: string, input: OfferInput): Promise<void> {
  const { email, ...offer } = input;
  const before = await MentorOffer.findOneAndUpdate(
    { user: userId, campus },
    { $set: { ...offer, companyKeys: offer.companies.map(companyKeyOf) } },
    { upsert: true, runValidators: true, returnDocument: 'before' }
  ).select('active').lean();
  await User.updateOne({ _id: userId }, { $set: { 'notificationPrefs.email': email } });
  if ((before?.active ?? false) !== offer.active) await recordChoice(userId, campus, 'mentoring', offer.active);
}
