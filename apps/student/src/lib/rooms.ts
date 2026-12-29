import { mayMeet } from '@campus/core/institutes/demo';
import type { IStudyRoom } from '@campus/core/models/StudyRoom';

/** A room is open to its own college, or to every college where whoever opened it said so. */
export const mayEnter = async ({ campus, isGlobal }: Pick<IStudyRoom, 'campus' | 'isGlobal'>, mine: string): Promise<boolean> =>
  campus === mine || (isGlobal && (await mayMeet(campus, mine)));
