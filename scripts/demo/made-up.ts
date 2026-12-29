import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { zonedParts, zonedTime } from '@campus/core/time';

/** The one college all of this is about. */
export const DEMO = 'Demo University';
/** A domain nobody can own, so no email can ever reach a stranger. */
const DOMAIN = 'demo.example';
export const at = (name: string): string => `${name}@${DOMAIN}`;
export const MADE_UP = /@demo\.example$/;

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const ago = (days: number): Date => new Date(Date.now() - days * DAY);
/** Days from today, at an hour in India. */
export function on(days: number, hour: number, minute = 0): Date {
  const { year, month, day } = zonedParts(new Date());
  return zonedTime({ year, month, day: day + days, hour, minute });
}

/** How many days it is to a day of the week, 0 being Sunday: the first that is at least `atLeast` days away, or that far back when it is less than nothing. */
export function toWeekday(day: number, atLeast = 1): number {
  const direction = atLeast < 0 ? -1 : 1;
  for (let days = atLeast; ; days += direction) if (zonedParts(on(days, 12)).weekday === day) return days;
}

/** The same account every time it is made, so whoever is signed in when the demo is built again stays signed in. */
export const idOf = (name: string): Types.ObjectId => new Types.ObjectId(createHash('sha256').update(`demo:${name}`).digest('hex').slice(0, 24));

/** Chance that comes out the same every time: each part of the demo has its own, so changing one leaves the others as they were. */
export class Chance {
  private state: number;
  constructor(seed: number) { this.state = seed; }
  next = (): number => (this.state = (this.state * 48271) % 2147483647) / 2147483647;
  yes = (likely: number): boolean => this.next() < likely;
  between = (low: number, high: number): number => low + Math.floor(this.next() * (high - low + 1));
  pick = <T>(list: readonly T[]): T => list[Math.floor(this.next() * list.length)];
  /** Several different ones. */
  some = <T>(list: readonly T[], count: number): T[] => {
    const left = [...list];
    return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(this.next() * left.length), 1)[0]);
  };
}

const FIRST = [
  'Aarav', 'Aditi', 'Akash', 'Amrita', 'Anjali', 'Arnav', 'Avni', 'Bharat', 'Chetan', 'Deepa', 'Dev', 'Esha', 'Farida', 'Gaurav', 'Gita', 'Hari', 'Hina', 'Isha', 'Jai', 'Jaya', 'Kiran', 'Kunal', 'Lata',
  'Leena', 'Madhav', 'Mansi', 'Mihir', 'Naina', 'Naveen', 'Neel', 'Nisha', 'Omkar', 'Pallavi', 'Parth', 'Pooja', 'Rahul', 'Riya', 'Rohan', 'Ruchi', 'Sahil', 'Salma', 'Sarah', 'Shreya', 'Simran', 'Suresh',
  'Tanya', 'Tara', 'Uday', 'Vani', 'Varsha', 'Vikas', 'Vinay', 'Yash', 'Zara',
];
const LAST = [
  'Acharya', 'Agarwal', 'Ahmed', 'Bajaj', 'Banerjee', 'Bhatt', 'Chandra', 'Chopra', 'Das', 'Deshpande', 'Dsouza', 'Ghosh', 'Gupta', 'Hegde', 'Iyer', 'Jain', 'Joshi', 'Kapoor', 'Khan', 'Kulkarni', 'Kumar',
  'Lal', 'Mathew', 'Mehta', 'Menon', 'Mishra', 'Nair', 'Naidu', 'Patel', 'Pillai', 'Prasad', 'Rao', 'Reddy', 'Roy', 'Saxena', 'Sen', 'Shah', 'Sharma', 'Shetty', 'Singh', 'Thakur', 'Varghese', 'Verma', 'Yadav',
];
/** Names in an order that looks like chance and never repeats: there are more pairs than anyone will ask for. */
export function* names(chance: Chance): Generator<string, never> {
  const used = new Set<string>();
  for (;;) {
    const name = `${chance.pick(FIRST)} ${chance.pick(LAST)}`;
    if (used.has(name)) continue;
    used.add(name);
    yield name;
  }
}

/** Invented employers. A real company never said any of this, so none is named. */
export const EMPLOYERS = {
  software: ['Kaveri Software', 'Peepal Cloud', 'Tarang Networks', 'Bluepeak Labs'],
  core: ['Aravali Motors', 'Vindhya Steel', 'Lotus Power', 'Narmada Constructions'],
  business: ['Bluepeak Consulting', 'Sahyadri Bank', 'Monsoon Foods', 'Saffron Retail', 'Harbour Capital'],
  health: ['Banyan Hospitals', 'Lotus Diagnostics', 'City Care Clinics', 'Neem Pharma'],
  law: ['Coral & Pine, Advocates', 'Rao Mehta Chambers', 'Harbour Legal', 'Citizens’ Law Centre'],
} as const;
export const CITIES = ['Mumbai', 'Pune', 'Bengaluru', 'Delhi', 'Chennai', 'Kolkata', 'Hyderabad', 'Ahmedabad', 'Kochi', 'Jaipur'];
