import type { ReminderRule } from '../jobs/reminders';
import { DuesMember } from '../models/Dues';
import { formatDate } from '../utils';
import { chunksOf } from '../batches';

const DAY = 86_400_000;

/** When people hear about a membership running out: how many days before it does, and for how long the message still makes sense. */
const STEPS = [
  { id: '30d', from: 23, to: 30, title: (end: string) => `Your membership ends on ${end}`, body: 'Renew now and the new year starts when this one ends, so you lose nothing.' },
  { id: '7d', from: 0, to: 7, title: (end: string) => `Your membership ends on ${end}`, body: 'Renew to keep your card and member prices.' },
  { id: 'ended', from: -7, to: 0, title: () => 'Your membership has ended', body: 'Renew whenever you like. Your member number is still yours.' },
] as const;

export const membershipEnding: ReminderRule = {
  name: 'membership_ending',
  async *collect(now) {
    for (const { id, from, to, title, body } of STEPS) {
      const ending = DuesMember.find({ lifetime: false, endsAt: { $gt: new Date(now.getTime() + from * DAY), $lte: new Date(now.getTime() + to * DAY) } }).select('user endsAt').lean().cursor();
      for await (const members of chunksOf(ending)) yield members.map((member) => ({
        key: `dues:${String(member._id)}:${member.endsAt!.getTime()}:${id}`,
        notification: { user: member.user, kind: 'membership' as const, app: 'alumni' as const, href: '/membership', title: title(formatDate(member.endsAt!)), body, entityType: 'membership', entity: member._id },
      }));
    }
  },
};
