/**
 * What people are asked to agree to, in the words they see. Changing the words
 * means a new version, so an old yes is never read as a yes to something else.
 */
export const PURPOSES = {
  terms: {
    version: '2026-12',
    required: true,
    label: 'I agree to the terms and the privacy notice',
    detail: 'Needed to have an account.',
  },
  directory: {
    version: '2026-12',
    required: false,
    label: 'Show me in the alumni directory',
    detail: 'Alumni and staff of your college can find you. You choose who sees your email, phone and employer.',
  },
  college_email: {
    version: '2026-12',
    required: false,
    label: 'Send me news from my college by email',
    detail: 'At most four a month. Every email has a link to stop them.',
  },
} as const satisfies Record<string, { version: string; required: boolean; label: string; detail: string }>;
export type Purpose = keyof typeof PURPOSES;
export const PURPOSE_IDS = Object.keys(PURPOSES) as Purpose[];
/** The ones a person can change their mind about. */
export type Choice = Exclude<Purpose, 'terms'>;
export const CHOICE_IDS = PURPOSE_IDS.filter((id): id is Choice => !PURPOSES[id].required);
