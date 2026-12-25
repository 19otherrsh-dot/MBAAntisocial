'use client';

import { PURPOSES } from '@campus/core/alumni/purposes';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';

/** Asks once before anything goes to the AI, in the place it is about to. What needs the answer is shown after a yes. */
export default function AiPermission({ children }: { children: React.ReactNode }) {
  const { me, patch } = useMe();
  const allow = useAction(async () => {
    await api.put('/api/me/ai', { allowed: true });
    patch({ aiAllowed: true });
  });
  if (!me) return <div className="skeleton" style={{ height: 48 }} />;
  if (me.aiAllowed) return children;
  return (
    <Banner
      variant="info" title="Before you use the AI"
      action={<Button size="sm" onClick={() => allow.run()} loading={allow.pending}>Allow and continue</Button>}
    >
      {PURPOSES.ai.detail}
      {allow.error && <span role="alert"> {allow.error}</span>}
    </Banner>
  );
}
