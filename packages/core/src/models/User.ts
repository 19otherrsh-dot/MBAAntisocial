import mongoose, { Schema, type Model, type Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import { homeMembershipOf } from '../membership/access';
import {
  USER_ROLES,
  SESSION_TYPES,
  type SessionType,
  type UserRole,
} from '../constants';
import { PORTAL_IDS, type PortalId } from '../portals';
import { LONGEST_COURSE } from '../portals/studies';

/** Running average, stored denormalised so profiles never aggregate at read time. */
export interface RatingSummary {
  sum: number;
  count: number;
}

export interface MentorProfile {
  /** Whether the user currently accepts bookings at all. */
  acceptingBookings: boolean;
  /** Session types this mentor offers. */
  offers: SessionType[];
  /** Upper bound on live bookings — the §11 burnout guard, set by the mentor. */
  weeklyCapacity: number;
  /** Free-text on what they are actually useful for. */
  headline: string;
  companies: string[];
}

export interface PendingToken {
  tokenHash: string;
  expiresAt: Date;
}

/** A person's place at one college. */
export interface Membership {
  _id: Types.ObjectId;
  campus: string;
  role: UserRole;
  batch: string;
  /** What they study here. See `portals`. */
  portal: PortalId;
  course: string;
  department: string;
  /** How long the course takes. */
  years: number;
  year: number;
  /** Far enough along to help the people below. Follows from the four above; kept so that it can be searched for. */
  senior: boolean;
  joinedAt: Date;
  alumniConfirmedAt?: Date;
  alumniConfirmedBy?: Types.ObjectId;
  /** Suspended at this college only; other memberships carry on. */
  suspendedAt?: Date;
  suspendedBy?: Types.ObjectId;
  suspensionReason: string;
}

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  password?: string;
  image?: string;

  /**
   * The home college. The role, batch, year, alumni confirmation and suspension
   * on the account are a copy of that membership, written by `membership/service`.
   */
  campus: string;
  batch: string;
  /** What they study here. See `portals`. */
  portal: PortalId;
  course: string;
  department: string;
  /** How long the course takes. */
  years: number;
  year: number;
  /** Far enough along to help the people below. Follows from the four above; kept so that it can be searched for. */
  senior: boolean;
  role: UserRole;
  /** Runs the platform itself, across colleges. Granted only from the server; see `platform/operators`. */
  platformRole?: 'operator';
  /** What access is decided from. See `membership/access`. */
  memberships: Membership[];

  bio: string;
  specializations: string[];
  mentorProfile: MentorProfile;

  /** Personal-productivity ledger. */
  points: number;
  /** Contribution ledger — kept separate on purpose (§6.3). */
  karma: number;
  streak: number;
  longestStreak: number;
  lastCheckInAt?: Date;
  badges: string[];

  /** Ratings received while hosting. */
  mentorRating: RatingSummary;
  /** Ratings received while attending. */
  menteeRating: RatingSummary;
  sessionsHosted: number;
  sessionsAttended: number;
  lateCancellations: number;
  noShows: number;

  /** §6.3 — ranking is opt-in, never imposed. */
  leaderboardOptIn: boolean;
  /** The hour they asked to be reminded of a lesson at, by the clock in India. */
  practiceAt?: number | null;
  /** The rung of the league they have climbed to. See `league/tiers`. */
  leagueTier: number;
  notificationPrefs: {
    sessionReminders: boolean;
    deadlineReminders: boolean;
    feedComments: boolean;
    digest: boolean;
    /** Whether the important notifications are also emailed. */
    email: boolean;
  };

  /** §6.5 — recorded before a user can contribute or download resources. */
  honorCodeAcceptedAt?: Date;
  /** Set while they are happy for what they give the AI to go to the company that runs it. */
  aiAllowedAt?: Date;
  onboardedAt?: Date;
  /**
   * When staff confirmed this person really graduated from here. Ticking
   * "alumni" at sign-up is a claim; posting referrals needs this.
   */
  alumniConfirmedAt?: Date;
  alumniConfirmedBy?: Types.ObjectId;
  /** Turned off "help improve the app": no analytics events at all. */
  analyticsOptOut: boolean;
  suspendedAt?: Date;
  suspendedBy?: Types.ObjectId;
  suspensionReason: string;
  /** Set once the address has been confirmed by following an emailed link. */
  emailVerifiedAt?: Date;
  /** Pending confirmation. Only the hash is stored; the raw token is emailed. */
  emailVerification?: PendingToken;
  passwordReset?: PendingToken;
  /** Sessions issued before this instant are refused — see `route()`. */
  passwordChangedAt?: Date;
  /** "Sign out everywhere": sessions issued before this instant are refused. */
  sessionsRevokedAt?: Date;
  /**
   * Two-step verification (TOTP). Secrets are encrypted at rest and recovery
   * codes stored only as hashes; none of it is selected by default.
   */
  twoFactor?: {
    enabledAt?: Date;
    secret?: string;
    pendingSecret?: string;
    recoveryCodes?: string[];
    /** The last 30-second step a code was accepted for, so a code works once. */
    lastUsedStep?: number;
  };
  /**
   * How many anonymous offer reports this person has filed. The reports
   * themselves carry no author, so this counter is the only thing that stops
   * one account inventing a salary benchmark on its own.
   */
  offerReports: number;
  /** Identity providers linked to this account, for single sign-on. */
  linkedAccounts: Array<{ provider: string; providerAccountId: string; linkedAt: Date }>;
  /** XP a day this person is aiming for. */
  dailyGoal: number;
  /** Streak shields banked; each covers one missed day beyond the grace day. */
  streakShields: number;
  /**
   * The highest level and achievement tiers already celebrated on screen.
   * `since` is unset until the first game-state load, which records the
   * account's existing standing as seen, so nobody is greeted by celebrations
   * for things they did before the game layer existed.
   */
  celebrated: { level: number; achievements: Map<string, number>; since?: Date; leagueWeek?: string };

  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  comparePassword(candidate: string): Promise<boolean>;
}

type UserModel = Model<IUser, object, IUserMethods>;

const ratingSummary = {
  sum: { type: Number, default: 0, min: 0 },
  count: { type: Number, default: 0, min: 0 },
};

const pendingTokenSchema = new Schema<PendingToken>(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false }
);

const membershipSchema = new Schema<Membership>({
  campus: { type: String, required: true, trim: true, maxlength: 120 },
  role: { type: String, enum: USER_ROLES, default: 'student' },
  batch: { type: String, required: true, trim: true, maxlength: 20 },
  portal: { type: String, enum: PORTAL_IDS, default: 'general' },
  course: { type: String, trim: true, default: '', maxlength: 60 },
  department: { type: String, trim: true, default: '', maxlength: 80 },
  years: { type: Number, min: 1, max: LONGEST_COURSE, default: 2 },
  year: { type: Number, min: 1, max: LONGEST_COURSE, required: true },
  senior: { type: Boolean, default: false },
  joinedAt: { type: Date, default: Date.now },
  alumniConfirmedAt: { type: Date },
  alumniConfirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  suspendedAt: { type: Date },
  suspendedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  suspensionReason: { type: String, default: '', maxlength: 500 },
});

const UserSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    // `select: false` so a stray `.find()` can never leak hashes into a response.
    password: { type: String, select: false },
    image: { type: String, default: '' },

    campus: { type: String, required: true, trim: true },
    batch: { type: String, required: true, trim: true },
    portal: { type: String, enum: PORTAL_IDS, default: 'general' },
    course: { type: String, trim: true, default: '', maxlength: 60 },
    department: { type: String, trim: true, default: '', maxlength: 80 },
    years: { type: Number, min: 1, max: LONGEST_COURSE, default: 2 },
    year: { type: Number, min: 1, max: LONGEST_COURSE, required: true },
    senior: { type: Boolean, default: false },
    role: { type: String, enum: USER_ROLES, default: 'student' },
    platformRole: { type: String, enum: ['operator'] },
    memberships: [membershipSchema],

    bio: { type: String, default: '', maxlength: 500 },
    specializations: [{ type: String, trim: true, maxlength: 40 }],

    mentorProfile: {
      acceptingBookings: { type: Boolean, default: false },
      offers: [{ type: String, enum: SESSION_TYPES }],
      weeklyCapacity: { type: Number, default: 3, min: 0, max: 20 },
      headline: { type: String, default: '', maxlength: 160 },
      companies: [{ type: String, trim: true, maxlength: 60 }],
    },

    points: { type: Number, default: 0, min: 0 },
    karma: { type: Number, default: 0, min: 0 },
    streak: { type: Number, default: 0, min: 0 },
    longestStreak: { type: Number, default: 0, min: 0 },
    lastCheckInAt: { type: Date },
    badges: [{ type: String }],

    mentorRating: ratingSummary,
    menteeRating: ratingSummary,
    sessionsHosted: { type: Number, default: 0, min: 0 },
    sessionsAttended: { type: Number, default: 0, min: 0 },
    lateCancellations: { type: Number, default: 0, min: 0 },
    noShows: { type: Number, default: 0, min: 0 },

    leaderboardOptIn: { type: Boolean, default: false },
    leagueTier: { type: Number, default: 0, min: 0, max: 20 },
    practiceAt: { type: Number, min: 0, max: 23 },
    notificationPrefs: {
      sessionReminders: { type: Boolean, default: true },
      deadlineReminders: { type: Boolean, default: true },
      feedComments: { type: Boolean, default: true },
      digest: { type: Boolean, default: false },
      email: { type: Boolean, default: true },
    },

    honorCodeAcceptedAt: { type: Date },
    aiAllowedAt: { type: Date },
    onboardedAt: { type: Date },
    alumniConfirmedAt: { type: Date },
    alumniConfirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    analyticsOptOut: { type: Boolean, default: false },
    suspendedAt: { type: Date },
    suspendedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    suspensionReason: { type: String, default: '', maxlength: 500 },
    emailVerifiedAt: { type: Date },
    // `select: false` for the same reason as the password hash.
    emailVerification: { type: pendingTokenSchema, select: false },
    passwordReset: { type: pendingTokenSchema, select: false },
    passwordChangedAt: { type: Date },
    sessionsRevokedAt: { type: Date },
    twoFactor: {
      enabledAt: { type: Date },
      secret: { type: String, select: false },
      pendingSecret: { type: String, select: false },
      recoveryCodes: { type: [String], select: false, default: undefined },
      lastUsedStep: { type: Number, select: false },
    },
    offerReports: { type: Number, default: 0, min: 0 },
    linkedAccounts: [
      {
        _id: false,
        provider: { type: String, required: true, maxlength: 40 },
        providerAccountId: { type: String, required: true, maxlength: 200 },
        linkedAt: { type: Date, default: Date.now },
      },
    ],
    dailyGoal: { type: Number, default: 40, min: 10, max: 500 },
    streakShields: { type: Number, default: 0, min: 0, max: 5 },
    celebrated: {
      level: { type: Number, default: 1 },
      achievements: { type: Map, of: Number, default: () => new Map() },
      leagueWeek: { type: String, maxlength: 10 },
      since: { type: Date },
    },
  },
  { timestamps: true }
);

// A new account starts as a member of its home college.
UserSchema.pre('validate', function startAtHomeCollege() {
  if (!this.isNew || this.memberships.length > 0 || !this.campus) return;
  this.memberships.push(homeMembershipOf(this) as Membership);
});

UserSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, 12);
});

UserSchema.methods.comparePassword = async function comparePassword(candidate: string) {
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

/** Mean rating, or null when nobody has rated yet. */
export function averageRating(summary?: RatingSummary): number | null {
  if (!summary || summary.count === 0) return null;
  return Math.round((summary.sum / summary.count) * 10) / 10;
}

// Member lists, and one college's people by role.
UserSchema.index({ 'memberships.campus': 1, 'memberships.role': 1 });
// The few who are suspended, whom every list leaves out.
UserSchema.index({ 'memberships.campus': 1, 'memberships.suspendedAt': 1 });
// Leaderboard reads: campus + opted-in, sorted by a ledger.
UserSchema.index({ 'memberships.campus': 1, leaderboardOptIn: 1, karma: -1, name: 1 });
UserSchema.index({ 'memberships.campus': 1, leaderboardOptIn: 1, points: -1, name: 1 });
// The same across colleges, holding only the people who asked to be there.
for (const track of ['karma', 'points']) UserSchema.index({ [track]: -1, name: 1 }, { partialFilterExpression: { leaderboardOptIn: true } });
// The few who asked to be reminded of a lesson, by hour.
UserSchema.index({ practiceAt: 1 }, { partialFilterExpression: { practiceAt: { $gte: 0 } } });
// A college's people, newest first.
UserSchema.index({ 'memberships.campus': 1, createdAt: -1 });
// One account per identity at each provider.
UserSchema.index(
  { 'linkedAccounts.provider': 1, 'linkedAccounts.providerAccountId': 1 },
  { unique: true, partialFilterExpression: { 'linkedAccounts.provider': { $exists: true } } }
);

// Mentor directory.
UserSchema.index({ 'memberships.campus': 1, 'mentorProfile.acceptingBookings': 1 });

const User =
  (mongoose.models.User as UserModel) ||
  mongoose.model<IUser, UserModel>('User', UserSchema);

export default User;
