'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import { Avatar } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';

interface Waiting {
  id: string;
  name: string;
  programme: string;
  gradYear: number;
  note: string;
}

/** People from the viewer's batch asking to be let in. Shown only when there are some. */
export default function Batchmates() {
  const toast = useToast();
  const { data, mutate } = useApiQuery<{ waiting: Waiting[] }>('/api/batch');
  const [busy, setBusy] = useState('');
  if (!data?.waiting.length) return null;

  const answer = async (person: Waiting, known: boolean) => {
    setBusy(person.id);
    try {
      await api.post('/api/batch', { id: person.id, known });
      if (known) toast.success(`Thank you for vouching for ${person.name.split(' ')[0]}`);
      mutate(({ waiting }) => ({ waiting: waiting.filter((entry) => entry.id !== person.id) }));
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    } finally {
      setBusy('');
    }
  };

  return (
    <section className={styles.card} aria-labelledby="batchmates">
      <div>
        <h2 id="batchmates" className={styles.section}>Do you know them?</h2>
        <p className={styles.hint}>They say they were in your batch. Only say yes if you recognise them.</p>
      </div>
      {data.waiting.map((person) => (
        <div key={person.id} className={styles.stack} style={{ gap: 'var(--s-2)' }}>
          <div className={styles.byline}>
            <Avatar name={person.name} size={34} />
            <div className={styles.bylineText}>
              <span className={styles.personName}>{person.name}</span>
              <span>{[person.programme, person.gradYear].filter(Boolean).join(', ')}</span>
            </div>
          </div>
          {person.note && <p className={styles.hint}>“{person.note}”</p>}
          <div className="row gap-2">
            <Button size="sm" disabled={busy === person.id} onClick={() => answer(person, true)}>Yes, I know them</Button>
            <Button size="sm" variant="ghost" disabled={busy === person.id} onClick={() => answer(person, false)}>I don’t</Button>
          </div>
        </div>
      ))}
    </section>
  );
}
