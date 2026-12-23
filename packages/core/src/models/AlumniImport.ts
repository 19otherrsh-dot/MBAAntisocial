import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** `checking` and `importing` are done in the background; the rest wait for the person. */
export const IMPORT_STATUSES = ['uploading', 'checking', 'ready', 'importing', 'done', 'undoing', 'undone'] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

export const ROW_OUTCOMES = ['waiting', 'new', 'update', 'same', 'repeat', 'problem'] as const;
export type RowOutcome = (typeof ROW_OUTCOMES)[number];
export type ImportCounts = Record<Exclude<RowOutcome, 'waiting'>, number>;

/** One uploaded file, from upload to undo. */
export interface IAlumniImport {
  _id: Types.ObjectId;
  campus: string;
  fileName: string;
  headers: string[];
  rowCount: number;
  /** Which column of the file fills each field, by position. */
  mapping: Record<string, number>;
  /** What to do with someone already on the list. */
  onMatch: string;
  status: ImportStatus;
  counts: ImportCounts;
  /** Rows brought in with something left out, e.g. an email that is not one. */
  withNotes: number;
  createdBy: Types.ObjectId;
  createdByName: string;
  finishedAt?: Date;
  /** Set while it is under way. One at a time per college. */
  active?: true;
  createdAt: Date;
}

/** A row of the file, kept so mistakes can be explained and undone. Removed after `KEEP_DAYS`. */
export interface IAlumniImportRow {
  _id: Types.ObjectId;
  importId: Types.ObjectId;
  campus: string;
  line: number;
  cells: string[];
  keys: string[];
  outcome: RowOutcome;
  notes: string[];
  record?: Types.ObjectId;
  /** For undo: what this row changed, and what was there before. */
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  createdAt: Date;
}

/** How long an import can be undone. After this the uploaded rows are gone. */
export const KEEP_DAYS = 30;

const count = { type: Number, default: 0 };
const AlumniImportSchema = new Schema<IAlumniImport>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    fileName: { type: String, required: true, maxlength: 200 },
    headers: [{ type: String, maxlength: 200 }],
    rowCount: { type: Number, required: true },
    mapping: { type: Schema.Types.Mixed, default: {} },
    onMatch: { type: String, default: 'fill', maxlength: 20 },
    status: { type: String, enum: IMPORT_STATUSES, default: 'uploading' },
    counts: { new: count, update: count, same: count, repeat: count, problem: count },
    withNotes: count,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, default: '', maxlength: 120 },
    finishedAt: { type: Date },
    active: { type: Boolean },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false }
);
AlumniImportSchema.index({ campus: 1, createdAt: -1 });
AlumniImportSchema.index({ campus: 1 }, { unique: true, partialFilterExpression: { active: true }, name: 'one_at_a_time' });

const AlumniImportRowSchema = new Schema<IAlumniImportRow>(
  {
    importId: { type: Schema.Types.ObjectId, ref: 'AlumniImport', required: true },
    campus: { type: String, required: true, maxlength: 120 },
    line: { type: Number, required: true },
    cells: [{ type: String, maxlength: 500 }],
    keys: { type: [String], default: [] },
    outcome: { type: String, enum: ROW_OUTCOMES, default: 'waiting' },
    notes: { type: [String], default: [] },
    record: { type: Schema.Types.ObjectId, ref: 'AlumniRecord' },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
AlumniImportRowSchema.index({ importId: 1, line: 1 }, { unique: true });
AlumniImportRowSchema.index({ importId: 1, keys: 1 });
AlumniImportRowSchema.index({ importId: 1, outcome: 1, line: 1 });
AlumniImportRowSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP_DAYS * 24 * 60 * 60 });

const AlumniImport =
  (mongoose.models.AlumniImport as Model<IAlumniImport>) || mongoose.model<IAlumniImport>('AlumniImport', AlumniImportSchema);
export const AlumniImportRow =
  (mongoose.models.AlumniImportRow as Model<IAlumniImportRow>) || mongoose.model<IAlumniImportRow>('AlumniImportRow', AlumniImportRowSchema);
export default AlumniImport;
