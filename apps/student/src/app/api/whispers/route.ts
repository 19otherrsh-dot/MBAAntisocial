import { created, ok, oneMore, pageFrom, paginate, route } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import Whisper, { targetKeyOf } from '@campus/core/models/Whisper';
import { createWhisperSchema, whisperQuerySchema } from '@/lib/validation';
import { MIN_REPORTABLE_COHORT } from '@campus/core/constants';
import { FIVE_MINUTES, forget, remember } from '@campus/core/cache';

/**
 * Anonymous course and professor reviews.
 *
 * Two things are enforced on the way out, both because the subject is a named
 * individual rather than an institution:
 *
 *  - The author is never serialised. It is stored so moderators can act; it is
 *    not published, so the review reads as anonymous.
 *  - An aggregate rating is withheld until enough people have reviewed. A "1.2
 *    out of 5" computed from one submission is not a rating, it is one person's
 *    grievance wearing the authority of a statistic — attached to a real
 *    person's name, on a page their colleagues and students can read.
 */
const MIN_REVIEWS_TO_PUBLISH_AVERAGE = 3;

export const GET = route({ query: whisperQuerySchema }, async ({ actor, query }) => {
  const stats = await remember(`whispers:${actor.campus}`, FIVE_MINUTES, () => Whisper.aggregate([
    { $match: { campus: actor.campus, hiddenAt: { $exists: false } } },
    {
      $group: {
        // Grouped on the normalised key, so respellings share one average.
        _id: {
          key: { $ifNull: ['$targetKey', { $toLower: '$targetName' }] },
          targetType: '$targetType',
        },
        targetName: { $first: '$targetName' },
        avgRating: { $avg: '$rating' },
        avgDifficulty: { $avg: '$difficulty' },
        avgWorkload: { $avg: '$workload' },
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gte: MIN_REVIEWS_TO_PUBLISH_AVERAGE } } },
    { $sort: { count: -1, avgRating: -1 } },
    { $limit: 200 },
  ]));

  const found = await Whisper.find({
    campus: actor.campus,
    hiddenAt: { $exists: false },
    ...(query.about ? { targetKey: targetKeyOf(query.about) } : {}),
    ...(query.kind ? { targetType: query.kind } : {}),
  })
    .sort({ createdAt: -1 })
    .skip(paginate(query).skip)
    .limit(oneMore(query))
    .select('-author -hiddenBy -hiddenReason')
    .lean();
  const { rows: recent, pagination } = pageFrom(query, found);

  return ok({
    stats: stats.map((s) => ({
      targetName: s.targetName,
      targetType: s._id.targetType,
      avgRating: s.avgRating.toFixed(1),
      avgDifficulty: s.avgDifficulty.toFixed(1),
      avgWorkload: s.avgWorkload.toFixed(1),
      count: s.count,
    })),
    // Explicitly rebuilt rather than spread, so a field added to the schema
    // later cannot leak into the response by default.
    recent: recent.map((w) => ({
      _id: String(w._id),
      targetName: w.targetName,
      targetType: w.targetType,
      rating: w.rating,
      difficulty: w.difficulty,
      workload: w.workload,
      content: w.content,
      createdAt: w.createdAt,
    })),
    pagination,
    minReviews: MIN_REVIEWS_TO_PUBLISH_AVERAGE,
    minCohort: MIN_REPORTABLE_COHORT,
  });
});

export const POST = route(
  { body: createWhisperSchema, rateLimit: 'post' },
  async ({ actor, body }) => {
    const targetKey = targetKeyOf(body.targetName);
    if (!targetKey) throw ApiError.badRequest('That name does not contain any letters.');

    try {
      // Reuse the spelling the campus already uses for this target, so the
      // list does not fill up with variants of one name.
      const existing = await Whisper.findOne({ campus: actor.campus, targetKey })
        .select('targetName')
        .lean();

      const whisper = await Whisper.create({
        ...body,
        targetName: existing?.targetName ?? body.targetName,
        targetKey,
        author: actor.id,
        campus: actor.campus,
      });

      forget(`whispers:${actor.campus}`);
      // The stored row is not echoed back — returning it in a response tied to
      // this session is the one link the feature exists to avoid making.
      return created({ recorded: true, id: String(whisper._id) });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw ApiError.conflict(
          'You have already reviewed this one. Reviews are limited to one each so an average cannot be gamed.'
        );
      }
      throw error;
    }
  }
);

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  );
}
