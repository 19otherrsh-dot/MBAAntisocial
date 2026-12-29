import { portalOf, type PortalId } from '../portals';
import { ARTS_UNITS, ECONOMICS } from './content/arts';
import { ENGINEERING_UNITS } from './content/engineering';
import { IMPRESSIONS, LEARNING, NUMBERS, SPEAKING } from './content/everyone';
import { LAW_UNITS } from './content/law';
import { MANAGEMENT_UNITS } from './content/management';
import { MEDICINE_UNITS } from './content/medicine';
import type { Item, Lesson, Unit } from './types';

/** A field's own units, with what everyone needs in between. The first is always the field's own. */
const woven = ([first, second, third]: readonly [Unit, Unit, Unit]): readonly Unit[] => [first, LEARNING, second, IMPRESSIONS, NUMBERS, third, SPEAKING];

const COURSES: Record<PortalId, readonly Unit[]> = {
  engineering: woven(ENGINEERING_UNITS),
  medicine: woven(MEDICINE_UNITS),
  law: woven(LAW_UNITS),
  management: woven(MANAGEMENT_UNITS),
  arts: woven(ARTS_UNITS),
  general: [IMPRESSIONS, LEARNING, NUMBERS, ECONOMICS, SPEAKING],
};
export const courseOf = (portal: PortalId | string | undefined): readonly Unit[] => COURSES[portalOf(portal).id];
export const EVERY_UNIT: readonly Unit[] = [...new Set(Object.values(COURSES).flat())];

export const REVIEW_LENGTH = 8;
export const reviewOf = (unit: Unit): string => `${unit.id}-review`;

export const itemsOf = ({ id, exercises }: Lesson): Item[] => exercises.map((exercise, index) => ({ ...exercise, ref: `${id}.${exercise.key ?? index}` }));
/** The lesson that an exercise is from. */
export const lessonOf = (ref: string): string => ref.slice(0, ref.lastIndexOf('.'));
/** What it is called inside that lesson. */
export const keyOf = (ref: string): string => ref.slice(ref.lastIndexOf('.') + 1);

const ITEMS = new Map(EVERY_UNIT.flatMap(({ lessons }) => lessons.flatMap(itemsOf)).map((item) => [item.ref, item]));
/** Null for one that a later version did away with. */
export const itemAt = (ref: string): Item | null => ITEMS.get(ref) ?? null;
