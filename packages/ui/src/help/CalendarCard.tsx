'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarCheck2 } from 'lucide-react';
import type { CalendarStatus } from '@campus/core/routes/calendar';
import Button from '../Button';
import { Banner } from '../Display';
import { useToast } from '../Toast';
import { api, errorMessage } from '../client/api';
import { useApiQuery } from '../client/hooks';
import { useConfirm } from '../useConfirm';
import styles from './help.module.css';

/** What to say to someone who has just come back from Google or Microsoft. */
const OUTCOMES: Record<string, { good: boolean; text: string }> = {
  connected: { good: true, text: 'Calendar connected' },
  refused: { good: false, text: 'Not connected. You did not give permission.' },
  failed: { good: false, text: 'That did not work. Try again.' },
};

/** Connecting a calendar. Shows nothing where the platform has none set up. */
export default function CalendarCard() {
  const { data, refetch } = useApiQuery<CalendarStatus>('/api/calendar');
  const toast = useToast();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const params = useSearchParams();
  const outcome = params.get('calendar');
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const said = outcome ? OUTCOMES[outcome] : undefined;
    if (!said) return;
    (said.good ? toast.success : toast.error)(said.text);
    // Said once: a reload should not say it again.
    router.replace(window.location.pathname, { scroll: false });
  }, [outcome, toast, router]);

  if (!data || (data.choices.length === 0 && !data.connected)) return null;
  const { connected, choices } = data;
  // A link, not a request: it leaves for Google or Microsoft.
  const connect = (id: string, button: React.ReactElement) => <a key={id} href={`/api/calendar/connect?provider=${id}`}>{button}</a>;
  const disconnect = async () => {
    if (!(await confirm({ title: 'Disconnect your calendar?', body: 'Sessions already in it stay there, but they will no longer change by themselves.', confirmLabel: 'Disconnect', destructive: true }))) return;
    setLeaving(true);
    try {
      await api.delete('/api/calendar');
      toast.success('Disconnected');
      refetch();
    } catch (caught) {
      toast.error('Could not disconnect', errorMessage(caught));
    } finally {
      setLeaving(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="calendar">
      <div>
        <h2 id="calendar" className={styles.section}>Your calendar</h2>
        <p className={styles.hint}>Sessions appear in it by themselves, with a meeting link, and nobody can book you when it says you are busy. We only look at when you are busy, never at what you are doing.</p>
      </div>
      {connected ? (
        <>
          {connected.broken && <Banner variant="warning" title="It has stopped working" action={connect(connected.id, <Button size="sm">Reconnect</Button>)}>{connected.label} no longer lets us in. That happens after a password change.</Banner>}
          <div className="row gap-3 wrap">
            <span className="row gap-2 grow"><CalendarCheck2 size={16} aria-hidden /> {connected.label}, with {connected.meetings} links</span>
            <Button size="sm" variant="secondary" loading={leaving} onClick={disconnect}>Disconnect</Button>
          </div>
        </>
      ) : (
        <div className="row gap-2 wrap">{choices.map(({ id, label }) => connect(id, <Button variant="secondary">Connect {label}</Button>))}</div>
      )}
      {dialog}
    </section>
  );
}
