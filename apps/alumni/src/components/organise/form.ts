import type { RunView } from '@campus/core/events/manage';
import { toPaise } from '@campus/core/payments/paise';
import { toDateTimeLocalValue } from '@campus/core/utils';

/** What the event form holds: text, as typed. Pure, so what is sent can be tested without a browser. */
export interface TicketDraft {
  key: string;
  id?: string;
  name: string;
  who: 'alum' | 'guest';
  price: string;
  memberPrice: string;
  gstRate: string;
  limit: string;
  taken: number;
}
export interface EventDraft {
  title: string;
  kind: string;
  about: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  city: string;
  state: string;
  link: string;
  chapter: string;
  audience: 'college' | 'chapter' | 'batches';
  batches: string;
  capacity: string;
  maxGuests: string;
  closesAt: string;
  refundUntil: string;
  tickets: TicketDraft[];
}

export const newTicket = (who: TicketDraft['who'], key: string): TicketDraft => ({ key, name: who === 'alum' ? 'Alum' : 'Guest', who, price: '0', memberPrice: '', gstRate: '0', limit: '', taken: 0 });

export const emptyDraft = (chapter = ''): EventDraft => ({
  title: '', kind: 'meetup', about: '', startsAt: '', endsAt: '', venue: '', city: '', state: '', link: '', chapter, audience: chapter ? 'chapter' : 'college', batches: '',
  capacity: '50', maxGuests: '0', closesAt: '', refundUntil: '', tickets: [newTicket('alum', 'first')],
});

const inRupees = (paise: number | null) => (paise === null ? '' : String(paise / 100));
const local = (date: Date | string | null) => (date ? toDateTimeLocalValue(new Date(date)) : '');

export function draftOf(event: RunView): EventDraft {
  const batches = event.audiences.filter((audience) => audience.startsWith('batch:')).map((audience) => audience.slice(6));
  return {
    title: event.title, kind: event.kind, about: event.about, startsAt: local(event.startsAt), endsAt: local(event.endsAt), venue: event.venue, city: event.city, state: event.state, link: event.link,
    chapter: event.chapterId ?? '', audience: batches.length ? 'batches' : event.audiences.includes('college') ? 'college' : 'chapter', batches: batches.join(', '),
    capacity: String(event.capacity), maxGuests: String(event.maxGuests), closesAt: local(event.closesAt), refundUntil: local(event.refundUntil),
    tickets: event.ticketTypes.map((type) => ({ key: type.id, id: type.id, name: type.name, who: type.who, price: inRupees(type.price), memberPrice: inRupees(type.memberPrice), gstRate: String(type.gstRate), limit: type.limit ? String(type.limit) : '', taken: type.taken })),
  };
}

const instant = (value: string) => (value ? new Date(value).toISOString() : undefined);
export const costsMoney = (tickets: readonly TicketDraft[]) => tickets.some((ticket) => (toPaise(ticket.price) ?? 0) > 0);

export function toRequest(draft: EventDraft) {
  const { audience, batches, tickets, capacity, maxGuests, chapter, startsAt, endsAt, closesAt, refundUntil, ...rest } = draft;
  return {
    ...rest, chapter: chapter || null, capacity: Number(capacity), maxGuests: Number(maxGuests || 0), startsAt: instant(startsAt), endsAt: instant(endsAt),
    // Until it starts, unless they say otherwise.
    closesAt: instant(closesAt || startsAt), refundUntil: costsMoney(tickets) ? (instant(refundUntil) ?? null) : null,
    audiences: audience === 'college' ? ['college'] : audience === 'chapter' ? [`chapter:${chapter}`] : batches.split(/[\s,]+/).filter(Boolean).map((year) => `batch:${year}`),
    // An amount that makes no sense is sent as one that will be refused, not quietly as free.
    ticketTypes: tickets.map(({ id, name, who, price, memberPrice, gstRate, limit }) => ({ ...(id ? { id } : {}), name, who, price: toPaise(price) ?? -1, memberPrice: memberPrice.trim() ? (toPaise(memberPrice) ?? -1) : null, gstRate: Number(gstRate), limit: Number(limit || 0) })),
  };
}
