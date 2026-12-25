import type { Metadata } from 'next';
import { wordsHere } from '@campus/core/i18n/server';
import ButtonLink from '@campus/ui/ButtonLink';
import styles from '@campus/ui/auth/auth.module.css';
import AskToJoin from '@/components/joining/AskToJoin';
import { joinableCollege } from '@/lib/joining/requests';

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await wordsHere()).say('Join') });

export default async function JoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const college = await joinableCollege(slug);
  if (college) return <AskToJoin slug={college.slug} college={college.name} />;
  const { say } = await wordsHere();
  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>{say('Not open for sign-ups')}</h1>
      <p className={styles.subtitle}>{say('This college is not taking requests here right now. If it sent you a personal link, that still works.')}</p>
      <div className={styles.form}><ButtonLink href="/login" variant="secondary">{say('Sign in')}</ButtonLink></div>
    </div>
  );
}
