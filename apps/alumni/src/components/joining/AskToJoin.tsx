'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Mail, UserRound } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import styles from '@campus/ui/auth/auth.module.css';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import RequestFields, { type RequestDetails } from '../RequestFields';
import { rich, useSay } from '@campus/ui/Words';

/** Behind the QR code. Someone on the college's list is emailed their own link; anyone else is put to their batch and the office. */
export default function AskToJoin({ slug, college }: { slug: string; college: string }) {
  const say = useSay();
  const [who, setWho] = useState({ name: '', email: '' });
  const [details, setDetails] = useState<RequestDetails>({ gradYear: '', programme: '', rollNumber: '', note: '' });
  const [sent, setSent] = useState<{ emailed: boolean } | null>(null);
  const ask = useAction(async () => setSent(await api.post<{ emailed: boolean }>('/api/join', { slug, ...who, ...details })));

  if (sent) {
    return (
      <div className={styles.formBody}>
        <h1 className={styles.title}>{sent.emailed ? say('Check your inbox') : say('Your request is in')}</h1>
        <p className={styles.subtitle}>
          {sent.emailed ? say('We sent a link to {email}. Open it to carry on.', who) : say('The alumni office at {college} will look at it and get back to you.', { college })}
        </p>
      </div>
    );
  }
  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>{say('Join {college} alumni', { college })}</h1>
      <p className={styles.subtitle}>{say('If {college} has your address on its list, you will be in within a minute. If not, someone from your batch or the alumni office will confirm you.', { college })}</p>
      <form className={styles.form} method="post" noValidate onSubmit={(event) => { event.preventDefault(); void ask.run(); }}>
        {ask.error && Object.keys(ask.fieldErrors).length === 0 && <Banner variant="danger">{say(ask.error)}</Banner>}
        <Input label={say('Your name')} name="name" autoComplete="name" icon={<UserRound size={15} />} maxLength={80} value={who.name} onChange={(event) => setWho({ ...who, name: event.target.value })} error={ask.fieldErrors.name} />
        <Input label={say('Email')} type="email" name="email" autoComplete="email" icon={<Mail size={15} />} hint={say('The one your college knows, if you still use it.')} value={who.email} onChange={(event) => setWho({ ...who, email: event.target.value })} error={ask.fieldErrors.email} />
        <RequestFields value={details} onChange={setDetails} errors={ask.fieldErrors} />
        <Button type="submit" size="lg" fullWidth loading={ask.pending}>{say('Continue')}</Button>
      </form>
      <p className={styles.subtitle} style={{ marginTop: 'var(--s-5)' }}>
        {rich(say('Already a member? <login>Sign in</login>. What you enter here goes to {college}; see the <privacy>privacy notice</privacy>.', { college }), {
          login: (words) => <Link href="/login">{words}</Link>,
          privacy: (words) => <Link href="/legal/privacy">{words}</Link>,
        })}
      </p>
    </div>
  );
}
