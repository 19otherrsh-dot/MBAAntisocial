import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { CALENDAR_IDS, type CalendarId } from '../calendars/provider';

/** The calendar someone has connected. One each. */
export interface ICalendarConnection {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  provider: CalendarId;
  /** Sealed; see `security/secret-box`. */
  refreshToken: string;
  /** Set when the provider stops accepting it, until they connect again. */
  brokenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const CalendarConnectionSchema = new Schema<ICalendarConnection>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    provider: { type: String, enum: CALENDAR_IDS, required: true },
    refreshToken: { type: String, required: true, select: false },
    brokenAt: { type: Date },
  },
  { timestamps: true }
);

/** One session in one person's calendar. */
export interface ICalendarEntry {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  slot: Types.ObjectId;
  provider: CalendarId;
  eventId: string;
  createdAt: Date;
}
const CalendarEntrySchema = new Schema<ICalendarEntry>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    slot: { type: Schema.Types.ObjectId, ref: 'InterviewSlot', required: true },
    provider: { type: String, enum: CALENDAR_IDS, required: true },
    eventId: { type: String, required: true, maxlength: 1024 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
CalendarEntrySchema.index({ slot: 1, user: 1 }, { unique: true });
CalendarEntrySchema.index({ user: 1 });
// Long over by then: nothing will move it.
CalendarEntrySchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export const CalendarConnection =
  (mongoose.models.CalendarConnection as Model<ICalendarConnection>) || mongoose.model<ICalendarConnection>('CalendarConnection', CalendarConnectionSchema);
export const CalendarEntry =
  (mongoose.models.CalendarEntry as Model<ICalendarEntry>) || mongoose.model<ICalendarEntry>('CalendarEntry', CalendarEntrySchema);
