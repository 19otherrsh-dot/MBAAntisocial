import { Types } from 'mongoose';
import User from '../models/User';
import Task from '../models/Task';
import Application from '../models/Application';
import Contact from '../models/Contact';
import LedgerEntry from '../models/LedgerEntry';
import Notification from '../models/Notification';
import Message from '../models/Message';
import RoomMessage from '../models/RoomMessage';
import StudyRoom from '../models/StudyRoom';
import Job from '../models/Job';
import Resource from '../models/Resource';
import Whisper from '../models/Whisper';
import Bounty from '../models/Bounty';
import Report from '../models/Report';
import InterviewQuestion from '../models/InterviewQuestion';
import InterviewSlot from '../models/InterviewSlot';
import CaseComp from '../models/CaseComp';
import AiUsage from '../models/AiUsage';
import PushSubscription from '../models/PushSubscription';
import { ALUMNI_DATA } from '../alumni/personal-data';
import { CV_DATA } from '../cv/personal-data';
import { PRACTICE_DATA } from '../practice/personal-data';
import { CARD_DATA } from '../cards/personal-data';
import { LESSON_DATA } from '../lessons/personal-data';
import { CALENDAR_DATA } from '../calendars/personal-data';
import { MENTORING_DATA } from '../mentoring/personal-data';
import { REFERRAL_DATA } from '../referrals/personal-data';
import { GIVING_DATA } from '../giving/personal-data';
import { DUES_DATA } from '../dues/personal-data';
import { EVENT_DATA } from '../events/personal-data';
import { PAYMENT_DATA } from '../payments/personal-data';
import { UPLOAD_DATA } from '../uploads/personal-data';
import { BLOCK_DATA } from '../safety/personal-data';
import { HIDING_DATA } from '../moderation/personal-data';
import type { EraseOptions, PersonalData } from './personal-data';
import { FEED_DATA } from '../feed/personal-data';
import Conversation from '../models/Conversation';
import WeekScore from '../models/WeekScore';

/**
 * Account export and deletion — the data-subject rights a commercial product
 * owes its users (India's DPDP Act, and GDPR for anyone abroad).
 */

/** Areas that look after their own part. Add a new one here. Giving goes first: if someone's bank cannot be told to stop, nothing is deleted. Bookings go before payments, which their refunds come from, and files last. */
const AREAS: readonly PersonalData[] = [GIVING_DATA, FEED_DATA, ALUMNI_DATA, CV_DATA, PRACTICE_DATA, CARD_DATA, LESSON_DATA, MENTORING_DATA, REFERRAL_DATA, CALENDAR_DATA, EVENT_DATA, DUES_DATA, PAYMENT_DATA, BLOCK_DATA, HIDING_DATA, UPLOAD_DATA];

/** Everything stored about one person, as plain JSON. Secrets are excluded. */
export async function exportAccount(userId: string) {
  const id = new Types.ObjectId(userId);
  const [
    user,
    tasks,
    applications,
    contacts,
    ledger,
    notifications,
    messages,
    questions,
    resources,
    whispers,
    jobs,
    bounties,
    slots,
    reports,
    aiUsage,
    devices,
  ] = await Promise.all([
    User.findById(id).lean(),
    Task.find({ user: id }).lean(),
    Application.find({ user: id }).lean(),
    Contact.find({ owner: id }).lean(),
    LedgerEntry.find({ user: id }).sort({ createdAt: 1 }).lean(),
    Notification.find({ user: id }).lean(),
    Message.find({ $or: [{ sender: id }, { receiver: id }] }).sort({ createdAt: 1 }).lean(),
    InterviewQuestion.find({ contributor: id }).lean(),
    Resource.find({ author: id }).lean(),
    Whisper.find({ author: id }).lean(),
    Job.find({ author: id }).lean(),
    Bounty.find({ $or: [{ owner: id }, { slotsFilled: id }] }).lean(),
    InterviewSlot.find({ $or: [{ mentor: id }, { bookedBy: id }] }).lean(),
    Report.find({ reporter: id }).lean(),
    AiUsage.find({ user: id }).lean(),
    // Without the address and keys: they are credentials, not information.
    PushSubscription.find({ user: id }).select('label createdAt').lean(),
  ]);

  const person = { id, email: user?.emailVerifiedAt ? user.email : '' };
  const others = await Promise.all(AREAS.map((area) => area.collect(person)));

  return {
    exportedAt: new Date().toISOString(),
    // The password hash and pending email tokens are `select: false`, so they
    // are not in this document at all.
    account: user,
    tasks,
    applications,
    contacts,
    ledger,
    notifications,
    messages,
    interviewQuestions: questions,
    resources,
    courseReviews: whispers,
    opportunities: jobs,
    splits: bounties,
    sessions: slots,
    reportsFiled: reports,
    aiUsage,
    notificationDevices: devices,
    ...Object.assign({}, ...others),
  };
}

/**
 * Deletes an account and what belongs to it.
 *
 * Personal records go entirely. Two kinds of contribution are kept, because
 * they were given to the campus rather than kept for oneself, and removing
 * them would take something from other people: interview questions stay, made
 * anonymous; anonymous offer reports were never linked to the account at all.
 * Everything else that names the person is deleted or detached.
 */
export async function deleteAccount(userId: string, options: EraseOptions = {}): Promise<void> {
  const id = new Types.ObjectId(userId);
  const user = await User.findById(id).select('email emailVerifiedAt').lean();
  const email = user?.emailVerifiedAt ? user.email : '';
  for (const area of AREAS) await area.erase({ id, email }, options);

  // Upcoming sessions have been cancelled by now, and the other person told.
  await InterviewSlot.deleteMany({ $or: [{ mentor: id }, { bookedBy: id }] });

  await Promise.all([
    Task.deleteMany({ user: id }),
    Application.deleteMany({ user: id }),
    Contact.deleteMany({ owner: id }),
    AiUsage.deleteMany({ user: id }),
    PushSubscription.deleteMany({ user: id }),
    LedgerEntry.deleteMany({ user: id }),
    WeekScore.deleteMany({ user: id }),
    Notification.deleteMany({ $or: [{ user: id }, { actor: id }] }),
    Message.deleteMany({ $or: [{ sender: id }, { receiver: id }] }),
    Conversation.deleteMany({ people: id }),
    RoomMessage.deleteMany({ author: id }),
    StudyRoom.deleteMany({ createdBy: id }),
    Job.deleteMany({ author: id }),
    Resource.deleteMany({ author: id }),
    Whisper.deleteMany({ author: id }),
    Bounty.deleteMany({ owner: id }),
    Bounty.updateMany({ slotsFilled: id }, { $pull: { slotsFilled: id }, $set: { status: 'open' } }),
    Report.deleteMany({ $or: [{ reporter: id }, { target: id }] }),
    CaseComp.updateMany({ savedBy: id }, { $pull: { savedBy: id } }),
    // Kept for the campus, without the name.
    InterviewQuestion.updateMany({ contributor: id }, { $set: { anonymous: true } }),
  ]);

  // Upvotes they gave: remove them and correct the counts.
  for (const Model of [InterviewQuestion, Resource] as const) {
    const voted = await (Model as typeof Resource).find({ upvotes: id }).select('_id').lean();
    for (const doc of voted) {
      await (Model as typeof Resource).updateOne({ _id: doc._id }, { $pull: { upvotes: id }, $inc: { upvoteCount: -1 } });
    }
  }

  await User.deleteOne({ _id: id });
}
