import type { PersonalData } from '../account/personal-data';
import Cv from '../models/Cv';

export const CV_DATA: PersonalData = {
  async collect({ id }) {
    return { cvStudio: await Cv.find({ user: id }).select('-_id -user').lean() };
  },
  async erase({ id }) {
    await Cv.deleteMany({ user: id });
  },
};
