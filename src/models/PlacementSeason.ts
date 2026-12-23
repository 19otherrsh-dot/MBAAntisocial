import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { SEASON_AUDIENCES, type SeasonAudience } from '@/lib/constants';

/** One placement season at one campus, e.g. "Finals 2026-27". Set by staff. */
export interface IPlacementSeason {
  _id: Types.ObjectId;
  campus: string;
  name: string;
  startsAt: Date;
  endsAt: Date;
  audience: SeasonAudience;
  setBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PlacementSeasonSchema = new Schema<IPlacementSeason>(
  {
    campus: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    audience: { type: String, enum: SEASON_AUDIENCES, default: 'all' },
    setBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

PlacementSeasonSchema.index({ campus: 1, endsAt: 1 });

const PlacementSeason =
  (mongoose.models.PlacementSeason as Model<IPlacementSeason>) ||
  mongoose.model<IPlacementSeason>('PlacementSeason', PlacementSeasonSchema);

export default PlacementSeason;
