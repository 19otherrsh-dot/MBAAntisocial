import type { Types } from 'mongoose';
import type { Actor } from '@campus/core/api/handler';
import { recordGift, saveSetup } from '@campus/core/giving/office';
import { Appeal, Gift, GivingProfile, Pledge } from '@campus/core/models/Giving';
import { BillingProfile } from '@campus/core/models/Payment';

/** Fundraising in the demo: one appeal under way, one over, and gifts that came by cheque. Everyone and every number here is invented. */
const DAY = 86_400_000;

export async function clearGiving(campus: object): Promise<void> {
  await Promise.all([Appeal.deleteMany(campus), Gift.deleteMany(campus), Pledge.deleteMany(campus), GivingProfile.deleteMany(campus)]);
}

const FIRST = ['Aditi', 'Bhavesh', 'Charu', 'Dinesh', 'Esha', 'Faisal', 'Gauri', 'Harish', 'Indu', 'Jatin', 'Kavya', 'Lokesh', 'Mira', 'Naveen', 'Ojas', 'Priya'];
const LAST = ['Joshi', 'Khanna', 'Iyer', 'Bose', 'Pillai', 'Shetty', 'Verma', 'Nair'];

export async function seedGiving(campus: string, office: { _id: Types.ObjectId; name: string; email: string }, member: { _id: Types.ObjectId; name: string; email: string; gradYear: number }, where = { address: '1 College Road, Ahmedabad 380015', state: '24' }): Promise<void> {
  const by = { id: String(office._id), name: office.name, email: office.email, campus, campusName: campus, role: 'alumni_office' } as Actor;
  await BillingProfile.create({ campus, legalName: 'Demo Alumni Association', gstin: '', ...where, prefix: 'ALM' });
  await saveSetup(by, { pan: 'AAATI1234F', approval: 'AAATI1234F20214', approvedUntil: null, fcra: '', extra: '', auto: false });
  const [library, hall] = await Appeal.create([
    {
      campus, title: 'A reading room that stays open', goal: 150_000_000, suggested: [100_000, 500_000, 2_500_000], giftType: 'specific', contest: true, wall: true, state: 'open', openedAt: new Date(Date.now() - 40 * DAY), endsAt: new Date(Date.now() + 80 * DAY),
      about: 'The library shuts at eleven. Most of the reading happens after that.\n\nThis pays for one room with its own door, sixty desks and good lamps, open all night, every night of the year. Building starts in the summer if we reach the target by March.',
    },
    { campus, title: 'New lights for the cricket ground', goal: 8_000_000, giftType: 'specific', contest: false, wall: true, state: 'closed', openedAt: new Date(Date.now() - 200 * DAY), about: 'Matches no longer end when the sun does. Thank you.' },
  ], { ordered: true });

  const gift = (i: number, appeal: typeof library, gradYear: number, rupees: number) => {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 3) % LAST.length]}`;
    const hasId = i % 5 !== 4;
    return recordGift(by, {
      appeal: String(appeal._id), amount: rupees * 100, how: i % 2 ? 'cheque' : 'bank', reference: `DEMO${1000 + i}`, at: new Date(Date.now() - (i + 2) * DAY), fund: 'main', email: `donor${i}@example.com`, gradYear, shown: i % 4 === 3 ? 'hidden' : 'named', once: `demo-gift-${i}`,
      donor: { name, citizen: true, claim: hasId, idType: 'pan', id: hasId ? `ABCPX${String(1000 + i)}K` : '', keepId: false, address: `${i + 1} Station Road`, city: 'Pune', state: 'Maharashtra', country: 'India', pin: '411001' },
    });
  };
  // One after another: receipts are numbered in the order they are given.
  for (let i = 0; i < 6; i += 1) await gift(i, library, 2015, [5_000, 25_000, 10_000, 51_000, 5_000, 1_00_000][i]);
  for (let i = 6; i < 13; i += 1) await gift(i, library, 1998, [2_00_000, 50_000, 25_000, 1_11_000, 10_000, 5_000, 75_000][i - 6]);
  for (let i = 13; i < 15; i += 1) await gift(i, library, 2021, 2_000);
  await gift(15, hall, 2008, 80_000);

  await Pledge.create({
    campus, appeal: library._id, user: member._id, amount: 500_000, every: 'quarter', times: 4, startsOn: new Date(Date.now() + 2 * DAY), nextOn: new Date(Date.now() + 2 * DAY), given: 0, giftType: 'specific', shown: 'named', gradYear: member.gradYear, status: 'active',
    donor: { name: member.name, email: member.email, citizen: true, country: 'India' },
  });
}
