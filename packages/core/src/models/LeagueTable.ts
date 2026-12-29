import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** Up to thirty people from one college, on the same rung, for one week. Who they are is on their `WeekScore`. */
export interface ILeagueTable {
  _id: Types.ObjectId;
  /** The Monday it began. */
  week: string;
  campus: string;
  tier: number;
  /** Seats taken. */
  count: number;
  /** When its people were moved up or down. */
  settledAt?: Date;
  createdAt: Date;
}

const LeagueTableSchema = new Schema<ILeagueTable>({
  week: { type: String, required: true, maxlength: 10 },
  campus: { type: String, required: true, maxlength: 120 },
  tier: { type: Number, required: true, min: 0, max: 20 },
  count: { type: Number, default: 0 },
  settledAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});
LeagueTableSchema.index({ week: 1, campus: 1, tier: 1, count: 1 });
LeagueTableSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export default (mongoose.models.LeagueTable as Model<ILeagueTable>) ?? mongoose.model<ILeagueTable>('LeagueTable', LeagueTableSchema);
