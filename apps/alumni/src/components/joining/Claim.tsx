'use client';

import { useEffect, useState } from 'react';
import { signIn } from 'next-auth/react';
import { KeyRound, Mail, UserRound } from 'lucide-react';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import { useConfirm } from '@campus/ui/useConfirm';
import styles from '@campus/ui/auth/auth.module.css';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { leave } from '@/lib/client/leave';
import Consents, { NOTHING_AGREED } from './Consents';

interface Preview {
  college: string;
  name: string;
  email: string;
  programme: string;
  gradYear: number;
  employer: string;
  jobTitle: string;
  city: string;
  emailIsFixed: boolean;
  hasAccount: boolean;
}

/** A full load, so the page starts with the new session and college. */
const goTo = (path: string) => window.location.assign(path);

export default function Claim({ token, signedInAs }: { token: string; signedInAs: string | null }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const { confirm, dialog } = useConfirm();

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .post<Preview>('/api/claim', { token })
      .then((found) => { if (!cancelled) setPreview(found); })
      .catch((caught: unknown) => { if (!cancelled) setProblem(errorMessage(caught)); });
    return () => { cancelled = true; };
  }, [token]);

  const deny = useAction(async () => {
    if (!(await confirm({ title: 'Not you?', body: `We will tell ${preview!.college} it has the wrong address, and it will stop writing to it.`, confirmLabel: 'Not me' }))) return;
    await api.post('/api/claim/deny', { token });
    setDenied(true);
  });

  const failure = token ? problem : 'That link is not complete. Open it from the email again.';
  if (failure) {
    return (
      <div className={styles.formBody}>
        <h1 className={styles.title}>This link cannot be used</h1>
        <p className={styles.subtitle}>{failure}</p>
        <div className={styles.form}><ButtonLink href="/login" variant="secondary">Sign in</ButtonLink></div>
      </div>
    );
  }
  if (denied) {
    return (
      <div className={styles.formBody}>
        <h1 className={styles.title}>Thank you</h1>
        <p className={styles.subtitle}>We have told {preview!.college}. You will not hear from it at this address again.</p>
      </div>
    );
  }
  if (!preview) return <div className={styles.formBody}><div className="skeleton" style={{ height: 420 }} /></div>;

  const useAccount = Boolean(signedInAs) || preview.hasAccount;
  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>Is this you, {preview.name.split(' ')[0]}?</h1>
      <p className={styles.subtitle}>
        {preview.college} has you as <strong>{preview.name}</strong>, {[preview.programme, `class of ${preview.gradYear}`].filter(Boolean).join(', ')}.
      </p>
      {useAccount ? <JoinWithAccount token={token} preview={preview} signedInAs={signedInAs} /> : <CreateAccount token={token} preview={preview} />}
      <p className={styles.subtitle} style={{ marginTop: 'var(--s-5)' }}>
        Someone else?{' '}
        <Button type="button" variant="ghost" size="sm" loading={deny.pending} onClick={() => deny.run()}>Not me</Button>
      </p>
      {deny.error && <Banner variant="danger">{deny.error}</Banner>}
      {dialog}
    </div>
  );
}

function CreateAccount({ token, preview }: { token: string; preview: Preview }) {
  const [form, setForm] = useState({ name: preview.name, email: preview.email, password: '', employer: preview.employer, city: preview.city });
  const [agreed, setAgreed] = useState(NOTHING_AGREED);
  const [awaiting, setAwaiting] = useState('');
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }) });

  const join = useAction(async () => {
    const { email, verificationRequired } = await api.post<{ email: string; verificationRequired: boolean }>('/api/claim/register', {
      token, name: form.name, email: form.email, password: form.password, corrections: { employer: form.employer, city: form.city }, ...agreed,
    });
    if (verificationRequired) return setAwaiting(email);
    const result = await signIn('credentials', { email, password: form.password, redirect: false });
    goTo(result?.error ? '/login' : '/home');
  });

  if (awaiting) {
    return <Banner variant="success" title="Check your inbox">We sent a confirmation link to {awaiting}. Follow it and you are in.</Banner>;
  }
  return (
    <form className={styles.form} method="post" noValidate onSubmit={(event) => { event.preventDefault(); void join.run(); }}>
      {join.error && Object.keys(join.fieldErrors).length === 0 && <Banner variant="danger">{join.error}</Banner>}
      <Input label="Your name" name="name" autoComplete="name" icon={<UserRound size={15} />} maxLength={80} {...bind('name')} error={join.fieldErrors.name} />
      <Input
        label="Email" type="email" name="email" autoComplete="username" icon={<Mail size={15} />} readOnly={preview.emailIsFixed}
        hint={preview.emailIsFixed ? 'You will sign in with this one.' : undefined} {...bind('email')} error={join.fieldErrors.email}
      />
      <Input label="Choose a password" type="password" name="password" autoComplete="new-password" placeholder="At least 10 characters" icon={<KeyRound size={15} />} {...bind('password')} error={join.fieldErrors.password} />
      <div className={styles.row}>
        <Input label="Where you work" optional autoComplete="organization" maxLength={160} {...bind('employer')} />
        <Input label="City" optional autoComplete="address-level2" maxLength={80} {...bind('city')} />
      </div>
      <Consents value={agreed} onChange={setAgreed} error={join.fieldErrors.terms} />
      <Button type="submit" size="lg" fullWidth loading={join.pending}>Yes, that’s me. Join</Button>
    </form>
  );
}

function JoinWithAccount({ token, preview, signedInAs }: { token: string; preview: Preview; signedInAs: string | null }) {
  const [agreed, setAgreed] = useState(NOTHING_AGREED);
  const back = `/login?callbackUrl=${encodeURIComponent(`/claim?token=${token}`)}`;
  const join = useAction(async () => {
    const { membershipId } = await api.post<{ membershipId: string }>('/api/claim/accept', { token, ...agreed });
    await api.post('/api/me/college', { membershipId });
    goTo('/home');
  });

  if (!signedInAs) {
    return (
      <div className={styles.form}>
        <Banner variant="info" title="You already have an account">Sign in with {preview.email} and you will come straight back here.</Banner>
        <Button size="lg" fullWidth onClick={() => goTo(back)}>Sign in to join</Button>
      </div>
    );
  }
  return (
    <form className={styles.form} method="post" onSubmit={(event) => { event.preventDefault(); void join.run(); }}>
      {join.error && Object.keys(join.fieldErrors).length === 0 && <Banner variant="danger">{join.error}</Banner>}
      <Banner variant="info" action={<Button type="button" size="sm" variant="secondary" onClick={() => leave(back)}>Switch</Button>}>
        You are signed in as {signedInAs}. This account will join.
      </Banner>
      <Consents value={agreed} onChange={setAgreed} error={join.fieldErrors.terms} />
      <Button type="submit" size="lg" fullWidth loading={join.pending}>Yes, that’s me. Join</Button>
    </form>
  );
}
