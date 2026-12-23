import AlumniPost from '../models/AlumniPost';
import AlumniProfile from '../models/AlumniProfile';
import AlumniRecord from '../models/AlumniRecord';
import { MailDelivery, MailSuppression } from '../models/Campaign';
import Chapter from '../models/Chapter';
import ConsentRecord from '../models/ConsentRecord';
import JoinRequest from '../models/JoinRequest';
import type { PersonalData } from '../account/personal-data';

/**
 * What the alumni app holds about someone.
 *
 * Two things outlive the account. The college's own record stays with the
 * college, with the link to the account cut, unless the person asks for it to
 * go. And their yeses and noes stay under a number that no longer leads to
 * anyone, because a college may have to show it had permission.
 */
export const ALUMNI_DATA: PersonalData = {
  async collect({ id, email }) {
    const [profiles, records, requests, posts, replies, consents, emails] = await Promise.all([
      AlumniProfile.find({ user: id }).lean(),
      AlumniRecord.find({ claimedBy: id }).select('-keys').lean(),
      JoinRequest.find({ $or: [{ user: id }, { email }] }).select('-vouches -doubts').lean(),
      AlumniPost.find({ author: id }).select('-likes -reports -replies').lean(),
      AlumniPost.aggregate([
        { $match: { 'replies.author': id } },
        { $unwind: '$replies' },
        { $match: { 'replies.author': id } },
        { $project: { _id: 0, post: '$_id', text: '$replies.text', createdAt: '$replies.createdAt' } },
      ]),
      ConsentRecord.find({ user: id }).lean(),
      MailDelivery.find({ email }).select('campus status createdAt').lean(),
    ]);
    return { alumniProfiles: profiles, collegeRecords: records, joinRequests: requests, alumniPosts: posts, alumniReplies: replies, consents, collegeEmails: emails };
  },

  async erase({ id, email }, { askColleges = false }) {
    const records = await AlumniRecord.find({ claimedBy: id }).select('campus email').lean();
    // Without an account they look like someone who never joined, and would be invited again.
    const addresses = records.flatMap((record) => [...new Set([record.email, email])].filter(Boolean).map((address) => ({ campus: record.campus, email: address })));
    await Promise.all([
      ...addresses.map((address) => MailSuppression.updateOne(address, { $setOnInsert: { reason: 'left' } }, { upsert: true })),
      AlumniRecord.updateMany(
        { claimedBy: id },
        { $unset: { claimedBy: 1, claimedAt: 1 }, ...(askColleges ? { $set: { erasureRequestedAt: new Date() } } : {}) }
      ),
      AlumniProfile.deleteMany({ user: id }),
      Chapter.updateMany({ leads: id }, { $pull: { leads: id } }),
      JoinRequest.deleteMany({ $or: [{ user: id }, { email }] }),
      JoinRequest.updateMany({ $or: [{ 'vouches.by': id }, { doubts: id }] }, { $pull: { vouches: { by: id }, doubts: id } }),
      MailDelivery.deleteMany({ email }),
      AlumniPost.deleteMany({ author: id }),
      AlumniPost.updateMany(
        { $or: [{ 'replies.author': id }, { likes: id }, { 'reports.by': id }] },
        { $pull: { replies: { author: id }, likes: id, reports: { by: id } } }
      ),
    ]);
  },
};
