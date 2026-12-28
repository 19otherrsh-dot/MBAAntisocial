'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import { Input, Select, Switch } from '@campus/ui/Field';
import { MAX_ACTIVE_BOOKINGS_PER_MENTEE, SESSION_TYPE_META } from '@campus/core/constants';
import { cn } from '@campus/core/utils';
import type { Me, MentorProfile } from '@/lib/client/me';
import { usePortal } from '@/lib/client/portal';
import styles from '../app.module.css';
import { useSave } from './useSave';

const PER_WEEK = [0, 1, 2, 3, 5, 8, 12].map((value) => ({ value: String(value), label: value === 0 ? 'None right now' : `${value} per week` }));

/** How much a senior is willing to do, and of what. */
export default function Hosting({ me }: { me: Me }) {
  const portal = usePortal();
  const save = useSave();
  const [draft, setDraft] = useState<MentorProfile>(me.mentorProfile);
  const change = (changes: Partial<MentorProfile>) => setDraft((current) => ({ ...current, ...changes }));
  const offers = draft?.offers ?? [];
  return (
    <section className={styles.settingsGroup}>
      <div>
        <h3 className={styles.settingsTitle}>Hosting</h3>
        <p className={styles.settingsHint}>
          You control the tap. Juniors can hold {MAX_ACTIVE_BOOKINGS_PER_MENTEE} live bookings each, and your weekly cap sits on top of that — so “available” never means “unlimited”.
        </p>
      </div>

      <Switch
        label="Accepting bookings"
        hint="Off means your published slots are not bookable. Flip it whenever the week gets heavy."
        checked={draft?.acceptingBookings ?? false}
        onChange={(acceptingBookings) => change({ acceptingBookings })}
      />

      <div>
        <span className={styles.settingsTitle} style={{ fontSize: 'var(--t-sm)' }}>What you are willing to run</span>
        <div className={styles.checkGrid} style={{ marginTop: 'var(--s-2)' }}>
          {portal.sessions.map((type) => {
            const selected = offers.includes(type);
            return (
              <button
                key={type}
                type="button"
                className={cn(styles.checkTile, selected && styles.checkTileActive)}
                aria-pressed={selected}
                onClick={() => change({ offers: selected ? offers.filter((value) => value !== type) : [...offers, type] })}
              >
                {SESSION_TYPE_META[type].label}
              </button>
            );
          })}
        </div>
      </div>

      <Input label="One-line headline" placeholder={portal.examples.hostNote} value={draft?.headline ?? ''} onChange={(event) => change({ headline: event.target.value })} maxLength={160} optional />
      <Select label="Sessions per week you are happy to take" value={String(draft?.weeklyCapacity ?? 3)} onChange={(event) => change({ weeklyCapacity: Number(event.target.value) })} options={PER_WEEK} />

      <div>
        <Button onClick={() => save.run({ mentorProfile: draft })} loading={save.pending}>Save hosting settings</Button>
      </div>
    </section>
  );
}
