'use client';

import Button from './Button';
import { useAction } from './client/hooks';
import { useSay } from './Words';

/** The end of a list that has more to it. Older things are asked for, never loaded by scrolling. */
export default function ShowMore({ when, onMore, label }: { when: boolean; onMore: () => Promise<void>; label?: string }) {
  const say = useSay();
  const more = useAction(onMore);
  if (!when) return null;
  return (
    <div className="stack gap-2" style={{ alignItems: 'center' }}>
      <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>{label ?? say('Show more')}</Button>
      {more.error && <p role="alert" className="dim" style={{ fontSize: 'var(--t-sm)' }}>{more.error}</p>}
    </div>
  );
}
