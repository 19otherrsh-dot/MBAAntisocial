import { EVERY_PORTAL, portalOf, type PortalId } from '../portals';

export const LONGEST_COURSE = 7;
/** What someone says they study. */
export interface Studies {
  portal: PortalId;
  course: string;
  department: string;
  /** How long the course takes, and which year of it they are in. */
  years: number;
  year: number;
}
export interface Placed extends Studies {
  /** Far enough along to help the people below. */
  senior: boolean;
  /** When they started and when they finish: "2025-29". */
  batch: string;
}

/** Colleges begin their year in the middle of ours. */
const STARTS_IN = 7;
const startedIn = (now: Date): number => (now.getMonth() + 1 >= STARTS_IN ? now.getFullYear() : now.getFullYear() - 1);

export const isSenior = ({ portal, year, years }: Pick<Studies, 'portal' | 'year' | 'years'>): boolean => year >= Math.min(portalOf(portal).seniorFrom, years) && years > 1;
export const batchFor = (year: number, years: number, now = new Date()): string => {
  const start = startedIn(now) - (year - 1);
  return `${start}-${String(start + years).slice(-2)}`;
};

/** Which year people of a batch are in by now, however long their course is. Null for a batch that says no year, such as staff. */
export const yearNow = (batch: string, now = new Date()): number | null => {
  const start = /^(\d{4})\D/.exec(batch)?.[1];
  return start ? Math.max(startedIn(now) - Number(start) + 1, 1) : null;
};

/** Everything that follows from what someone studies, worked out in one place. */
export function place(given: Studies, now = new Date()): Placed {
  const known = portalOf(given.portal).courses.find((course) => course.name === given.course);
  const years = known?.years ?? Math.min(Math.max(given.years, 1), LONGEST_COURSE);
  const year = Math.min(Math.max(given.year, 1), years);
  const studies = { ...given, years, year };
  return { ...studies, senior: isSenior(studies), batch: batchFor(year, years, now) };
}

/** Written out, so that each can be translated. */
const YEARS = ['First year', 'Second year', 'Third year', 'Fourth year', 'Fifth year', 'Sixth year', 'Seventh year'];
/** "Third year". */
export const yearName = (year: number): string => YEARS[year - 1] ?? `Year ${year}`;
/** "B.Tech, third year". For people from before courses were asked for, just the year. */
export const studiesLine = ({ course, year }: { course?: string; year: number }): string => (course ? `${course}, ${yearName(year).toLowerCase()}` : yearName(year));

/** The field a course belongs to, for people whose college only wrote down its name. */
export function portalForCourse(name: string): PortalId {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
  const wanted = plain(name);
  if (!wanted) return 'general';
  const exact = EVERY_PORTAL.find((portal) => portal.id !== 'general' && portal.courses.some((course) => plain(course.name) === wanted));
  return exact?.id ?? FAMILIES.find(({ looks }) => looks.test(name))?.portal ?? 'general';
}
/** How colleges tend to write them. The more particular come first. */
const FAMILIES: ReadonlyArray<{ looks: RegExp; portal: PortalId }> = [
  { looks: /\bll\.?\s?[bm]\b|\blaw\b/i, portal: 'law' },
  { looks: /\bmbbs\b|\bbds\b|nursing|pharm|physio|\bb\.?p\.?t\b|medic|\bm\.?d\b|\bbams\b|\bbhms\b|health/i, portal: 'medicine' },
  { looks: /\bmba\b|\bbba\b|pgd|pgp|management/i, portal: 'management' },
  { looks: /b\.?\s?tech|m\.?\s?tech|\bb\.?e\.?\b|\bm\.?e\.?\b|engineer|\b[bm]ca\b|architect|polytechnic/i, portal: 'engineering' },
  { looks: /\bb\.?\s?com|\bm\.?\s?com|\bb\.?\s?sc|\bm\.?\s?sc|\bb\.?a\.?\b|\bm\.?a\.?\b|arts|commerce|science/i, portal: 'arts' },
];
