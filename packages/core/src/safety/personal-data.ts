import type { PersonalData } from '../account/personal-data';
import Block from '../models/Block';
import { blockedBy } from './blocks';

export const BLOCK_DATA: PersonalData = {
  // Not who blocked them: that is about the other person.
  async collect({ id }) {
    return { peopleBlocked: (await blockedBy(String(id))).map(({ name, since }) => ({ name, since })) };
  },
  async erase({ id }) {
    await Block.deleteMany({ $or: [{ by: id }, { who: id }] });
  },
};
