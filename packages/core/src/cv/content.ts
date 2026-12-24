import { z } from 'zod';
import { ROLE_TRACKS } from '../constants';

/**
 * What a CV is made of. Pure, and shared by the editor, the checks and the PDF.
 *
 * Someone writes everything they have done once. A version is the same facts
 * with some left out, so correcting a date corrects it everywhere.
 */
export const CV_SECTIONS = ['education', 'experience', 'projects', 'responsibility', 'achievements', 'certifications', 'skills', 'interests'] as const;
export type CvSection = (typeof CV_SECTIONS)[number];

type FieldId = 'title' | 'org' | 'when' | 'result';
export interface SectionMeta {
  /** As printed, unless the college calls it something else. */
  label: string;
  /** What one of them is called on a button. */
  one: string;
  /** Asked for, and what each is called here. A field not listed is not asked for. */
  fields: Partial<Record<FieldId, { label: string; example: string }>>;
  bullets: boolean;
  /** `table`: columns side by side. `entries`: a heading with points under it. `lines`: one line each. */
  layout: 'table' | 'entries' | 'lines';
}

export const SECTION_META: Record<CvSection, SectionMeta> = {
  education: {
    label: 'Education', one: 'qualification', bullets: false, layout: 'table',
    fields: {
      title: { label: 'Degree or exam', example: 'B.Tech, Mechanical' }, org: { label: 'Institute or board', example: 'NIT Trichy' },
      result: { label: 'Result', example: '8.4 / 10' }, when: { label: 'Year', example: '2022' },
    },
  },
  experience: {
    label: 'Work experience', one: 'job or internship', bullets: true, layout: 'entries',
    fields: { title: { label: 'Role', example: 'Business Analyst' }, org: { label: 'Company', example: 'Tata Steel, Jamshedpur' }, when: { label: 'Dates', example: 'Jul 2022 to May 2025' } },
  },
  projects: {
    label: 'Projects', one: 'project', bullets: true, layout: 'entries',
    fields: { title: { label: 'Project', example: 'Pricing for a D2C snack brand' }, org: { label: 'For whom', example: 'Live project, Marketing Club' }, when: { label: 'Dates', example: 'Sep 2025' } },
  },
  responsibility: {
    label: 'Positions of responsibility', one: 'position', bullets: true, layout: 'entries',
    fields: { title: { label: 'Position', example: 'Coordinator' }, org: { label: 'Club or committee', example: 'Consulting Club' }, when: { label: 'Dates', example: '2025 to 2026' } },
  },
  achievements: {
    label: 'Achievements', one: 'achievement', bullets: false, layout: 'lines',
    fields: { title: { label: 'Achievement', example: 'National finalist, one of 6 teams from 1,200' }, when: { label: 'Year', example: '2025' } },
  },
  certifications: {
    label: 'Certifications', one: 'certification', bullets: false, layout: 'lines',
    fields: { title: { label: 'Certification', example: 'CFA Level I' }, org: { label: 'Given by', example: 'CFA Institute' }, when: { label: 'Year', example: '2024' } },
  },
  skills: {
    label: 'Skills', one: 'line of skills', bullets: false, layout: 'lines',
    fields: { title: { label: 'Kind', example: 'Analysis' }, org: { label: 'Skills', example: 'Excel, SQL, Power BI' } },
  },
  interests: {
    label: 'Interests', one: 'interest', bullets: false, layout: 'lines',
    fields: { title: { label: 'Interest', example: 'Long-distance running: two half marathons' } },
  },
};
export const FIELD_IDS: readonly FieldId[] = ['title', 'org', 'result', 'when'];

export const CV_LIMITS = { entries: 40, bullets: 8, bullet: 300, versions: 10 } as const;

const line = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).transform((text) => text.replace(/\s+/g, ' '));
/** Made by the editor, and only ever compared with others in the same CV. */
const localId = z.string().regex(/^[a-z0-9]{6,24}$/i);

export const bulletSchema = z.object({ id: localId, text: line(CV_LIMITS.bullet) });
export const entrySchema = z.object({
  id: localId,
  section: z.enum(CV_SECTIONS),
  title: line(160).pipe(z.string().min(1, 'This cannot be empty.')),
  org: line(200).default(''),
  when: line(40).default(''),
  result: line(40).default(''),
  bullets: z.array(bulletSchema).max(CV_LIMITS.bullets, `${CV_LIMITS.bullets} points are plenty.`).default([]),
});
export const contactSchema = z.object({
  name: line(80).pipe(z.string().min(2, 'Write your name.')),
  programme: line(80).default(''),
  phone: line(30).default(''),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().email('Enter a valid email address.').max(120)]).default(''),
  place: line(80).default(''),
  link: z.union([z.literal(''), z.string().trim().max(200).url('Enter a full link including https://').refine((value) => value.startsWith('https://'), 'Links must use https.')]).default(''),
});
export const contentSchema = z.object({
  contact: contactSchema,
  entries: z.array(entrySchema).max(CV_LIMITS.entries, `Keep it to ${CV_LIMITS.entries} entries.`),
}).superRefine(({ entries }, context) => {
  const ids = entries.flatMap((entry) => [entry.id, ...entry.bullets.map((bullet) => bullet.id)]);
  if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', message: 'Two parts of this CV have the same id. Reload the page and try again.' });
});
export type CvContact = z.infer<typeof contactSchema>;
export type CvEntry = z.infer<typeof entrySchema>;
export type CvContent = z.infer<typeof contentSchema>;

export const versionSchema = z.object({
  name: line(40).pipe(z.string().min(2, 'Give it a name, such as Consulting.')),
  track: z.enum(ROLE_TRACKS).nullable().default(null),
  /** One line under the name, for this kind of job. */
  headline: line(160).default(''),
  /** Ids of entries and points this version does without. */
  leftOut: z.array(localId).max(CV_LIMITS.entries * (CV_LIMITS.bullets + 1)).default([]),
});
export type CvVersionInput = z.infer<typeof versionSchema>;

/** The facts as this version tells them. */
export function tailor(content: CvContent, version: Pick<CvVersionInput, 'leftOut'>): CvContent {
  const out = new Set(version.leftOut);
  return {
    contact: content.contact,
    entries: content.entries.filter((entry) => !out.has(entry.id)).map((entry) => ({ ...entry, bullets: entry.bullets.filter((bullet) => !out.has(bullet.id) && bullet.text) })),
  };
}

/** What someone reads, without who it is about: no name, phone, email or address. */
export function wordsOf({ entries }: CvContent): string {
  return CV_SECTIONS.flatMap((section) => {
    const own = entries.filter((entry) => entry.section === section);
    if (own.length === 0) return [];
    return [
      SECTION_META[section].label.toUpperCase(),
      ...own.flatMap((entry) => [[entry.title, entry.org, entry.result, entry.when].filter(Boolean).join(' | '), ...entry.bullets.map((bullet) => `- ${bullet.text}`)]),
      '',
    ];
  }).join('\n').trim();
}
