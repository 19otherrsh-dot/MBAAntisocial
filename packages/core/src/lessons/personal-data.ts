import type { PersonalData } from '../account/personal-data';
import LessonProgress from '../models/LessonProgress';

export const LESSON_DATA: PersonalData = {
  collect: async ({ id }) => ({ lessons: await LessonProgress.find({ user: id }).select('-_id lesson stars times missed createdAt updatedAt').lean() }),
  erase: async ({ id }) => { await LessonProgress.deleteMany({ user: id }); },
};
