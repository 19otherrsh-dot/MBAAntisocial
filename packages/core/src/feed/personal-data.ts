import { inParallel } from '../batches';
import type { PersonalData } from '../account/personal-data';
import { PostReaction, PostReply } from '../models/Discussion';
import Post from '../models/Post';
import { deletePosts, recount } from './discussion';

export const FEED_DATA: PersonalData = {
  async collect({ id }) {
    const [posts, replies, reactions] = await Promise.all([
      Post.find({ author: id }).lean(),
      PostReply.find({ author: id }).select('post content createdAt -_id').lean(),
      PostReaction.find({ user: id }).select('post kind -_id').lean(),
    ]);
    return { posts, postReplies: replies, postReactions: reactions };
  },
  async erase({ id }) {
    await deletePosts((await Post.find({ author: id }).select('_id').lean()).map(({ _id }) => _id));
    const answered = await PostReply.distinct('post', { author: id });
    const reactions = await PostReaction.find({ user: id }).select('post kind').lean();
    await Promise.all([PostReply.deleteMany({ author: id }), PostReaction.deleteMany({ user: id })]);
    await inParallel(answered, 10, recount);
    if (reactions.length) await Post.bulkWrite(reactions.map(({ post, kind }) => ({ updateOne: { filter: { _id: post }, update: { $inc: { [`reactionCounts.${kind}`]: -1 } } } })));
  },
};
