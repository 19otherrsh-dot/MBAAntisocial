'use client';

import { useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import { LogOut } from 'lucide-react';
import Button from '@campus/ui/Button';

export default function SignOutButton() {
  const [leaving, setLeaving] = useState(false);
  return (
    <Button
      variant="ghost"
      icon={<LogOut size={16} />}
      loading={leaving}
      onClick={() => {
        setLeaving(true);
        void signOut({ callbackUrl: '/' });
      }}
    >
      Sign out
    </Button>
  );
}

/** For a session that was ended elsewhere: clears what is left of it, then returns to sign-in. */
export function SessionEnded() {
  useEffect(() => {
    void signOut({ callbackUrl: '/login?error=session_ended' });
  }, []);
  return <div className="skeleton" style={{ height: '60dvh' }} />;
}
