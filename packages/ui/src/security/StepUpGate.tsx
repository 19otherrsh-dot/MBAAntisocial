'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import Button from '../Button';
import ButtonLink from '../ButtonLink';
import { Input } from '../Field';
import { Banner } from '../Display';
import LoadProblem from '../LoadProblem';
import { useAction, useApiQuery } from '../client/hooks';
import { api } from '../client/api';
import type { TwoFactorState } from './SecuritySettings';
import styles from './security.module.css';

/**
 * Guards privileged pages (admin, moderation). The API enforces the same rule
 * on every request; this only turns a wall of 403s into one clear step:
 * set up two-step verification, or enter a code for this session.
 */
export default function StepUpGate({ children, setupHref = '/profile#security' }: { children: React.ReactNode; /** Where this app keeps its security settings. */ setupHref?: string }) {
  const { data, error, refetch } = useApiQuery<TwoFactorState>('/api/me/two-factor');
  const [code, setCode] = useState('');
  const verify = useAction(async () => {
    await api.post('/api/me/two-factor', { action: 'verify', code });
    setCode('');
    refetch();
  });

  // A whole page waits behind this, so it never waits in silence.
  if (!data) return error ? <LoadProblem error={error} /> : <div className="skeleton" style={{ height: 320 }} />;
  // Not a privileged role: the page shows its own "not for you" message.
  if (!data.required || data.verified) return <>{children}</>;

  if (!data.enabled) {
    return (
      <div className={styles.gate}>
        <span className={styles.gateIcon}>
          <ShieldCheck size={26} aria-hidden />
        </span>
        <h2 className={styles.gateTitle}>Turn on two-step verification</h2>
        <p className={styles.gateBody}>
          These tools change other people’s accounts, so they need a second step beyond your password.
          It takes a minute with an authenticator app.
        </p>
        <ButtonLink href={setupHref}>Set it up</ButtonLink>
      </div>
    );
  }

  return (
    <div className={styles.gate}>
      <span className={styles.gateIcon}>
        <ShieldCheck size={26} aria-hidden />
      </span>
      <h2 className={styles.gateTitle}>Confirm it’s you</h2>
      <p className={styles.gateBody}>
        Enter the code from your authenticator app. It unlocks these tools on this device for{' '}
        {data.stepUpHours} hours.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          verify.run();
        }}
      >
        {verify.error && <Banner variant="danger">{verify.error}</Banner>}
        <Input
          label="Code from your app, or a recovery code"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoFocus
        />
        <Button type="submit" loading={verify.pending} disabled={code.trim().length < 6} fullWidth>
          Continue
        </Button>
      </form>
    </div>
  );
}
