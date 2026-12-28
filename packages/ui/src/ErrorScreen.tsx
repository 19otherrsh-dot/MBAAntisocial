'use client';

import { useEffect } from 'react';
import { Home, RotateCcw } from 'lucide-react';
import Button from './Button';
import ButtonLink from './ButtonLink';
import Notice from './Notice';

export interface ErrorScreenProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** Part of the app itself did not come: the connection dropped, or a newer version replaced the files this one is made of. */
const PART_MISSING = /ChunkLoadError|load(ing)? (CSS )?chunk|dynamically imported module|module script failed/i;
const RELOADED_AT = 'reloaded-for-parts';
const NOT_TWICE_WITHIN_MS = 30_000;
const reload = () => window.location.reload();

/** Loads the page afresh, unless that was only just tried and did not help. */
function reloadOnce(): void {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT)) < NOT_TWICE_WITHIN_MS) return;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    reload();
  } catch {
    // Storage is blocked, so it cannot be known whether this is the second time. The button is there.
  }
}

/**
 * Route-level error boundary. Shows a recoverable state rather than a blank
 * page, and keeps the failure detail off screen — `error.message` from a server
 * component can carry internals a user should not see.
 */
export default function ErrorScreen({ error, reset, logo, homeLabel }: ErrorScreenProps & { logo: React.ReactNode; homeLabel: string }) {
  const partMissing = PART_MISSING.test(`${error.name} ${error.message}`);
  useEffect(() => {
    console.error('[app] render error:', error);
    if (!partMissing) return;
    if (navigator.onLine) return reloadOnce();
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [error, partMissing]);

  return (
    <Notice
      logo={logo}
      title="That did not load"
      body={partMissing
        ? 'Part of this page did not reach you. It opens by itself once there is a connection.'
        : `Something broke on our side rather than yours. Try again. If it keeps happening, ${error.digest ? 'the reference below will help us find it' : 'tell us what you were doing'}.`}
      code={error.digest}
    >
      <Button icon={<RotateCcw size={16} />} onClick={partMissing ? reload : reset}>
        Try again
      </Button>
      <ButtonLink href="/home" variant="secondary" icon={<Home size={16} />}>
        {homeLabel}
      </ButtonLink>
      {process.env.NEXT_PUBLIC_STAGING === '1' && <ButtonLink plain href="/api/health" variant="ghost">Is it the database?</ButtonLink>}
    </Notice>
  );
}
