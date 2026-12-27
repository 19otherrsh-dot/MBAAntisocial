import { seenFrom } from '@campus/core/membership/access';
import { route, ok, created, oneMore, pageFrom, paginate } from '@campus/core/api/handler';
import { ApiError } from '@campus/core/api/errors';
import { createQuestionSchema, questionQuerySchema, questionActionSchema } from '@/lib/validation';
import { award, revoke, grantBadge } from '@/lib/gamification';
import { helpGivenBy } from '@campus/core/reputation/help';
import { notify } from '@campus/core/notifications';
import InterviewQuestion from '@campus/core/models/InterviewQuestion';
import Application from '@campus/core/models/Application';
import { companyKeyOf } from '@campus/core/company';
import { QUESTION_FRESHNESS_MONTHS } from '@campus/core/constants';
import type { QueryFilter } from 'mongoose';
import type { IInterviewQuestion } from '@campus/core/models/InterviewQuestion';
import { FIVE_MINUTES, forget, remember } from '@campus/core/cache';

const CONTRIBUTOR_FIELDS = 'name image year batch karma badges memberships';

const bankKey = (campus: string) => `questions:${campus}`;

/** How much a college knows, and about whom. Drives the filter, and shows at a glance which employers are covered. */
async function bankOf(campus: string) {
  const rows = await InterviewQuestion.aggregate<{ _id: string; company: string; count: number }>([
    { $match: { campus, hiddenAt: { $exists: false } } },
    { $group: { _id: '$companyKey', company: { $first: '$company' }, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  return { total: rows.reduce((sum, { count }) => sum + count, 0), companies: rows.slice(0, 60).map(({ _id, company, count }) => ({ key: _id, company, count })) };
}

/**
 * The campus interview-question bank.
 *
 * Campus-scoped like everything else, which is the entire point: a generic
 * marketplace has users spread across every institute, so its density for any
 * one company at any one campus rounds to zero. "What the panel asked here,
 * last December" can only exist where the graph is a single batch.
 */
export const GET = route({ query: questionQuerySchema }, async ({ actor, query }) => {
  const { skip, limit } = paginate(query);

  const filter: QueryFilter<IInterviewQuestion> = {
    campus: actor.campus,
    hiddenAt: { $exists: false },
  };

  if (query.company) filter.companyKey = companyKeyOf(query.company);
  if (query.track) filter.track = query.track;
  if (query.roundType) filter.roundType = query.roundType;
  if (query.search) filter.$text = { $search: query.search };

  const sort = query.search
    ? { score: { $meta: 'textScore' } }
    : query.sort === 'useful'
      ? { upvoteCount: -1, askedAt: -1 }
      : { askedAt: -1 };

  const [found, bank] = await Promise.all([
    InterviewQuestion.find(filter, query.search ? { score: { $meta: 'textScore' } } : {})
      .sort(sort as never)
      .skip(skip)
      .limit(oneMore(query))
      .populate('contributor', CONTRIBUTOR_FIELDS)
      .lean(),
    // Working this out reads the whole bank, and it hardly changes from one minute to the next.
    remember(bankKey(actor.campus), FIVE_MINUTES, () => bankOf(actor.campus)),
  ]);
  const { rows: questions, pagination } = pageFrom(query, found);

  const staleBefore = new Date();
  staleBefore.setMonth(staleBefore.getMonth() - QUESTION_FRESHNESS_MONTHS);

  const shown = questions.map((question) => serialiseQuestion(seenFrom(question.campus, question), actor.id, staleBefore));
  // Only for people who are named, so an anonymous post cannot be told apart by its author's standing.
  const idOf = (person: unknown) => String((person as { _id: unknown })._id);
  const help = await helpGivenBy(actor.campus, shown.flatMap(({ contributor }) => (contributor ? [idOf(contributor)] : [])));

  return ok({
    questions: shown.map((question) => ({ ...question, help: question.contributor ? help.get(idOf(question.contributor)) : undefined })),
    ...bank,
    pagination,
  });
});

export const POST = route({ body: createQuestionSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  const key = companyKeyOf(body.company);
  if (!key) throw ApiError.badRequest('That company name does not contain any letters.');

  /*
   * A question logged from a tracked round is marked verified, because the
   * pipeline already records that this person sat that round at that company.
   * A freehand entry is still welcome but is not given the same standing.
   */
  let verified = false;
  let sourceApplication: string | undefined;
  let sourceRound: string | undefined;

  if (body.applicationId && body.roundId) {
    const application = await Application.findOne({ _id: body.applicationId, user: actor.id });
    const round = application?.rounds.find((entry) => String(entry._id) === body.roundId);

    if (application && round) {
      verified = true;
      sourceApplication = String(application._id);
      sourceRound = String(round._id);

      round.questionsLogged += 1;
      round.intelPromptedAt ??= new Date();
      await application.save();
    }
  }

  const question = await InterviewQuestion.create({
    contributor: actor.id,
    campus: actor.campus,
    company: body.company,
    companyKey: key,
    role: body.role,
    track: body.track,
    roundType: body.roundType,
    question: body.question,
    guidance: body.guidance,
    difficulty: body.difficulty,
    tags: [...new Set(body.tags.map((tag) => tag.toLowerCase()))],
    askedAt: body.askedAt,
    anonymous: body.anonymous,
    sourceApplication,
    sourceRound,
    verified,
  });

  forget(bankKey(actor.campus));
  forget(`companies:${actor.campus}`);
  await award(actor.id, 'question_contributed', { entityType: 'question', entity: question._id });

  const contributed = await InterviewQuestion.countDocuments({
    contributor: actor.id,
    hiddenAt: { $exists: false },
  });
  if (contributed >= 1) await grantBadge(actor.id, 'first_intel');
  if (contributed >= 10) await grantBadge(actor.id, 'intel_10');

  const populated = await InterviewQuestion.findById(question._id)
    .populate('contributor', CONTRIBUTOR_FIELDS)
    .lean();

  return created({ question: serialiseQuestion(seenFrom(actor.campus, populated!), actor.id, new Date(0)) });
});

export const PATCH = route({ body: questionActionSchema, rateLimit: 'write' }, async ({ actor, body }) => {
  const question = await InterviewQuestion.findOne({
    _id: body.questionId,
    campus: actor.campus,
    hiddenAt: { $exists: false },
  });
  if (!question) throw ApiError.notFound('That question is not available.');

  if (body.action === 'delete') {
    if (question.contributor.toString() !== actor.id && !actor.canModerate) {
      throw ApiError.forbidden('That is not yours to remove.');
    }
    await question.deleteOne();
    await revoke(question.contributor.toString(), 'question_contributed', question._id);
    return ok({ deleted: true });
  }

  const isOwn = question.contributor.toString() === actor.id;
  if (isOwn) throw ApiError.badRequest('You cannot upvote your own contribution.');

  const hasUpvoted = question.upvotes.some((id) => id.toString() === actor.id);

  const update = hasUpvoted
    ? { $pull: { upvotes: actor.id }, $inc: { upvoteCount: -1 } }
    : { $addToSet: { upvotes: actor.id }, $inc: { upvoteCount: 1 } };

  const updated = await InterviewQuestion.findByIdAndUpdate(question._id, update, { new: true })
    .select('upvoteCount')
    .lean();

  const contributorId = question.contributor.toString();

  if (hasUpvoted) {
    await revoke(contributorId, 'question_upvoted', question._id);
  } else {
    await award(contributorId, 'question_upvoted', { entityType: 'question', entity: question._id });
    await award(actor.id, 'upvote_given', { entityType: 'question', entity: question._id });
    await notify({
      user: contributorId,
      kind: 'question_upvoted',
      title: 'Your interview intel helped someone',
      body: question.question.slice(0, 140),
      href: `/intel?company=${encodeURIComponent(question.company)}`,
      entityType: 'question',
      entity: question._id,
      actor: actor.id,
    });
  }

  return ok({ upvoted: !hasUpvoted, upvoteCount: updated?.upvoteCount ?? 0 });
});

type LeanQuestion = Omit<IInterviewQuestion, 'contributor' | 'upvotes'> & {
  _id: unknown;
  contributor: unknown;
  upvotes?: unknown;
};

function serialiseQuestion(question: LeanQuestion, viewerId: string, staleBefore: Date) {
  const upvotes = (question.upvotes as Array<{ toString(): string }> | undefined) ?? [];
  const contributorId = String(
    (question.contributor as { _id?: unknown })?._id ?? question.contributor
  );
  const isOwn = contributorId === viewerId;

  return {
    ...question,
    _id: String(question._id),
    // The name is withheld from everyone except the person who wrote it. The id
    // stays server-side for moderation and karma; this only hides a byline.
    contributor: question.anonymous && !isOwn ? null : question.contributor,
    upvotes: undefined,
    hasUpvoted: upvotes.some((id) => String(id) === viewerId),
    isOwn,
    /** Older than the freshness window — still useful, but flag it as dated. */
    dated: new Date(question.askedAt) < staleBefore,
  };
}
