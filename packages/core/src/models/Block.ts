import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** One person not wanting to hear from another. Holds everywhere they could meet, in both apps. */
export interface IBlock {
  _id: Types.ObjectId;
  by: Types.ObjectId;
  who: Types.ObjectId;
  createdAt: Date;
}

const BlockSchema = new Schema<IBlock>(
  {
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    who: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
BlockSchema.index({ by: 1, who: 1 }, { unique: true });
BlockSchema.index({ who: 1 });

const Block = (mongoose.models.Block as Model<IBlock>) || mongoose.model<IBlock>('Block', BlockSchema);
export default Block;
