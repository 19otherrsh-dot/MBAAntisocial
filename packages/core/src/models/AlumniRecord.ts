import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** What a college knows about a graduate. The same fields in a file, a form and the database. */
export interface RecordFields {
  name: string;
  email: string;
  phone: string;
  rollNumber: string;
  programme: string;
  department: string;
  gradYear: number;
  employer: string;
  jobTitle: string;
  industry: string;
  city: string;
}

/**
 * A line on the college's own list of graduates. It is the college's record,
 * not the person's account: nobody appears in the directory because of it, and
 * it changes nothing on their profile once they have joined.
 */
export interface IAlumniRecord extends RecordFields {
  _id: Types.ObjectId;
  campus: string;
  /** What the record is recognised by. See `alumni/identity`. */
  keys: string[];
  source: 'import' | 'manual' | 'request';
  importId?: Types.ObjectId;
  /** The account that joined with it. */
  claimedBy?: Types.ObjectId;
  claimedAt?: Date;
  invitedAt?: Date;
  /** Whoever got the link said it was not theirs, so the address is wrong. */
  disputedAt?: Date;
  /** The person left and asked the college to delete this too. */
  erasureRequestedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const text = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });

const AlumniRecordSchema = new Schema<IAlumniRecord>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { ...text(200), lowercase: true },
    phone: text(30),
    rollNumber: text(60),
    programme: text(120),
    department: text(120),
    gradYear: { type: Number, required: true, min: 1900, max: 2100 },
    employer: text(160),
    jobTitle: text(160),
    industry: text(80),
    city: text(80),
    keys: { type: [String], default: [] },
    source: { type: String, enum: ['import', 'manual', 'request'], required: true },
    importId: { type: Schema.Types.ObjectId, ref: 'AlumniImport' },
    claimedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    claimedAt: { type: Date },
    invitedAt: { type: Date },
    disputedAt: { type: Date },
    erasureRequestedAt: { type: Date },
  },
  { timestamps: true }
);
// Finding the record a file row or a person refers to.
AlumniRecordSchema.index({ campus: 1, keys: 1 });
/** The records screen, and picking people to invite. Also the shortest way to count them: one line each, where `keys` has several. */
export const RECORDS_ORDER = { campus: 1, gradYear: -1, _id: 1 } as const;
AlumniRecordSchema.index(RECORDS_ORDER);
// For finding whose address turned out not to work.
AlumniRecordSchema.index({ campus: 1, email: 1 });
AlumniRecordSchema.index({ importId: 1 }, { partialFilterExpression: { importId: { $exists: true } } });
// Nobody joins one college twice.
AlumniRecordSchema.index({ claimedBy: 1, campus: 1 }, { unique: true, partialFilterExpression: { claimedBy: { $exists: true } } });

const AlumniRecord =
  (mongoose.models.AlumniRecord as Model<IAlumniRecord>) || mongoose.model<IAlumniRecord>('AlumniRecord', AlumniRecordSchema);
export default AlumniRecord;
