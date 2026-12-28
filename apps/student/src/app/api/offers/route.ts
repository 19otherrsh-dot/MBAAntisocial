import { created, ok, oneMore, pageFrom, paginate, paginationSchema, route } from '@campus/core/api/handler';
import Offer from '@campus/core/models/Offer';
import { createOfferSchema } from '@/lib/validation';
import { MIN_REPORTABLE_COHORT } from '@campus/core/constants';
import { ApiError } from '@campus/core/api/errors';
import { toBand } from '@campus/core/money';
import { publicOffer } from '@/lib/offers';
import User from '@campus/core/models/User';
import { FIVE_MINUTES, forget, remember } from '@campus/core/cache';

/**
 * Anonymous offer reporting.
 *
 * Nothing here stores who submitted what — the schema has no user reference at
 * all. But storage anonymity is only half the problem: on a single campus,
 * "Associate at a named firm, this city, this exact figure, three days ago"
 * frequently describes exactly one person, and publishing it verbatim would
 * re-identify them no matter what the database holds.
 *
 * So two further rules apply on the way out:
 *
 *  - Per-track benchmarks are withheld below `MIN_REPORTABLE_COHORT`. An
 *    average over one submission is that person's salary with a label on it.
 *  - Individual reports publish a band rather than an exact figure, and no
 *    submission timestamp finer than the month.
 */

/**
 * Reports one account may file, ever. The reports carry no author, so nothing
 * on them can be de-duplicated; the cap is counted on the user instead, which
 * records *that* someone has reported and never *what*.
 */
const MAX_REPORTS_PER_USER = 6;

const benchmarksKey = (campus: string) => `offers:${campus}`;
/** Working these out reads every report the campus has, so it is done once for everybody. */
const benchmarksAt = async (campus: string) => {
  const stats = await Offer.aggregate([
    { $match: { campus } },
    {
      $group: {
        _id: { track: '$track', offerType: '$offerType' },
        avgBase: { $avg: '$baseSalary' },
        maxBase: { $max: '$baseSalary' },
        avgBonus: { $avg: '$signingBonus' },
        count: { $sum: 1 },
      },
    },
    // Withheld in the pipeline rather than filtered in the UI, so a thin
    // benchmark never leaves the server in the first place.
    { $match: { count: { $gte: MIN_REPORTABLE_COHORT } } },
    { $sort: { avgBase: -1 } },
  ]);

  return { stats, totalReports: await Offer.countDocuments({ campus }) };
};

export const GET = route({ query: paginationSchema }, async ({ actor, query }) => {
  const [{ stats, totalReports }, found] = await Promise.all([
    remember(benchmarksKey(actor.campus), FIVE_MINUTES, () => benchmarksAt(actor.campus)),
    Offer.find({ campus: actor.campus }).sort({ createdAt: -1 }).skip(paginate(query).skip).limit(oneMore(query)).lean(),
  ]);
  const { rows: recent, pagination } = pageFrom(query, found);

  return ok({
    stats: stats.map((s) => ({
      track: s._id.track,
      offerType: s._id.offerType,
      avgBase: Math.round(s.avgBase),
      // A band, like every other individual figure here. The exact maximum is
      // one specific person's offer, published with a track label on it.
      topBand: toBand(s.maxBase),
      avgBonus: Math.round(s.avgBonus),
      count: s.count,
    })),
    recent: recent.map(publicOffer),
    totalReports,
    pagination,
    minCohort: MIN_REPORTABLE_COHORT,
    suppressedTracks: totalReports > 0 && stats.length === 0,
  });
});

export const POST = route(
  // Rate limited: a salary benchmark is something people negotiate against, so
  // a handful of fabricated submissions could move a number that changes what
  // someone accepts. Validation goes through the wrapper for a consistent 422.
  { body: createOfferSchema, rateLimit: 'post' },
  async ({ actor, body }) => {
    /*
     * Claimed atomically before the report is written, so two concurrent
     * submissions cannot both slip under the cap. `timestamps: false` keeps the
     * account's `updatedAt` from lining up with the report's `createdAt`.
     */
    const slot = await User.updateOne(
      { _id: actor.id, offerReports: { $not: { $gte: MAX_REPORTS_PER_USER } } },
      { $inc: { offerReports: 1 } },
      { timestamps: false }
    );
    if (slot.modifiedCount === 0) {
      throw ApiError.conflict(
        `You have reported ${MAX_REPORTS_PER_USER} offers, which is the limit — it keeps one person from setting the benchmark.`
      );
    }

    const offer = await Offer.create({
      ...body,
      campus: actor.campus,
      createdAt: new Date(),
    });

    forget(benchmarksKey(actor.campus));
    // The created row is deliberately not echoed back — returning it would put
    // the submitter's exact figure in a response tied to their session, which
    // is the one link this feature promises not to make.
    return created({ recorded: true, id: String(offer._id) });
  }
);
