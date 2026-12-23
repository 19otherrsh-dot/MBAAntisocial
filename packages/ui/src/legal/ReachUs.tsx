import { connection } from 'next/server';
import { env } from '@campus/core/env';

/** The platform's own contact, when there is one. Read when the page is asked for, so setting it needs no new build. */
export async function ReachUs() {
  await connection();
  if (!env.SUPPORT_EMAIL) return null;
  const email = <a href={`mailto:${env.SUPPORT_EMAIL}`}>{env.SUPPORT_EMAIL}</a>;
  return <p>If they cannot help, or if it is about how this service handles your data or keeps it safe, write to {email}.</p>;
}
