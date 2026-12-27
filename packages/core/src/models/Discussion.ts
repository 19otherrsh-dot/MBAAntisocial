import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { MAX_COMMENT_LENGTH, REACTION_KINDS, type ReactionKind } from '../constants';

/**
 * What people say and feel under a post. Kept apart from the post, because a
 * post read by every college can gather thousands of both, and a page of the
 * feed needs none of them: only how many there are.
 */
export interface IPostReply {
  _id: Types.ObjectId;
  post: Types.ObjectId;
  /** The post's college, whose moderators deal with it. */
  campus: string;
  /** The post was for everyone, so people elsewhere may have read this. */
  everyone: boolean;
  author: Types.ObjectId;
  content: string;
  /** The one who asked can mark what answered it. */
  markedUseful: boolean;
  /** Reported by enough people to be put aside until a moderator has looked. */
  heldAt?: Date;
  hiddenAt?: Date;
  createdAt: Date;
}

const PostReplySchema = new Schema<IPostReply>({
  post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
  campus: { type: String, required: true, maxlength: 120 },
  everyone: { type: Boolean, default: false },
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true, trim: true, maxlength: MAX_COMMENT_LENGTH },
  markedUseful: { type: Boolean, default: false },
  heldAt: { type: Date },
  hiddenAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});
PostReplySchema.index({ post: 1, createdAt: 1 });
PostReplySchema.index({ post: 1 }, { name: 'answers', partialFilterExpression: { markedUseful: true } });
PostReplySchema.index({ author: 1, everyone: 1 });

export interface IPostReaction {
  _id: Types.ObjectId;
  post: Types.ObjectId;
  user: Types.ObjectId;
  kind: ReactionKind;
}

const PostReactionSchema = new Schema<IPostReaction>({
  post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: REACTION_KINDS, required: true },
});
// One of each kind for each person, which is also what makes the counts right when two taps arrive together.
PostReactionSchema.index({ post: 1, user: 1, kind: 1 }, { unique: true });
PostReactionSchema.index({ user: 1 });

export const PostReply = (mongoose.models.PostReply as Model<IPostReply>) || mongoose.model<IPostReply>('PostReply', PostReplySchema);
export const PostReaction = (mongoose.models.PostReaction as Model<IPostReaction>) || mongoose.model<IPostReaction>('PostReaction', PostReactionSchema);
