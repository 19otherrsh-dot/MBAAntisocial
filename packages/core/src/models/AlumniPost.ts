import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const POST_MAX = 3000;
export const REPLY_MAX = 800;

export interface IAlumniReply {
  _id: Types.ObjectId;
  author: Types.ObjectId;
  text: string;
  createdAt: Date;
}

/**
 * News in the alumni app. Kept apart from the student feed: the two have
 * different readers, and a post must never turn up in the other by default.
 */
export interface IAlumniPost {
  _id: Types.ObjectId;
  campus: string;
  author: Types.ObjectId;
  text: string;
  link: string;
  /** Who can read it, e.g. `college` or `batch:2021`. See the app's `feed/audiences`. */
  audience: string;
  /** Written as the college, by its alumni office. */
  official: boolean;
  likes: Types.ObjectId[];
  replies: IAlumniReply[];
  reports: Array<{ by: Types.ObjectId; reason: string; at: Date }>;
  hiddenAt?: Date;
  hiddenBy?: Types.ObjectId;
  createdAt: Date;
}

const AlumniPostSchema = new Schema<IAlumniPost>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: POST_MAX },
    link: { type: String, default: '', maxlength: 2000 },
    audience: { type: String, required: true, maxlength: 60 },
    official: { type: Boolean, default: false },
    likes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    replies: [
      {
        author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        text: { type: String, required: true, trim: true, maxlength: REPLY_MAX },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    reports: [
      {
        _id: false,
        by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        reason: { type: String, default: '', maxlength: 300 },
        at: { type: Date, default: Date.now },
      },
    ],
    hiddenAt: { type: Date },
    hiddenBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
AlumniPostSchema.index({ campus: 1, audience: 1, createdAt: -1 });
AlumniPostSchema.index({ author: 1, campus: 1, createdAt: -1 });
AlumniPostSchema.index({ 'replies.author': 1 });

const AlumniPost =
  (mongoose.models.AlumniPost as Model<IAlumniPost>) || mongoose.model<IAlumniPost>('AlumniPost', AlumniPostSchema);
export default AlumniPost;
