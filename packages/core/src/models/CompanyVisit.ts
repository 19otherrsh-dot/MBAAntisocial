import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { SEASON_AUDIENCES, VISIT_KINDS, type SeasonAudience, type VisitKind } from '../constants';
import { companyKeyOf } from '../company';

/** A company coming to campus: a talk, a test, an interview day. Added by staff. */
export interface ICompanyVisit {
  _id: Types.ObjectId;
  campus: string;
  company: string;
  companyKey: string;
  kind: VisitKind;
  startsAt: Date;
  endsAt?: Date;
  venue: string;
  note: string;
  audience: SeasonAudience;
  addedBy?: Types.ObjectId;
  /** Kept rather than deleted, so people who planned around it see it is off. */
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CompanyVisitSchema = new Schema<ICompanyVisit>(
  {
    campus: { type: String, required: true },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    companyKey: { type: String, required: true },
    kind: { type: String, enum: VISIT_KINDS, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date },
    venue: { type: String, default: '', trim: true, maxlength: 160 },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    audience: { type: String, enum: SEASON_AUDIENCES, default: 'all' },
    addedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);

CompanyVisitSchema.pre('validate', function normaliseCompany() {
  if (this.isModified('company')) this.companyKey = companyKeyOf(this.company);
});

CompanyVisitSchema.index({ campus: 1, startsAt: 1 });
CompanyVisitSchema.index({ startsAt: 1 });
CompanyVisitSchema.index({ campus: 1, companyKey: 1, startsAt: 1 });

const CompanyVisit =
  (mongoose.models.CompanyVisit as Model<ICompanyVisit>) ||
  mongoose.model<ICompanyVisit>('CompanyVisit', CompanyVisitSchema);

export default CompanyVisit;
