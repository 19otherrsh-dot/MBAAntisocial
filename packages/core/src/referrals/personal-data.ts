import type { PersonalData } from '../account/personal-data';
import { CvFile, ReferralOpening, ReferralRequest } from '../models/Referral';
import { myCvs, readCv, removeCv } from './cvs';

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
    for (const cv of await myCvs(String(id))) await removeCv(String(id), cv._id);
    await Promise.all([ReferralOpening.deleteMany({ author: id }), ReferralRequest.deleteMany({ $or: [{ author: id }, { student: id }] })]);
  },
};
