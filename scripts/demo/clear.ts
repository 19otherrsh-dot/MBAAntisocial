import type { Model, Types } from 'mongoose';
import { deletePosts } from '@campus/core/feed/discussion';
import AiQuotaCounter from '@campus/core/models/AiQuotaCounter';
import CaseComp from '@campus/core/models/CaseComp';
import { Payment } from '@campus/core/models/Payment';
import Post from '@campus/core/models/Post';
import Upload from '@campus/core/models/Upload';
import User from '@campus/core/models/User';
import { everyModel } from '../models';
import { madeUpPeople, type SignIns } from './accounts';
import { DEMO, MADE_UP } from './made-up';

/** Where something belongs to a person and not to a college, and which fields name them. */
export const BY_PERSON: Record<string, readonly string[]> = {
  Block: ['by', 'who'], CalendarConnection: ['user'], CalendarEntry: ['user'], CardMemory: ['user'], Conversation: ['people'], DeckStudy: ['user'], LedgerEntry: ['user'], LessonProgress: ['user'],
  Message: ['sender', 'receiver'], Notification: ['user', 'actor'], PostReaction: ['user'], PushSubscription: ['user'], RoomMessage: ['author'], Task: ['user'], WeekScore: ['user'],
};
/** Names people, and is either dealt with by hand below or not the demo's to take away. */
export const LEFT_ALONE = new Set(['User', 'Institute', 'CaseComp', 'StepUp', 'Upload', 'PaymentAccount']);

/**
 * Takes away everything at the demo college, and nothing anywhere else.
 *
 * The college's own record stays, for its settings, and so does a Razorpay test
 * account that was connected to show how paying works. So does any account with a
 * real address: someone may have been invited to have a look, and an account is
 * not ours to delete. What they did in the demo goes.
 *
 * The accounts in `except` stay until something is ready to take their place,
 * so that stopping halfway does not lose what they need to sign in.
 */
export async function clearDemo(except: SignIns = new Map()): Promise<{ visitors: number }> {
  if (await Payment.exists({ campus: DEMO, live: true, offline: { $exists: false } })) throw new Error('Real money was paid at the demo college. Not clearing it.');
  const people: Types.ObjectId[] = await madeUpPeople().distinct('_id');
  // Its files go when the nightly job next clears out what nobody uses.
  await Upload.updateMany({ campus: DEMO }, { $unset: { usedAt: 1 } });
  await deletePosts(await Post.find({ campus: DEMO }).distinct('_id'));
  await Promise.all((await everyModel()).filter(({ modelName }) => !LEFT_ALONE.has(modelName)).map((model) => clearOut(model, people)));
  await Promise.all([
    CaseComp.deleteMany({ campuses: [DEMO] }), CaseComp.updateMany({ savedBy: { $in: people } }, { $pull: { savedBy: { $in: people } } }),
    AiQuotaCounter.deleteMany({ key: { $regex: `^campus:${DEMO}:` } }), User.deleteMany({ _id: { $in: people.filter((id) => !except.has(String(id))) } }),
  ]);
  return { visitors: await User.countDocuments({ 'memberships.campus': DEMO, email: { $not: MADE_UP } }) };
}

async function clearOut(model: Model<unknown>, people: readonly Types.ObjectId[]): Promise<void> {
  if (model.schema.path('campus')) await model.deleteMany({ campus: DEMO });
  const fields = BY_PERSON[model.modelName];
  if (fields && people.length > 0) await model.deleteMany({ $or: fields.map((field) => ({ [field]: { $in: people } })) });
}
