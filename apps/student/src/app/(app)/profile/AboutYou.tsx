'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import { Input, Textarea } from '@campus/ui/Field';
import Aims from '@/components/profile/Aims';
import { usePortal } from '@/lib/client/portal';
import type { Me } from '@/lib/client/me';
import styles from '../app.module.css';
import { useSave } from './useSave';

/** What others read about someone. Staff have nothing to aim at, so they are not asked. */
export default function AboutYou({ me, isStaff }: { me: Me; isStaff: boolean }) {
  const portal = usePortal();
  const save = useSave();
  const [draft, setDraft] = useState({ name: me.name, bio: me.bio, specializations: me.specializations });
  const hint = isStaff
    ? 'What students see beside anything you post.'
    : me.senior ? 'What juniors see when they are deciding whose slot to book.' : 'What seniors see when you book them, so that they know what to prepare.';
  const example = isStaff ? 'What you look after, and where students find you.' : me.senior ? portal.examples.seniorBio : portal.examples.bio;
  return (
    <section className={styles.settingsGroup}>
      <div>
        <h3 className={styles.settingsTitle}>Your profile</h3>
        <p className={styles.settingsHint}>{hint}</p>
      </div>
      <Input label="Name" value={draft.name ?? ''} onChange={(event) => setDraft({ ...draft, name: event.target.value })} maxLength={80} />
      <Textarea label="Bio" placeholder={example} value={draft.bio ?? ''} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} maxLength={500} showCount rows={3} optional />
      {!isStaff && (
        <div>
          <div className={styles.fieldName}>What are you aiming at?</div>
          <Aims portal={portal} value={draft.specializations ?? []} onChange={(specializations) => setDraft({ ...draft, specializations })} />
        </div>
      )}
      <div>
        <Button onClick={() => save.run(isStaff ? { name: draft.name, bio: draft.bio } : draft)} loading={save.pending} disabled={!draft.name?.trim()}>Save profile</Button>
      </div>
    </section>
  );
}
