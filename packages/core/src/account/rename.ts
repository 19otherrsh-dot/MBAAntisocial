import { keepFindable } from '../alumni/findable';
import AlumniProfile from '../models/AlumniProfile';

/** Carries a changed name to where it is copied. Call after saving it on the account. */
export async function carryName(userId: string, name: string): Promise<void> {
  await AlumniProfile.updateMany({ user: userId }, { $set: { name } });
  await keepFindable(userId);
}
