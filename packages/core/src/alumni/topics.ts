/** Ways an alum can offer to help. A new one is a new entry. */
export const HELP_TOPICS = {
  career_chat: 'A career chat',
  resume_review: 'Reading a CV',
  mock_interview: 'A mock interview',
  referral: 'A referral at my company',
  hiring: 'Hiring from here',
  speaking: 'Speaking on campus',
  startup: 'Advice on starting up',
} as const;
export type HelpTopic = keyof typeof HELP_TOPICS;
export const HELP_TOPIC_IDS = Object.keys(HELP_TOPICS) as HelpTopic[];
