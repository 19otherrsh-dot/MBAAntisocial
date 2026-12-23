'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { signIn, signOut } from 'next-auth/react';
import { KeyRound, UserRound } from 'lucide-react';
import { getBatchOptions, ROLE_META, type UserRole } from '@campus/core/constants';
import Button from '../Button';
import { Banner } from '../Display';
import { Input, Select } from '../Field';
import { api, ApiClientError, errorMessage } from '../client/api';
import { useAction } from '../client/hooks';
import styles from './auth.module.css';

interface Preview {
  college: string;
  email: string;
  role: UserRole;
  hasAccount: boolean;
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={<div className={styles.formBody}><div className="skeleton" style={{ height: 320 }} /></div>}>
      <AcceptInvitation />
    </Suspense>
  );
}

function AcceptInvitation() {
  const token = useSearchParams().get('token') ?? '';
  const [invitation, setInvitation] = useState<Preview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .post<Preview>('/api/invitations/open', { token })
      .then((found) => { if (!cancelled) setInvitation(found); })
      .catch((caught: unknown) => { if (!cancelled) setProblem(errorMessage(caught)); });
    return () => { cancelled = true; };
  }, [token]);

  const failure = !token ? 'That link is incomplete. Open it from the invitation again.' : problem;
  if (failure) {
    return (
      <div className={styles.formBody}>
        <h1 className={styles.title}>This invitation cannot be used</h1>
        <p className={styles.subtitle}>{failure}</p>
      </div>
    );
  }
  if (!invitation) return <div className={styles.formBody}><div className="skeleton" style={{ height: 320 }} /></div>;

  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>Join {invitation.college}</h1>
      <p className={styles.subtitle}>
        You are invited as <strong>{ROLE_META[invitation.role].label.toLowerCase()}</strong>, with{' '}
        <strong>{invitation.email}</strong>.
      </p>
      {invitation.hasAccount ? (
        <JoinWithAccount token={token} invitation={invitation} />
      ) : (
        <CreateAccount token={token} invitation={invitation} />
      )}
    </div>
  );
}

/** A full load, so the page starts with the new session and college. */
const goTo = (path: string) => window.location.assign(path);

const STUDYING: readonly UserRole[] = ['student', 'mentor'];

/** Staff have no batch, so they are not asked for one. */
function useStanding(role: UserRole) {
  const [batch, setBatch] = useState(() => (STUDYING.includes(role) ? getBatchOptions()[1] : ''));
  const [year, setYear] = useState(role === 'mentor' ? '2' : '1');

  const fields = STUDYING.includes(role) ? (
    <div className={styles.row}>
      <Select label="Batch" value={batch} onChange={(event) => setBatch(event.target.value)} options={getBatchOptions().map((value) => ({ value, label: value }))} />
      <Select
        label="Year"
        value={year}
        onChange={(event) => setYear(event.target.value)}
        options={[{ value: '1', label: 'First year' }, { value: '2', label: 'Second year' }]}
      />
    </div>
  ) : role === 'alumni' ? (
    <Input label="Batch" placeholder="2019-21" value={batch} onChange={(event) => setBatch(event.target.value)} maxLength={20} required />
  ) : null;

  const value = {
    ...(batch.trim() ? { batch: batch.trim() } : {}),
    ...(STUDYING.includes(role) ? { year: Number(year) } : {}),
  };
  return { fields, value, complete: role !== 'alumni' || batch.trim().length >= 4 };
}

function JoinWithAccount({ token, invitation }: { token: string; invitation: Preview }) {
  const standing = useStanding(invitation.role);
  const [wrongAccount, setWrongAccount] = useState(false);
  const signInFirst = `/login?callbackUrl=${encodeURIComponent(`/invite?token=${token}`)}`;

  const join = useAction(async () => {
    try {
      const { membershipId } = await api.post<{ membershipId: string }>('/api/invitations/accept', { token, ...standing.value });
      await api.post('/api/me/college', { membershipId });
      goTo('/home');
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 401) {
        goTo(signInFirst);
        return;
      }
      setWrongAccount(caught instanceof ApiClientError && caught.status === 403);
      throw caught;
    }
  });

  return (
    <form
      className={styles.form}
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void join.run();
      }}
    >
      {join.error && (
        <Banner
          variant="danger"
          action={wrongAccount && (
            <Button type="button" size="sm" variant="secondary" onClick={() => signOut({ callbackUrl: signInFirst })}>
              Switch account
            </Button>
          )}
        >
          {join.error}
        </Banner>
      )}
      <p className={styles.subtitle}>
        You already have an account, so there is nothing new to set up. You can switch between your colleges at any time.
      </p>
      {standing.fields}
      <Button type="submit" size="lg" fullWidth loading={join.pending} disabled={!standing.complete}>
        Join {invitation.college}
      </Button>
    </form>
  );
}

function CreateAccount({ token, invitation }: { token: string; invitation: Preview }) {
  const standing = useStanding(invitation.role);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [awaitingEmail, setAwaitingEmail] = useState(false);

  const create = useAction(async () => {
    const { email, verificationRequired } = await api.post<{ email: string; verificationRequired: boolean }>(
      '/api/invitations/register',
      { token, name, password, ...standing.value }
    );
    if (verificationRequired) return setAwaitingEmail(true);
    const result = await signIn('credentials', { email, password, redirect: false });
    goTo(result?.error ? '/login' : '/home');
  });

  if (awaitingEmail) {
    return (
      <Banner variant="success" title="Check your inbox">
        We sent a confirmation link to {invitation.email}. Follow it and your account is ready.
      </Banner>
    );
  }

  return (
    <form
      className={styles.form}
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void create.run();
      }}
    >
      {create.error && Object.keys(create.fieldErrors).length === 0 && <Banner variant="danger">{create.error}</Banner>}
      <Input label="Full name" name="name" autoComplete="name" icon={<UserRound size={15} />} value={name} onChange={(event) => setName(event.target.value)} error={create.fieldErrors.name} required autoFocus />
      {standing.fields}
      {/* Tells password managers which account this is for. */}
      <input type="email" name="email" autoComplete="username" value={invitation.email} readOnly hidden />
      <Input label="Password" type="password" name="password" autoComplete="new-password" placeholder="At least 10 characters" icon={<KeyRound size={15} />} value={password} onChange={(event) => setPassword(event.target.value)} error={create.fieldErrors.password} required />
      <Button type="submit" size="lg" fullWidth loading={create.pending} disabled={!standing.complete}>
        Create account and join
      </Button>
    </form>
  );
}
