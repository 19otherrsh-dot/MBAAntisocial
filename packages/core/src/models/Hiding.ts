import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { APP_IDS, type AppId } from './Institute';
import { MESSAGE_MAX, WHY_MAX } from '../moderation/limits';

/**
 * Something somebody wrote that moderators took out of sight: whose it was,
 * what they were told, and whether they asked for a second look. The words
 * themselves stay where they are, and are never copied here.
 */
export interface IHiding {
  _id: Types.ObjectId;
  campus: string;
  app: AppId;
  author: Types.ObjectId;
  /** Which kind of thing it is, as its app knows it, and where. */
  kind: string;
  target: Types.ObjectId;
  parent?: Types.ObjectId;
  /** What the app needs to undo it, when that is more than the thing itself. */
  ref?: Types.ObjectId;
  /** In a sentence: "Your post was hidden". */
  thing: string;
  reason: string;
  /** What the moderator wanted whoever wrote it to know. */
  message: string;
  /** Written without a name, so moderators are not given one here either. */
  anonymous: boolean;
  /** It cannot be put back, so there is nothing to ask for. */
  final: boolean;
  hiddenBy: Types.ObjectId;
  hiddenAt: Date;
  asked?: { why: string; at: Date };
  /** Asked, and not answered yet. */
  waiting: boolean;
  answer?: { by: Types.ObjectId; at: Date; message: string };
  backAt?: Date;
}

const HidingSchema = new Schema<IHiding>({
  campus: { type: String, required: true, maxlength: 120 },
  app: { type: String, enum: APP_IDS, required: true },
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, required: true, maxlength: 40 },
  target: { type: Schema.Types.ObjectId, required: true },
  parent: { type: Schema.Types.ObjectId },
  ref: { type: Schema.Types.ObjectId },
  thing: { type: String, required: true, maxlength: 40 },
  reason: { type: String, default: '', maxlength: 200 },
  message: { type: String, default: '', maxlength: MESSAGE_MAX },
  anonymous: { type: Boolean, default: false },
  final: { type: Boolean, default: false },
  hiddenBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  hiddenAt: { type: Date, required: true },
  asked: { type: new Schema({ why: { type: String, required: true, maxlength: WHY_MAX }, at: { type: Date, required: true } }, { _id: false }) },
  waiting: { type: Boolean, default: false },
  answer: { type: new Schema({ by: { type: Schema.Types.ObjectId, ref: 'User', required: true }, at: { type: Date, required: true }, message: { type: String, default: '', maxlength: MESSAGE_MAX } }, { _id: false }) },
  backAt: { type: Date },
});
// Who is waiting for an answer: a few, whoever long ago the rest was.
HidingSchema.index({ campus: 1, app: 1, 'asked.at': 1 }, { partialFilterExpression: { waiting: true } });
HidingSchema.index({ target: 1, hiddenAt: -1 });
HidingSchema.index({ author: 1, hiddenAt: -1 });

const Hiding = (mongoose.models.Hiding as Model<IHiding>) || mongoose.model<IHiding>('Hiding', HidingSchema);
export default Hiding;
