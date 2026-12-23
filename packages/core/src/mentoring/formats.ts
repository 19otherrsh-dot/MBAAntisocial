/** The ways an alum can mentor. A new one is a new entry. */
export const FORMATS = {
  chat: { label: '15-minute chat', detail: 'A one-off call. Students pick a time from your office hours.' },
  programme: { label: 'Mentoring programme', detail: 'The same student for one to six months, with goals and check-ins. You accept each one.' },
} as const;
export type Format = keyof typeof FORMATS;
export const FORMAT_IDS = Object.keys(FORMATS) as Format[];
export const PROGRAMME_MONTHS = [1, 2, 3, 6] as const;
