import type { Types } from 'mongoose';

/**
 * One area of the product that holds data about people. Each says how to hand
 * it over and how to remove it, so a new area joins exports and deletions by
 * being added to the list in `lifecycle`.
 */
export interface Person {
  id: Types.ObjectId;
  /** Empty unless they have shown it is theirs: anyone can sign up as someone else's address. */
  email: string;
}

export interface EraseOptions {
  /** Ask colleges to delete what they hold about the person as well. */
  askColleges?: boolean;
}

export interface PersonalData {
  collect(person: Person): Promise<Record<string, unknown>>;
  erase(person: Person, options: EraseOptions): Promise<void>;
}
