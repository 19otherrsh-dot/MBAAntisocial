import { APPS } from '@campus/core/apps';

/** Two arcs meeting: people who left, and the place they left from. A placeholder until the platform is named. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" role="img" aria-label={APPS.alumni.name}>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M8 22a8 8 0 0 1 16 0" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M12.5 22a3.5 3.5 0 0 1 7 0" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="16" cy="9.5" r="2.1" fill="var(--on-accent)" />
    </svg>
  );
}

export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', fontWeight: 660, letterSpacing: '-0.02em' }}>
      <LogoMark size={size} />
      {APPS.alumni.name}
    </span>
  );
}
