'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { Mail, KeyRound, AlertCircle, MailCheck } from 'lucide-react';
import Button from '../Button';
import { Input } from '../Field';
import { Banner } from '../Display';
import { api } from '../client/api';
import SsoButtons from './SsoButtons';
import styles from './auth.module.css';
import { useSay } from '../Words';

/**
 * `useSearchParams` opts a route out of static prerendering unless the reading
 * component sits behind a Suspense boundary, so the form is split out and the
 * page renders a skeleton around it.
 */
interface LoginFormProps {
  subtitle: string;
  /** Where a new person signs up. Left out where joining is by invitation. */
  registerHref?: string;
}

export default function LoginPage(props: LoginFormProps) {
  return (
    <Suspense fallback={<div className={styles.formBody}><div className="skeleton" style={{ height: 320 }} /></div>}>
      <LoginForm {...props} />
    </Suspense>
  );
}

/**
 * Only same-origin paths are honoured. `callbackUrl` arrives in the query
 * string, so following it blindly would let a crafted link bounce a freshly
 * signed-in user to any site.
 */
/** Why a single sign-on attempt was turned away, in words. */
const SSO_ERRORS: Record<string, string> = {
  sso_domain_not_bound:
    'Single sign-on is only open to institute addresses on a participating campus. Use your institute account, or sign up with email.',
  sso_unverified: 'Your provider has not verified that email address. Verify it there, or sign up with email.',
  sso_suspended: 'This account is suspended. Contact your campus moderator.',
  sso_invitation_only: 'There is no account for that address here yet. Ask your college for an invitation.',
  sso_college_full: 'Your college has reached its member limit. Ask its admin to get in touch with us.',
  sso_no_email: 'Your provider did not share an email address, so we could not sign you in.',
  AccessDenied: 'That sign-in was not allowed.',
  session_ended: 'You were signed out. Sign in again to continue.',
  signed_out_everywhere: 'You are signed out on every device. Sign in again here when you’re ready.',
  OAuthAccountNotLinked: 'That email is already registered. Sign in with your password once, then single sign-on links automatically.',
};

function safeCallback(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/home';
  }
  return value;
}

function LoginForm({ subtitle, registerHref }: LoginFormProps) {
  const say = useSay();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [resent, setResent] = useState(false);

  const justVerified = searchParams.get('verified') === '1';
  const ssoError = SSO_ERRORS[searchParams.get('error') ?? ''] ?? null;
  const justReset = searchParams.get('reset') === '1';

  const resend = async () => {
    try {
      await api.post('/api/auth/verify/resend', { email: email.trim() });
    } finally {
      // Same confirmation either way; the endpoint does not say who exists.
      setResent(true);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    setUnverified(false);
    setResent(false);

    const result = await signIn('credentials', {
      email: email.trim(),
      password,
      redirect: false,
    });

    if (result?.error && result.code === 'unverified') {
      setUnverified(true);
      setPending(false);
      return;
    }

    if (result?.error && (result.code === 'suspended' || result.code === 'rate_limited')) {
      setError(
        result.code === 'suspended'
          ? 'This account is suspended. Contact your campus moderator.'
          : 'Too many attempts. Wait a few minutes, then try again.'
      );
      setPending(false);
      return;
    }

    if (result?.error) {
      /*
       * One message for both "no such account" and "wrong password". Splitting
       * them would let anyone check which addresses are registered here.
       */
      setError('That email and password combination did not work.');
      setPending(false);
      return;
    }

    // A full navigation, not a client-side push: the identity just changed, so
    // every provider and cache on the page should start again from the new
    // session rather than carry over what the signed-out page held.
    window.location.assign(safeCallback(searchParams.get('callbackUrl')));
  };

  return (
    <div className={styles.formBody}>
      <h1 className={styles.title}>{say('Welcome back')}</h1>
      <p className={styles.subtitle}>
        {say(subtitle)}
      </p>

      <SsoButtons callbackUrl={safeCallback(searchParams.get('callbackUrl'))} />

      {/*
         * `method="post"`: if this is submitted before JavaScript has loaded —
         * a slow phone on campus Wi-Fi — the browser's default GET would put
         * the password in the address bar, history, and server logs.
         */}
      <form className={styles.form} onSubmit={handleSubmit} method="post" noValidate>
        {ssoError && !error && (
          <Banner variant="danger" icon={<AlertCircle size={16} />}>
            {say(ssoError)}
          </Banner>
        )}

        {justVerified && !error && !unverified && (
          <Banner variant="success" icon={<MailCheck size={16} />}>
            {say('Email confirmed. Sign in to get started.')}
          </Banner>
        )}

        {justReset && !error && (
          <Banner variant="success" icon={<KeyRound size={16} />}>
            {say('Password updated. Sign in with the new one.')}
          </Banner>
        )}

        {error && (
          <Banner variant="danger" icon={<AlertCircle size={16} />}>
            {say(error)}
          </Banner>
        )}

        {unverified && (
          <Banner
            variant="warning"
            icon={<Mail size={16} />}
            title={say('Confirm your email first')}
            action={
              resent ? undefined : (
                <Button type="button" size="sm" variant="secondary" onClick={resend}>
                  {say('Send the link again')}
                </Button>
              )
            }
          >
            {resent
              ? say('Sent. Check your inbox, and the spam folder while you are there.')
              : say('We emailed you a confirmation link when you signed up. Follow it, then sign in.')}
          </Banner>
        )}

        <Input
          label={say('Email')}
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@institute.ac.in"
          icon={<Mail size={15} />}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          autoFocus
        />

        <Input
          label={say('Password')}
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder={say('Your password')}
          icon={<KeyRound size={15} />}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <Button type="submit" size="lg" fullWidth loading={pending}>
          {say('Sign in')}
        </Button>
      </form>

      <p className={styles.footerNote}>
        {registerHref && (
          <>
            {say('New here?')} <Link href={registerHref}>{say('Create an account')}</Link>
            {' · '}
          </>
        )}
        <Link href="/forgot-password">{say('Forgot password?')}</Link>
      </p>
    </div>
  );
}
