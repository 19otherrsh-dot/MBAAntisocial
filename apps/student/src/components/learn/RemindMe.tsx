'use client';

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { nearestHour, sayHour } from '@campus/core/lessons/hours';
import { zonedParts } from '@campus/core/time';
import Button from '@campus/ui/Button';
import { api } from '@campus/ui/client/api';
import { useApiQuery, usePersistentFlag } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useToast } from '@campus/ui/Toast';
import { useMe } from '@/lib/client/me';
import { isPushOn, pushSupport, turnPushOn } from '@/lib/client/push';
import styles from './learn.module.css';

/**
 * Offers a reminder, once, to someone who has just finished a lesson. Only
 * where it could reach them: a reminder that waits inside the app reminds
 * nobody. Whatever they answer, it does not ask again.
 */
export default function RemindMe() {
  const { me, patch } = useMe();
  const toast = useToast();
  const [asked, setAsked] = usePersistentFlag('lesson-reminder-asked');
  const wanted = Boolean(me) && me!.practiceAt === null && !asked;
  const { data } = useApiQuery<{ available: boolean; publicKey: string | null }>(wanted ? '/api/me/push' : null);
  const [reach, setReach] = useState<{ possible: boolean; on: boolean } | null>(null);
  const userId = me?.id;
  useEffect(() => {
    let live = true;
    if (userId) void isPushOn(userId).catch(() => false).then((on) => live && setReach({ possible: on || pushSupport() === 'ready', on }));
    return () => { live = false; };
  }, [userId]);

  const [hour] = useState(() => nearestHour(zonedParts(new Date()).hour));
  const yes = useButtonAction(async () => {
    if (!reach?.on) await turnPushOn(userId!, data!.publicKey!);
    await api.patch('/api/me', { practiceAt: hour });
    patch({ practiceAt: hour });
    setAsked(true);
    toast.success(`See you at ${sayHour(hour)}`, 'Change it under Profile, Notifications.');
  });

  if (!wanted || !data?.available || !reach?.possible) return null;
  return (
    <section className={styles.remind} aria-labelledby="remind-me">
      <BellRing size={24} aria-hidden />
      <div>
        <h3 id="remind-me">Same time tomorrow?</h3>
        <p>One reminder a day at {sayHour(hour)}, and none if you have done a lesson already.</p>
        <div className="row gap-2 wrap"><Button size="sm" loading={yes.pending} onClick={() => void yes.run()}>Remind me</Button><Button size="sm" variant="ghost" onClick={() => setAsked(true)}>No thanks</Button></div>
      </div>
    </section>
  );
}
