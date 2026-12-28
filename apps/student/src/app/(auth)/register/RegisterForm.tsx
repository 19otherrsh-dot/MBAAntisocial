'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { Mail, KeyRound, UserRound, AlertCircle } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Input, Select } from '@campus/ui/Field';
import { Banner } from '@campus/ui/Display';
import { api, ApiClientError } from '@campus/ui/client/api';
import SsoButtons from '@campus/ui/auth/SsoButtons';
import type { PortalId } from '@campus/core/portals';
import StudiesFields, { beginIn, pickedFrom } from '@campus/ui/portals/StudiesFields';
import { cn } from '@campus/core/utils';
import styles from '@campus/ui/auth/auth.module.css';
import type { Studies } from '@campus/core/portals/studies';

const MIN_PASSWORD = 10;

/** Length-only strength cue — the rule the server actually enforces. */
function passwordStrength(password: string): { filled: number; label: string; tone: string } {
  if (password.length === 0) return { filled: 0, label: '', tone: 'var(--line)' };
  if (password.length < MIN_PASSWORD) return { filled: 1, label: 'Too short', tone: 'var(--rose)' };
  if (password.length < 14) return { filled: 2, label: 'Fine', tone: 'var(--amber)' };
  if (password.length < 20) return { filled: 3, label: 'Good', tone: 'var(--teal)' };
  return { filled: 4, label: 'Excellent', tone: 'var(--teal)' };
}

interface CollegeOption {
  key: string;
  name: string;
  portals: readonly PortalId[];
}

export default function RegisterForm({ colleges, preset, portal }: { colleges: CollegeOption[]; preset: string; /** The portal whose page they came from. */ portal: PortalId | null }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    campus: preset,
    isAlumni: false,
    gradYear: '',
  });
  const [chosen, setStudies] = useState<Studies | null>(() => portal && beginIn(portal));
  // Each college has its own fields, so another college can undo the choice.
  const offered = colleges.find((college) => college.key === form.campus)?.portals;
  const studies = pickedFrom(offered, chosen);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [awaitingEmail, setAwaitingEmail] = useState(false);

  // Typed per key, so the boolean `isAlumni` field does not need a cast at the
  // call site the way a blanket `string` signature forced.
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const strength = passwordStrength(form.password);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});

    try {
      const created = await api.post<{ verificationRequired: boolean }>('/api/auth/register', {
        ...form,
        studies,
        gradYear: form.isAlumni ? form.gradYear : undefined,
      });

      // With confirmation on, there is no session to start yet — the account
      // exists but cannot sign in until the emailed link has been followed.
      if (created.verificationRequired) {
        setAwaitingEmail(true);
        setPending(false);
        return;
      }

      // Sign in immediately — asking someone to type the same password again
      // on a separate screen is a step with no purpose.
      const result = await signIn('credentials', {
        email: form.email.trim(),
        password: form.password,
        redirect: false,
      });

      if (result?.error) {
        setError('Account created, but sign-in failed. Try signing in directly.');
        setPending(false);
        return;
      }

      router.refresh();
      router.push('/onboarding');
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setFieldErrors(caught.fieldErrors);
        // Field-level messages are shown inline; only show a banner when the
        // failure was not attributable to a specific input.
        if (Object.keys(caught.fieldErrors).length === 0) setError(caught.message);
      } else {
        setError('Something went wrong. Try again in a moment.');
      }
      setPending(false);
    }
  };

  if (awaitingEmail) {
    return (
      <div className={styles.formBody}>
        <h1 className={styles.title}>Check your inbox</h1>
        <p className={styles.subtitle}>
          We sent a confirmation link to <strong>{form.email.trim()}</strong>. Follow it and your
          account is ready — it is how we know you are actually at{' '}
          {colleges.find((college) => college.key === form.campus)?.name ?? form.campus}.
        </p>
        <p className={styles.footerNote}>
          Nothing after a few minutes? Check spam, or <Link href="/login">sign in</Link> to send it
          again.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.formBody}>
      <div className={styles.stepper}>
        <span className={cn(styles.stepDot, styles.stepDotActive)} />
        <span className={styles.stepDot} />
        <span>Step 1 of 2</span>
      </div>

      <h1 className={styles.title}>Set up your account</h1>
      <p className={styles.subtitle}>
        Your campus decides whose slots and notes you see. What you study decides your tools. Pick carefully.
      </p>

      <SsoButtons callbackUrl="/onboarding" />

      {/*
         * `method="post"`: if this is submitted before JavaScript has loaded —
         * a slow phone on campus Wi-Fi — the browser's default GET would put
         * the password in the address bar, history, and server logs.
         */}
      <form className={styles.form} onSubmit={handleSubmit} method="post" noValidate>
        {error && (
          <Banner variant="danger" icon={<AlertCircle size={16} />}>
            {error}
          </Banner>
        )}

        <Input
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Ananya Raghavan"
          icon={<UserRound size={15} />}
          value={form.name}
          onChange={(event) => set('name', event.target.value)}
          error={fieldErrors.name}
          required
          autoFocus
        />

        <Input
          label="Institute email"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@institute.ac.in"
          icon={<Mail size={15} />}
          value={form.email}
          onChange={(event) => set('email', event.target.value)}
          error={fieldErrors.email}
          hint="Used to verify you are actually on campus."
          required
        />

        <div>
          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD} characters`}
            icon={<KeyRound size={15} />}
            value={form.password}
            onChange={(event) => set('password', event.target.value)}
            error={fieldErrors.password}
            hint="Length beats punctuation. A short phrase works better than a mangled word."
            required
          />
          {form.password.length > 0 && (
            <>
              <div className={styles.passwordMeter} aria-hidden>
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={styles.passwordSegment}
                    style={index < strength.filled ? { background: strength.tone } : undefined}
                  />
                ))}
              </div>
              <span
                className="dim"
                style={{ fontSize: 'var(--t-xs)', marginTop: 4, display: 'block' }}
              >
                {strength.label}
              </span>
            </>
          )}
        </div>

        <Select
          label="Campus"
          name="campus"
          value={form.campus}
          onChange={(event) => set('campus', event.target.value)}
          error={fieldErrors.campus}
          placeholder="Choose your institute"
          options={colleges.map((college) => ({ value: college.key, label: college.name }))}
          required
        />

        <StudiesFields offered={offered} value={studies} onChange={setStudies} errors={fieldErrors} finished={form.isAlumni} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '-4px' }}>
          <input
            type="checkbox"
            id="isAlumni"
            checked={form.isAlumni}
            onChange={(e) => set('isAlumni', e.target.checked)}
            style={{ width: 16, height: 16 }}
          />
          <label htmlFor="isAlumni" style={{ fontSize: '0.875rem' }}>I have graduated</label>
        </div>
        {form.isAlumni && (
          <Input
            label="Year you graduated" name="gradYear" inputMode="numeric" maxLength={4} placeholder="2019" required
            value={form.gradYear} onChange={(event) => set('gradYear', event.target.value)} error={fieldErrors.gradYear}
          />
        )}

        <Button type="submit" size="lg" fullWidth loading={pending}>
          Create account
        </Button>

        <p className="dim" style={{ fontSize: 'var(--t-xs)', textAlign: 'center', lineHeight: 1.5 }}>
          By creating an account you agree to the <Link href="/legal/terms">terms</Link> and the{' '}
          <Link href="/legal/privacy">privacy notice</Link>.
        </p>
      </form>

      <p className={styles.footerNote}>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </div>
  );
}
