import type { Metadata } from 'next';
import Link from 'next/link';
import Button from '@campus/ui/Button';
import styles from '@campus/ui/auth/auth.module.css';
import AskToJoin from '@/components/joining/AskToJoin';
import { joinableCollege } from '@/lib/joining/requests';

export const metadata: Metadata = { title: 'Join' };

export default async function JoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const college = await joinableCollege(slug);
  if (college) return <AskToJoin slug={college.slug} college={college.name} />;
  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>Not open for sign-ups</h1>
      <p className={styles.subtitle}>This college is not taking requests here right now. If it sent you a personal link, that still works.</p>
      <div className={styles.form}><Link href="/login"><Button variant="secondary">Sign in</Button></Link></div>
    </div>
  );
}
