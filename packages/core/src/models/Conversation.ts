import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** Two people's messages, summed up for the list: the last one, and how many each has not read. */
export interface IConversation {
  _id: Types.ObjectId;
  /** Both ids in order, so there is one for each pair. */
  pair: string;
  people: Types.ObjectId[];
  last: { from: Types.ObjectId; content: string; at: Date };
  unread: Record<string, number>;
}

const ConversationSchema = new Schema<IConversation>({
  pair: { type: String, required: true, unique: true, maxlength: 60 },
  people: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
  last: {
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, default: '', maxlength: 200 },
    at: { type: Date, required: true },
  },
  unread: { type: Schema.Types.Mixed, default: {} },
}, { minimize: false });
ConversationSchema.index({ people: 1, 'last.at': -1 });

const Conversation = (mongoose.models.Conversation as Model<IConversation>) || mongoose.model<IConversation>('Conversation', ConversationSchema);
export default Conversation;
