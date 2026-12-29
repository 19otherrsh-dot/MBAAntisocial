import type { Types } from 'mongoose';
import User, { type IUser } from '@campus/core/models/User';
import { insert } from '../bulk';
import { DEMO, MADE_UP } from './made-up';

export const madeUpPeople = () => User.find({ email: MADE_UP, 'memberships.campus': DEMO });

/** What two-step verification needs, by account: someone set it up on their phone. */
export type SignIns = ReadonlyMap<string, IUser['twoFactor']>;
export async function signInsAt(): Promise<SignIns> {
  const people = await madeUpPeople().where('twoFactor.enabledAt').exists(true).select('twoFactor.enabledAt +twoFactor.secret +twoFactor.recoveryCodes +twoFactor.lastUsedStep').lean();
  return new Map(people.map(({ _id, twoFactor }) => [String(_id), twoFactor]));
}

/** Makes accounts, each with the two-step verification it had before. One that has it is only taken away here, as the new one goes in. */
export class Accounts {
  private readonly made = new Set<string>();
  constructor(private readonly signIns: SignIns = new Map()) {}

  /** Makes room for an account, and says what it has to be made with. */
  async replacing(id: Types.ObjectId): Promise<{ _id: Types.ObjectId; twoFactor: IUser['twoFactor'] }> {
    const twoFactor = this.signIns.get(String(id));
    if (twoFactor) await User.deleteOne({ _id: id });
    this.made.add(String(id));
    return { _id: id, twoFactor };
  }

  async add(rows: ReadonlyArray<{ _id: Types.ObjectId }>): Promise<void> {
    const ready = await Promise.all(rows.map(async (row) => ({ ...row, ...(await this.replacing(row._id)) })));
    await insert(User, ready);
  }

  /** Someone who joined during a demo, with a made-up address and two-step verification of their own, is not one of ours to keep. */
  async clearTheRest(): Promise<void> {
    await User.deleteMany({ _id: { $in: [...this.signIns.keys()].filter((id) => !this.made.has(id)) } });
  }
}
