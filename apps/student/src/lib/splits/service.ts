import type { Actor } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import Bounty from '@campus/core/models/Bounty';
import { exactInr } from '@campus/core/money';
import { notify } from '@campus/core/notifications';

/** Cost splits: a subscription, a cab to the airport, a block of tickets. Whoever proposes one has the first place. */
const PEOPLE = [{ path: 'owner', select: 'name image' }, { path: 'slotsFilled', select: 'name image' }];
const HREF = '/syndicate';
type Someone = Pick<Actor, 'id' | 'name' | 'campus'>;

const here = ({ campus }: Pick<Actor, 'campus'>, id: string) => ({ _id: id, campus, hiddenAt: { $exists: false } });
const gone = () => ApiError.notFound('That split no longer exists.');

const tell = (people: ReadonlyArray<{ toString(): string }>, from: Someone, title: string, body: string) =>
  Promise.all(people.map((user) => notify({ user: String(user), actor: from.id, kind: 'split', title, body, href: HREF })));

export const splitsAt = (campus: string) =>
  // 'open' sorts after 'filled' alphabetically, so descending puts open first.
  Bounty.find({ campus, hiddenAt: { $exists: false } }).sort({ status: -1, createdAt: -1 }).limit(50).populate(PEOPLE).lean();

/**
 * One conditional update, not read-check-save: "is there room, and am I not
 * already in" is part of the write itself, so two people after the last place
 * cannot both get it.
 */
export async function takePlace(actor: Someone, id: string) {
  const taken = await Bounty.findOneAndUpdate(
    { ...here(actor, id), status: 'open', slotsFilled: { $ne: actor.id }, $expr: { $lt: [{ $size: '$slotsFilled' }, '$slotsRequired'] } },
    [
      { $set: { slotsFilled: { $concatArrays: ['$slotsFilled', [{ $toObjectId: actor.id }]] } } },
      { $set: { status: { $cond: [{ $gte: [{ $size: '$slotsFilled' }, '$slotsRequired'] }, 'filled', 'open'] } } },
    ],
    { returnDocument: 'after', updatePipeline: true }
  ).lean();
  if (!taken) {
    const split = await Bounty.findOne(here(actor, id)).select('slotsFilled').lean();
    if (!split) throw gone();
    throw ApiError.conflict(split.slotsFilled.some((person) => String(person) === actor.id) ? 'You are already in this split.' : 'That split just filled up.');
  }
  const share = exactInr(Math.ceil(taken.totalCost / taken.slotsRequired));
  if (taken.status === 'filled') await tell(taken.slotsFilled, actor, `Everyone is in: ${taken.title}`, `${share} each. Message the others to settle up.`);
  else await tell([taken.owner], actor, `${actor.name} is in: ${taken.title}`, `${taken.slotsRequired - taken.slotsFilled.length} to go.`);
  return Bounty.findById(taken._id).populate(PEOPLE).lean();
}

/** Backing out. The place opens up again, and whoever proposed it hears. */
export async function givePlaceBack(actor: Someone, id: string): Promise<void> {
  const left = await Bounty.findOneAndUpdate({ ...here(actor, id), slotsFilled: actor.id, owner: { $ne: actor.id } }, { $pull: { slotsFilled: actor.id }, $set: { status: 'open' } }).lean();
  if (!left) throw ApiError.conflict('You are not in this split.');
  await tell([left.owner], actor, `${actor.name} is out: ${left.title}`, 'Their place is open again.');
}

/** Only for whoever proposed it. Everyone who was in hears. */
export async function callOff(actor: Someone, id: string): Promise<void> {
  const split = await Bounty.findOneAndDelete({ ...here(actor, id), owner: actor.id }).lean();
  if (!split) throw gone();
  await tell(split.slotsFilled, actor, `Called off: ${split.title}`, `${actor.name} is no longer splitting this.`);
}
