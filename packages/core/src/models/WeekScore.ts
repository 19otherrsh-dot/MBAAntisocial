import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** One person's week in the league. Added up as it happens, so nobody has to add up everyone's to draw the board. */
export interface IWeekScore {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  /** The Monday it began, e.g. "2026-12-21". */
  week: string;
  xp: number;
  /** Colleges they are in good standing at. */
  campuses: string[];
  /** They asked to be on the board. */
  listed: boolean;
  /** The table they were given, and its rung. */
  table?: Types.ObjectId;
  tier?: number;
  /** How it ended. Written once the week is over. */
  place?: number;
  moved?: -1 | 0 | 1;
  createdAt: Date;
}

const WeekScoreSchema = new Schema<IWeekScore>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  week: { type: String, required: true, maxlength: 10 },
  xp: { type: Number, default: 0 },
  campuses: [{ type: String, maxlength: 120 }],
  listed: { type: Boolean, default: false },
  table: { type: Schema.Types.ObjectId, ref: 'LeagueTable' },
  tier: { type: Number, min: 0, max: 20 },
  place: { type: Number, min: 1 },
  moved: { type: Number, min: -1, max: 1 },
  createdAt: { type: Date, default: Date.now },
});
WeekScoreSchema.index({ user: 1, week: 1 }, { unique: true });
// One table, best first.
WeekScoreSchema.index({ table: 1, xp: -1 }, { partialFilterExpression: { table: { $exists: true } } });
WeekScoreSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

const WeekScore = (mongoose.models.WeekScore as Model<IWeekScore>) || mongoose.model<IWeekScore>('WeekScore', WeekScoreSchema);
export default WeekScore;
