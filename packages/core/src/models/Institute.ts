import type { CvFormat } from '../cv/format';
import { CV_SECTIONS } from '../cv/content';
import { PORTAL_IDS, type PortalId } from '../portals';
import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** The apps a college can switch on. */
export const APP_IDS = ['student', 'alumni'] as const;
export type AppId = (typeof APP_IDS)[number];

/** Whose feed a college's students read: whatever the platform is set to, one shared with other colleges, or their own. */
export const FEED_REACHES = ['platform', 'open', 'college'] as const;
export type FeedReach = (typeof FEED_REACHES)[number];

export interface Programme {
  name: string;
  durationYears: number;
}

/** A trial: when it began, how long it runs, and what share, in percent, each measure should reach. */
export interface Pilot {
  startedAt: Date;
  weeks: number;
  goals: { joined: number; returned: number; answered: number };
}

/**
 * A college on the platform.
 *
 * `key` never changes: it is the value stored as `campus` on every record in
 * the database, and what keeps one college's data apart from another's. The
 * name people see is separate, so a college can be renamed without touching
 * its data.
 */
export interface IInstitute {
  _id: Types.ObjectId;
  key: string;
  name: string;
  slug: string;
  /** Addresses at these domains prove membership. */
  emailDomains: string[];
  /** With no email domain, whether anyone may pick this college at sign-up. Otherwise it is invitation only. */
  openSignup: boolean;
  /** Web addresses that open with this college's branding. */
  hosts: string[];
  branding: { logoUrl: string; colour: string };
  /** The fields of study it has. None picked means all of them. */
  portals: PortalId[];
  programmes: Programme[];
  departments: string[];
  apps: Record<AppId, boolean>;
  feed: FeedReach;
  /** How the alumni office wants to work. */
  alumniOffice: { replyTo: string; joinOpen: boolean };
  plan: string;
  /** Limits agreed for this college alone, over the plan's. */
  limits: Map<string, number> | Record<string, number>;
  /** Set while the college is trying it out, with what would make the trial a success. */
  pilot?: Pilot;
  /** How its students' CVs look. Unset means the usual format. */
  cvFormat?: CvFormat;
  /** Its plan has run out: it keeps what it has and cannot add to it. Worked out by `billing/state.ts`. */
  limited: boolean;
  /** There to be shown to colleges that are thinking about joining. Everything in it is made up: see `institutes/demo.ts`. */
  demo: boolean;
  status: 'active' | 'paused';
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const percent = { type: Number, required: true, min: 1, max: 100 };
const InstituteSchema = new Schema<IInstitute>(
  {
    key: { type: String, required: true, unique: true, trim: true, maxlength: 120, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 60 },
    emailDomains: [{ type: String, lowercase: true, trim: true, maxlength: 120 }],
    openSignup: { type: Boolean, default: false },
    hosts: [{ type: String, lowercase: true, trim: true, maxlength: 200 }],
    branding: {
      logoUrl: { type: String, default: '', maxlength: 500 },
      colour: { type: String, default: '', maxlength: 7 },
    },
    portals: [{ type: String, enum: PORTAL_IDS }],
    programmes: [
      {
        _id: false,
        name: { type: String, required: true, trim: true, maxlength: 80 },
        durationYears: { type: Number, default: 2, min: 1, max: 6 },
      },
    ],
    departments: [{ type: String, trim: true, maxlength: 80 }],
    apps: { student: { type: Boolean, default: true }, alumni: { type: Boolean, default: false } },
    feed: { type: String, enum: FEED_REACHES, default: 'platform' },
    alumniOffice: {
      replyTo: { type: String, default: '', lowercase: true, trim: true, maxlength: 200 },
      joinOpen: { type: Boolean, default: true },
    },
    plan: { type: String, default: 'pilot', maxlength: 40 },
    limits: { type: Map, of: Number, default: () => new Map() },
    pilot: {
      type: new Schema(
        { startedAt: { type: Date, required: true }, weeks: { type: Number, required: true, min: 1, max: 52 }, goals: { joined: percent, returned: percent, answered: percent } },
        { _id: false }
      ),
    },
    cvFormat: {
      type: new Schema(
        {
          sections: [{ _id: false, id: { type: String, enum: CV_SECTIONS, required: true }, label: { type: String, default: '', maxlength: 40 } }],
          pages: { type: Number, enum: [1, 2], required: true }, pointLength: { type: Number, min: 60, max: 300, required: true }, logo: { type: Boolean, default: true }, notes: { type: String, default: '', maxlength: 1000 },
        },
        { _id: false }
      ),
    },
    limited: { type: Boolean, default: false },
    demo: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'paused'], default: 'active' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// A domain or web address can point at one college only.
InstituteSchema.index({ emailDomains: 1 }, { unique: true, partialFilterExpression: { 'emailDomains.0': { $exists: true } } });
InstituteSchema.index({ hosts: 1 }, { unique: true, partialFilterExpression: { 'hosts.0': { $exists: true } } });

const Institute =
  (mongoose.models.Institute as Model<IInstitute>) || mongoose.model<IInstitute>('Institute', InstituteSchema);

export default Institute;
