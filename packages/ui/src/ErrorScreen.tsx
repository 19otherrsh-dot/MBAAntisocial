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

/**
 * Route-level error boundary. Shows a recoverable state rather than a blank
 * page, and keeps the failure detail off screen — `error.message` from a server
 * component can carry internals a user should not see.
 */
export default function ErrorScreen({ error, reset, logo, homeLabel }: ErrorScreenProps & { logo: React.ReactNode; homeLabel: string }) {
  useEffect(() => {
    console.error('[app] render error:', error);
  }, [error]);

  return (
    <Notice
      logo={logo}
      title="That did not load"
      body="Something broke on our side rather than yours. Try again — if it keeps happening, the reference below will help us find it."
      code={error.digest}
    >
      <Button icon={<RotateCcw size={16} />} onClick={reset}>
        Try again
      </Button>
      <ButtonLink href="/home" variant="secondary" icon={<Home size={16} />}>
          {homeLabel}
        </ButtonLink>
      {process.env.NEXT_PUBLIC_STAGING === '1' && <ButtonLink plain href="/api/health" variant="ghost">Is it the database?</ButtonLink>}
    </Notice>
  );
}
