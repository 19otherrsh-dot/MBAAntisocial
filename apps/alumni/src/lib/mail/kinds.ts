/** The kinds of email a college can send, in the words staff see. Who each reaches is in `recipients.ts`. */
export const MAIL_KIND_COPY = {
  invite: { label: 'Invite people to join', hint: 'Goes to people on your list who have not joined. Each gets a personal link.' },
  news: { label: 'News for members', hint: 'Goes to people who have joined and agreed to news by email.' },
} as const;
