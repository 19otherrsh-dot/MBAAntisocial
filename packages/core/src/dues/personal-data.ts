import type { PersonalData } from '../account/personal-data';
import { DuesMember } from '../models/Dues';

export const DUES_DATA: PersonalData = {
  async collect({ id }) {
    return { memberships: await DuesMember.find({ user: id }).select('-terms.givenBy').lean() };
  },
  async erase({ id }) {
    await DuesMember.deleteMany({ user: id });
  },
};
