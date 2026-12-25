'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, errorMessage } from '../client/api';
import styles from './auth.module.css';
import { rich, useSay } from '../Words';

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className={styles.formBody}><div className="skeleton" style={{ height: 160 }} /></div>}>
      <Verify />
    </Suspense>
  );
}

function Verify() {
  const say = useSay();
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .post('/api/auth/verify', { token })
      .then(() => {
        if (!cancelled) router.replace('/login?verified=1');
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(errorMessage(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  const failure = !token ? 'That link is incomplete. Open it from the email again.' : error;

  if (failure) {
    return (
      <div className={styles.formBody}>
        <h1 className={styles.title}>{say('We could not confirm that')}</h1>
        <p className={styles.subtitle}>{say(failure)}</p>
        <p className={styles.footerNote}>
          {rich(say('<login>Sign in</login> and we will offer to send a fresh link.'), { login: (words) => <Link href="/login">{words}</Link> })}
        </p>
      </div>
    );
  }

  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>{say('Confirming your email…')}</h1>
      <p className={styles.subtitle}>{say('One moment.')}</p>
    </div>
  );
}
