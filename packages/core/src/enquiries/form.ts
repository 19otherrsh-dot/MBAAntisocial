import { z } from 'zod';
import type { Tone } from '../constants';

/** What the page for colleges asks, and the words for it. Used by the form and the server alike. */
export const ENQUIRY_ROLES = {
  placement: 'Placement or career office', alumni: 'Alumni office', leadership: 'Principal, dean or director', faculty: 'Faculty', it: 'IT', student: 'Student or student body', other: 'Something else',
} as const;
export const COLLEGE_SIZES = { small: 'Under 500', medium: '500 to 2,000', large: '2,000 to 10,000', huge: 'Over 10,000' } as const;
export const ENQUIRY_WANTS = { student: 'The student app', alumni: 'The alumni app', both: 'Both', unsure: 'Not sure yet' } as const;

export type EnquiryState = 'new' | 'talking' | 'pilot' | 'won' | 'lost';
export const ENQUIRY_STATES: Record<EnquiryState, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'violet' }, talking: { label: 'Talking', tone: 'blue' }, pilot: { label: 'Pilot', tone: 'amber' }, won: { label: 'Signed up', tone: 'teal' }, lost: { label: 'Not now', tone: 'slate' },
};
/** Nothing more to do about these. */
export const SETTLED: readonly EnquiryState[] = ['won', 'lost'];

const keys = <T extends object>(from: T) => Object.keys(from) as [keyof T & string, ...Array<keyof T & string>];
export const enquirySchema = z.object({
  name: z.string().trim().min(2, 'Tell us your name.').max(80),
  // Tidied first: a pasted address often brings a space along.
  email: z.string().trim().toLowerCase().max(160).pipe(z.email('Enter an email we can answer.')),
  phone: z.string().trim().max(24).regex(/^[+\d][\d\s()-]{6,}$|^$/, 'That does not look like a phone number.').default(''),
  college: z.string().trim().min(2, 'Which college is it?').max(120),
  role: z.enum(keys(ENQUIRY_ROLES), 'Choose one.'),
  size: z.enum(keys(COLLEGE_SIZES), 'Choose one.'),
  wants: z.enum(keys(ENQUIRY_WANTS), 'Choose one.').default('unsure'),
  message: z.string().trim().max(1000).default(''),
  /** Not shown to people. Only a program fills it in. */
  website: z.string().max(300).default(''),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;
