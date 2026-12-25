/** `always` to have an account at all, `joining` as a choice from the start, or where the thing it is for is switched on. */
type Asked = 'always' | 'joining' | 'mentoring' | 'ai';

/**
 * What people are asked to agree to, in the words they see. Changing the words
 * means a new version, so an old yes is never read as a yes to something else.
 */
export const PURPOSES = {
  terms: {
    version: '2026-12',
    asked: 'always',
    label: 'I agree to the terms and the privacy notice',
    detail: 'Needed to have an account.',
  },
  directory: {
    version: '2026-12',
    asked: 'joining',
    label: 'Show me in the alumni directory',
    detail: 'Alumni and staff of your college can find you. You choose who sees your email, phone and employer.',
  },
  college_email: {
    version: '2026-12',
    asked: 'joining',
    label: 'Send me news from my college by email',
    detail: 'At most four a month. Every email has a link to stop them.',
  },
  mentoring: {
    version: '2026-12',
    asked: 'mentoring',
    label: 'Let students find me and ask for help',
    detail: 'Students of your college see your name, batch, and what you write here. Never your email, phone, or anything else on your profile.',
  },
  ai: {
    version: '2026-12',
    asked: 'ai',
    label: 'Let the AI read what I give it and answer',
    detail: 'The answers come from Gemini, which is run by Google. What you type or upload on the AI screens is sent to Google to write them, so leave out anything you would not want to share. Your name and contact details are not added to it. You can change your mind in your profile.',
  },
} as const satisfies Record<string, { version: string; asked: Asked; label: string; detail: string }>;
export type Purpose = keyof typeof PURPOSES;
export const PURPOSE_IDS = Object.keys(PURPOSES) as Purpose[];
/** The ones offered on joining, and on the profile ever after. */
export type Choice = { [K in Purpose]: (typeof PURPOSES)[K]['asked'] extends 'joining' ? K : never }[Purpose];
export const CHOICE_IDS = PURPOSE_IDS.filter((id): id is Choice => PURPOSES[id].asked === 'joining');
