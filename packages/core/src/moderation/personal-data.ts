import type { PersonalData } from '../account/personal-data';
import Hiding from '../models/Hiding';

/** What was hidden of someone's, and what they said about it. */
export const HIDING_DATA: PersonalData = {
  collect: async ({ id }) => ({ hiddenByModerators: await Hiding.find({ author: id }).select('thing reason message hiddenAt asked answer.at answer.message backAt -_id').lean() }),
  erase: async ({ id }) => void (await Hiding.deleteMany({ author: id })),
};
