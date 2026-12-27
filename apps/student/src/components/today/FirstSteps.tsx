'use client';

import Checklist from '@campus/ui/Checklist';
import { useApiQuery, usePersistentFlag } from '@campus/ui/client/hooks';
import type { StartItem } from '@/lib/start/steps';

/** What is left of someone's first steps: null while that is being found out, and none once they are done or put away. */
export function useFirstSteps() {
  const { data, error } = useApiQuery<{ steps: StartItem[] }>('/api/start');
  const [hidden, setHidden] = usePersistentFlag('first-steps-hidden');
  if (hidden || error) return { steps: [], hide: () => {} };
  return { steps: data?.steps ?? null, hide: () => setHidden(true) };
}

export default function FirstSteps({ title, steps, hide }: { title: string; steps: StartItem[] | null; hide: () => void }) {
  if (!steps || steps.length === 0) return null;
  return <Checklist title={title} items={steps} onHide={hide} />;
}
