import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { ROLE_TRACKS, type RoleTrack } from '../constants';

export interface IDeck {
  _id: Types.ObjectId;
  campus: string;
  owner: Types.ObjectId;
  title: string;
  about: string;
  track: RoleTrack | null;
  /** Whether others at the college can find it and study it. */
  shared: boolean;
  /** Kept in step with its cards. */
  count: number;
  hiddenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const DeckSchema = new Schema<IDeck>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    about: { type: String, default: '', trim: true, maxlength: 200 },
    track: { type: String, enum: [...ROLE_TRACKS, null], default: null },
    shared: { type: Boolean, default: false },
    count: { type: Number, default: 0, min: 0 },
    hiddenAt: { type: Date },
  },
  { timestamps: true }
);
DeckSchema.index({ owner: 1, updatedAt: -1 });
DeckSchema.index({ campus: 1, shared: 1, updatedAt: -1 });

export interface ICard {
  _id: Types.ObjectId;
  deck: Types.ObjectId;
  campus: string;
  front: string;
  back: string;
  createdAt: Date;
  updatedAt: Date;
}
const CardSchema = new Schema<ICard>(
  {
    deck: { type: Schema.Types.ObjectId, ref: 'Deck', required: true },
    campus: { type: String, required: true, maxlength: 120 },
    front: { type: String, required: true, trim: true, maxlength: 500 },
    back: { type: String, required: true, trim: true, maxlength: 1500 },
  },
  { timestamps: true }
);
CardSchema.index({ deck: 1, _id: 1 });

/** Someone studying a deck: their own, or one a classmate shares. */
export interface IDeckStudy {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  deck: Types.ObjectId;
  createdAt: Date;
}
const DeckStudySchema = new Schema<IDeckStudy>(
  { user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, deck: { type: Schema.Types.ObjectId, ref: 'Deck', required: true } },
  { timestamps: { createdAt: true, updatedAt: false } }
);
DeckStudySchema.index({ user: 1, deck: 1 }, { unique: true });
DeckStudySchema.index({ deck: 1 });

/** How well one person knows one card. Nobody else sees it, whoever's deck it is. */
export interface ICardMemory {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  card: Types.ObjectId;
  deck: Types.ObjectId;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  due: Date;
  reviewedAt: Date;
  createdAt: Date;
}
const CardMemorySchema = new Schema<ICardMemory>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    card: { type: Schema.Types.ObjectId, ref: 'Card', required: true },
    deck: { type: Schema.Types.ObjectId, ref: 'Deck', required: true },
    interval: { type: Number, required: true }, ease: { type: Number, required: true }, reps: { type: Number, required: true }, lapses: { type: Number, required: true },
    due: { type: Date, required: true },
    reviewedAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
CardMemorySchema.index({ user: 1, card: 1 }, { unique: true });
CardMemorySchema.index({ user: 1, due: 1 });
CardMemorySchema.index({ user: 1, reviewedAt: -1 });
CardMemorySchema.index({ deck: 1 });
CardMemorySchema.index({ card: 1 });

export const Deck = (mongoose.models.Deck as Model<IDeck>) || mongoose.model<IDeck>('Deck', DeckSchema);
export const Card = (mongoose.models.Card as Model<ICard>) || mongoose.model<ICard>('Card', CardSchema);
export const DeckStudy = (mongoose.models.DeckStudy as Model<IDeckStudy>) || mongoose.model<IDeckStudy>('DeckStudy', DeckStudySchema);
export const CardMemory = (mongoose.models.CardMemory as Model<ICardMemory>) || mongoose.model<ICardMemory>('CardMemory', CardMemorySchema);
