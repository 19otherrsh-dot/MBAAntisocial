import type { PersonalData } from '../account/personal-data';
import InterviewSlot from '../models/InterviewSlot';
import MentoringProgramme from '../models/MentoringProgramme';
import Notification from '../models/Notification';
import MentorOffer, { MentorMonth } from '../models/MentorOffer';
import { sessionService } from '../sessions/service';

/** What is held about someone who mentors, or is mentored. */
export const MENTORING_DATA: PersonalData = {
  async collect({ id }) {
    const [offers, programmes] = await Promise.all([
      MentorOffer.find({ user: id }).lean(),
      MentoringProgramme.find({ $or: [{ mentor: id }, { student: id }] }).lean(),
    ]);
    return { mentorOffers: offers, mentoringProgrammes: programmes };
  },
  async erase({ id }) {
    const userId = String(id);
    // Cancelled one by one, so whoever they were meeting hears about it and gets the time back.
    const ahead = await InterviewSlot.find({ $or: [{ mentor: id }, { bookedBy: id }], status: 'booked', startAt: { $gt: new Date() } }).select('_id').lean();
    for (const slot of ahead) {
      await sessionService().cancel(userId, String(slot._id), 'They have closed their account.').catch((error) => console.error('[erase] session not cancelled:', String(error)));
      // The notice stays with the person who needs it, without the name of the one who left.
      await Notification.updateMany({ actor: id, entity: slot._id, kind: 'slot_cancelled' }, { $set: { title: 'Your session was cancelled' }, $unset: { actor: 1 } });
    }
    await Promise.all([
      MentorOffer.deleteMany({ user: id }), MentorMonth.deleteMany({ mentor: id }),
      MentoringProgramme.deleteMany({ $or: [{ mentor: id }, { student: id }] }),
    ]);
  },
};
