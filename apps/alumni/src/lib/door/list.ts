import type { DoorList } from '@campus/core/events/checkin';

/**
 * The guest list as this phone knows it: what the college sent, with what was
 * noted here on top. Pure, so it can be tested without a phone.
 */
type Text<T> = T extends Date ? string : T extends (infer Item)[] ? Text<Item>[] : T extends object ? { [Key in keyof T]: Text<T[Key]> } : T;
/** As it arrives, with dates as text. */
export type List = Text<DoorList>;
export type Guest = List['people'][number];

/** Something noted at this door that the college may not have heard yet. One per person: the latest is all that matters. */
export interface Note {
  person: string;
  in: boolean;
  at: string;
}

/** The shape `makeCode` gives them. */
const CODE = /^[0-9a-f]{24}\.[\w-]{22}$/;

/** What the camera read, as it appears on the list. Null for something that was never one of our tickets. */
export async function hashOf(code: string): Promise<string | null> {
  if (!CODE.test(code)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

/** The list with this phone's own notes applied. Where another door has said something later, that stands. */
export function withNotes(people: readonly Guest[], notes: readonly Note[]): Guest[] {
  const mine = new Map(notes.map((note) => [note.person, note]));
  return people.map((guest) => {
    const note = mine.get(guest.id);
    if (!note || (guest.doorAt && guest.doorAt > note.at)) return guest;
    return { ...guest, inAt: note.in ? note.at : null, doorAt: note.at };
  });
}

/** Later than anything already said about them, even if this phone's clock runs slow. */
export function noteFor(guest: Guest, isIn: boolean, now = new Date()): Note {
  const last = guest.doorAt ? new Date(guest.doorAt).getTime() + 1 : 0;
  return { person: guest.id, in: isIn, at: new Date(Math.max(now.getTime(), last)).toISOString() };
}

export const matching = (people: readonly Guest[], typed: string): Guest[] => {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return people.filter((guest) => words.every((word) => `${guest.name} ${guest.with}`.toLowerCase().includes(word)));
};
