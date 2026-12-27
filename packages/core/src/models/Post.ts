import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  POST_CATEGORIES,
  REACTION_KINDS,
  MAX_POST_LENGTH,
  type PostCategory,
  type ReactionKind,
} from '../constants';
import { PORTAL_IDS, type PortalId } from '../portals';

export const POST_AUDIENCES = ['portal', 'campus', 'everyone'] as const;
export type PostAudience = (typeof POST_AUDIENCES)[number];

export interface IPost {
  _id: Types.ObjectId;
  author: Types.ObjectId;
  campus: string;
  batch: string;
  /** The author's field when they wrote it. */
  portal: PortalId;

  content: string;
  category: PostCategory;
  /**
   * Who can read it, as its author chose: their field at their college, their
   * college, or everyone. Everyone means every college that shares the feed at
   * the time of reading. See `feed/reach.ts`.
   */
  audience: PostAudience;
  /** Attached links, rendered as cards. No image host is wired up yet. */
  links: string[];

  /** How many of each kind. Who gave them is in `Discussion`, as are the replies. */
  reactionCounts: Partial<Record<ReactionKind, number>>;
  commentCount: number;

  /** Set when a post is answered, so "Ask" posts can be filtered to open ones. */
  resolvedAt?: Date;

  /** Reported by enough people to be put aside until a moderator has looked. */
  heldAt?: Date;
  hiddenAt?: Date;
  hiddenBy?: Types.ObjectId;
  hiddenReason: string;

  createdAt: Date;
  updatedAt: Date;
}

type PostModel = Model<IPost>;

const PostSchema = new Schema<IPost, PostModel>(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    campus: { type: String, required: true },
    batch: { type: String, default: '' },
    portal: { type: String, enum: PORTAL_IDS, default: 'general' },

    content: { type: String, required: true, trim: true, maxlength: MAX_POST_LENGTH },
    category: { type: String, enum: POST_CATEGORIES, default: 'general' },
    audience: { type: String, enum: POST_AUDIENCES, default: 'campus' },
    links: [{ type: String, maxlength: 2000 }],

    reactionCounts: { _id: false, ...Object.fromEntries(REACTION_KINDS.map((kind) => [kind, { type: Number, default: 0 }])) },
    commentCount: { type: Number, default: 0, min: 0 },

    resolvedAt: { type: Date },

    heldAt: { type: Date },
    hiddenAt: { type: Date },
    hiddenBy: { type: Schema.Types.ObjectId, ref: 'User' },
    hiddenReason: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

// The feed read path: one campus, newest first, optionally by category.
PostSchema.index({ campus: 1, hiddenAt: 1, createdAt: -1 });
PostSchema.index({ campus: 1, category: 1, createdAt: -1 });
// The other colleges in a shared feed.
PostSchema.index({ audience: 1, createdAt: -1 });
PostSchema.index({ author: 1, createdAt: -1 });
// One field, across colleges.
PostSchema.index({ portal: 1, createdAt: -1 });

const Post =
  (mongoose.models.Post as PostModel) || mongoose.model<IPost, PostModel>('Post', PostSchema);

export default Post;
