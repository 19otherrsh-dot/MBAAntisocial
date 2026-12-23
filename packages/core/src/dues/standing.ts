import { DuesMember } from '../models/Dues';
import { isCurrent } from './terms';

/** Whether someone is a paid-up member today. */
export const isCurrentMember = async (campus: string, user: string): Promise<boolean> =>
  isCurrent(await DuesMember.findOne({ campus, user }).select('lifetime endsAt').lean());
