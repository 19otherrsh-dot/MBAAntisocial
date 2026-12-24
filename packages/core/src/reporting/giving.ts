import { Appeal, Gift, Pledge } from '../models/Giving';
import { within, type Span } from './span';

export async function givingFigures(campus: string, span: Span) {
  const [[sums], open, promised] = await Promise.all([
    Gift.aggregate<{ raised: number; gifts: number; people: string[] }>([
      { $match: { campus, status: 'given', givenAt: within(span) } }, { $group: { _id: null, raised: { $sum: '$amount' }, gifts: { $sum: 1 }, people: { $addToSet: '$donorKey' } } },
    ]),
    Appeal.countDocuments({ campus, state: 'open' }), Pledge.countDocuments({ campus, status: 'active' }),
  ]);
  return { raised: sums?.raised ?? 0, gifts: sums?.gifts ?? 0, givers: sums?.people.length ?? 0, open, promised };
}
