import { randomUUID } from 'node:crypto';
import type { PersonalData } from '../account/personal-data';
import { ApiError } from '../api/errors';
import { Gift, Pledge, type IGift, type IPledge } from '../models/Giving';
import { openId, withoutId } from './donor';
import { stopAtBank } from './give';

/**
 * A gift is in the college's accounts and in what it tells the tax department,
 * both of which the law has it keep. So the gift stays, with the donor details
 * it was given with, and stops leading to an account or being shown to anyone.
 */
export const GIVING_DATA: PersonalData = {
  async collect({ id }) {
    const [gifts, pledges] = await Promise.all([Gift.find({ user: id }).select('+donor.idSealed').lean<IGift[]>(), Pledge.find({ user: id }).select('+donor.idSealed -mandate').lean<IPledge[]>()]);
    const plain = <T extends IGift | IPledge>(entry: T) => ({ ...entry, donor: { ...withoutId(entry.donor), id: openId(entry.donor) } });
    return { gifts: gifts.map(plain), pledges: pledges.map(plain) };
  },
  async erase({ id }) {
    // First, and not to be skipped over: nobody's bank should go on paying for an account that is gone.
    for (const pledge of await Pledge.find({ user: id, mandate: { $exists: true }, mandateStatus: { $ne: 'ended' } }).lean<IPledge[]>()) {
      await stopAtBank(pledge).catch((error) => {
        // The college has disconnected its account, so there is nobody left to ask, and nothing that could collect.
        if (!(error instanceof ApiError && error.code === 'payments_off')) throw error;
      });
    }
    await Pledge.deleteMany({ user: id });
    await Gift.deleteMany({ user: id, status: 'waiting', payment: { $exists: false } });
    // Still one person when givers are counted, and no longer any person in particular.
    await Gift.updateMany({ user: id }, { $unset: { user: 1 }, $set: { shown: 'hidden', donorKey: `gone:${randomUUID()}` } });
  },
};
