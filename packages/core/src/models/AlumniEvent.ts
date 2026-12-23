import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** As it comes from the database, or from an address. */
export type AnyId = Types.ObjectId | string;

export const EVENT_KINDS = ['reunion', 'meetup', 'talk', 'other'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const EVENT_STATUSES = ['draft', 'published', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
/** Who a ticket is for: the alum booking, or someone they bring. */
export const TICKET_FOR = ['alum', 'guest'] as const;
export type TicketFor = (typeof TICKET_FOR)[number];

export interface TicketType {
  _id: Types.ObjectId;
  name: string;
  who: TicketFor;
  /** In paise, tax included. Zero is free. */
  price: number;
  /** What a paid-up member pays instead. Absent when it is the same for everyone. */
  memberPrice?: number;
  gstRate: number;
  /** Most that can go. Zero for no limit but the event's own. */
  limit: number;
  taken: number;
}

export interface IAlumniEvent {
  _id: Types.ObjectId;
  campus: string;
  /** The chapter that runs it. Absent for the college's own. */
  chapter?: Types.ObjectId;
  title: string;
  kind: EventKind;
  about: string;
  startsAt: Date;
  endsAt: Date;
  venue: string;
  city: string;
  /** GST state code of the venue, when it is not the college's own. */
  state: string;
  /** For joining online. Only people with a ticket see it. */
  link: string;
  /** Who can see it and book: `college`, `batch:2015`, `chapter:…`. Any one is enough. */
  audiences: string[];
  ticketTypes: TicketType[];
  /** Most guests one person may bring. */
  maxGuests: number;
  /** People, counting guests, and how many places are taken or held. */
  capacity: number;
  taken: number;
  closesAt: Date;
  /** Cancel by then and the money comes back. Absent when it never does. */
  refundUntil?: Date;
  status: EventStatus;
  /** Goes up when the time or place changes, so calendars replace the entry. */
  revision: number;
  createdBy: Types.ObjectId;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const money = { type: Number, min: 0, max: 100_000_000, validate: Number.isInteger } as const;
const AlumniEventSchema = new Schema<IAlumniEvent>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    kind: { type: String, enum: EVENT_KINDS, default: 'meetup' },
    about: { type: String, default: '', trim: true, maxlength: 4000 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    venue: { type: String, default: '', trim: true, maxlength: 200 },
    city: { type: String, default: '', trim: true, maxlength: 80 },
    state: { type: String, default: '', maxlength: 2 },
    link: { type: String, default: '', maxlength: 500 },
    audiences: { type: [{ type: String, maxlength: 60 }], required: true },
    ticketTypes: [
      {
        name: { type: String, required: true, trim: true, maxlength: 60 },
        who: { type: String, enum: TICKET_FOR, required: true },
        price: { ...money, required: true },
        memberPrice: money,
        gstRate: { type: Number, default: 0, min: 0, max: 100 },
        limit: { type: Number, default: 0, min: 0 },
        taken: { type: Number, default: 0, min: 0 },
      },
    ],
    maxGuests: { type: Number, default: 0, min: 0, max: 10 },
    capacity: { type: Number, required: true, min: 1, max: 50_000 },
    taken: { type: Number, default: 0, min: 0 },
    closesAt: { type: Date, required: true },
    refundUntil: { type: Date },
    status: { type: String, enum: EVENT_STATUSES, default: 'draft' },
    revision: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    publishedAt: { type: Date },
  },
  { timestamps: true }
);
AlumniEventSchema.index({ campus: 1, status: 1, startsAt: 1 });
AlumniEventSchema.index({ campus: 1, chapter: 1, startsAt: -1 });
AlumniEventSchema.index({ status: 1, startsAt: 1 });

/**
 * `held` has places while someone pays, `waiting` is in the queue without any,
 * `confirmed` is coming. The rest are over, and hold nothing.
 */
export const BOOKING_STATUSES = ['held', 'waiting', 'confirmed', 'cancelled', 'expired'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** One person with a ticket. Its id is what the QR code carries, signed. */
export interface Attendee {
  _id: Types.ObjectId;
  name: string;
  guest: boolean;
  type: Types.ObjectId;
  typeName: string;
  price: number;
  gstRate: number;
  /** When they came in. Absent until they do. */
  inAt?: Date;
  /** When someone last said they were in, or took it back. The latest word wins. */
  doorAt?: Date;
}

export interface IEventBooking {
  _id: Types.ObjectId;
  campus: string;
  event: Types.ObjectId;
  user?: Types.ObjectId;
  name: string;
  people: Attendee[];
  amount: number;
  status: BookingStatus;
  /** Set while it is any use to anyone, so a person has one at a time for each event. */
  live?: boolean;
  /** When a held one lapses. */
  heldUntil?: Date;
  /** Offered from the waiting list, so it has been waited for. */
  offered: boolean;
  payment?: Types.ObjectId;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const EventBookingSchema = new Schema<IEventBooking>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    event: { type: Schema.Types.ObjectId, ref: 'AlumniEvent', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, maxlength: 80 },
    people: [
      {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        guest: { type: Boolean, default: false },
        type: { type: Schema.Types.ObjectId, required: true },
        typeName: { type: String, required: true, maxlength: 60 },
        price: { ...money, required: true },
        gstRate: { type: Number, default: 0 },
        inAt: { type: Date },
        doorAt: { type: Date },
      },
    ],
    amount: { ...money, required: true, max: undefined },
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    live: { type: Boolean },
    heldUntil: { type: Date },
    offered: { type: Boolean, default: false },
    payment: { type: Schema.Types.ObjectId, ref: 'Payment' },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);
EventBookingSchema.index({ event: 1, user: 1 }, { unique: true, partialFilterExpression: { live: true } });
EventBookingSchema.index({ event: 1, status: 1, createdAt: 1 });
EventBookingSchema.index({ user: 1, createdAt: -1 });
EventBookingSchema.index({ status: 1, heldUntil: 1 });
EventBookingSchema.index({ 'people._id': 1 });

export interface IEventPhoto {
  _id: Types.ObjectId;
  campus: string;
  event: Types.ObjectId;
  user: Types.ObjectId;
  upload: Types.ObjectId;
  width: number;
  height: number;
  /** Someone asked for it to come down. Nobody sees it until an organiser has decided. */
  hiddenAt?: Date;
  createdAt: Date;
}
const EventPhotoSchema = new Schema<IEventPhoto>(
  {
    campus: { type: String, required: true, maxlength: 120 },
    event: { type: Schema.Types.ObjectId, ref: 'AlumniEvent', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    upload: { type: Schema.Types.ObjectId, ref: 'Upload', required: true, unique: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    hiddenAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
EventPhotoSchema.index({ event: 1, createdAt: -1 });
EventPhotoSchema.index({ user: 1 });

export const AlumniEvent = (mongoose.models.AlumniEvent as Model<IAlumniEvent>) || mongoose.model<IAlumniEvent>('AlumniEvent', AlumniEventSchema);
export const EventBooking = (mongoose.models.EventBooking as Model<IEventBooking>) || mongoose.model<IEventBooking>('EventBooking', EventBookingSchema);
export const EventPhoto = (mongoose.models.EventPhoto as Model<IEventPhoto>) || mongoose.model<IEventPhoto>('EventPhoto', EventPhotoSchema);
