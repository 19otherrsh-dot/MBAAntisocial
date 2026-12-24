import type { PersonalData } from '../account/personal-data';
import { CvFile, ReferralOpening, ReferralRequest } from '../models/Referral';
import { readCv, releaseCopy, removeCv } from './cvs';

export const REFERRAL_DATA: PersonalData = {
  async collect({ id }) {
    const [openings, requests, files] = await Promise.all([
      ReferralOpening.find({ author: id }).lean(),
      ReferralRequest.find({ student: id }).lean(),
      CvFile.find({ user: id }).select('campus').lean(),
    ]);
    const cvs = await Promise.all(
      files.map(async (file) => {
        const { name, data } = await readCv({ id: String(id), campus: file.campus }, String(file._id));
        return { name, contentType: 'application/pdf', base64: data.toString('base64') };
      })
    );
    return { referralOpenings: openings, referralRequests: requests, cvs };
  },
  async erase({ id }) {
    // Through the front door, so the college gets its storage back.
    for (const cv of await CvFile.find({ user: id }).select('_id').lean()) await removeCv(String(id), String(cv._id));
    // Copies students sent them go too: nobody else can open those.
    for (const { cv } of await ReferralRequest.find({ author: id, cv: { $exists: true } }).select('cv').lean()) await releaseCopy(cv);
    await Promise.all([ReferralOpening.deleteMany({ author: id }), ReferralRequest.deleteMany({ $or: [{ author: id }, { student: id }] })]);
  },
};
