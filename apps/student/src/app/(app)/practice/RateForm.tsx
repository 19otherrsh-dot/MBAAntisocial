'use client';

import { useState } from 'react';
import { KIND_META } from '@campus/core/practice/kinds';
import Button from '@campus/ui/Button';
import { Avatar, Banner, RatingInput } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { Practice } from './[id]/page';
import styles from './practice.module.css';

/** Marks for everyone who was there, sent together. */
export default function RateForm({ data, onDone }: { data: Practice; onDone: (data: Practice) => void }) {
  const { rubric } = KIND_META[data.kind];
  const people = data.members.filter((member) => data.toRate.includes(member._id));
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const complete = people.every((person) => rubric.every(({ key }) => scores[person._id]?.[key]));
  const send = useAction(async () => onDone(await api.post<Practice>(`/api/practice/${data._id}/ratings`, { ratings: people.map(({ _id }) => ({ to: _id, scores: scores[_id], note: notes[_id] ?? '' })) })));
  return (
    <section className={styles.card} aria-labelledby="rate">
      <div>
        <h3 className={styles.title} id="rate">How did they do?</h3>
        <p className={styles.note}>They see the averages and any notes, not who wrote what{people.length === 1 || data.members.filter((member) => member.here).length <= 3 ? ', though in a group this small they may guess' : ''}. You see yours after you have sent these. If a note is reported, a moderator can see who wrote it.</p>
      </div>
      {send.error && <Banner variant="danger">{send.error}</Banner>}
      {people.map((person) => (
        <fieldset key={person._id} className={`${styles.ratee} stack gap-3`}>
          <legend className="sr-only">{person.name}</legend>
          <div className={styles.person} aria-hidden><Avatar name={person.name} image={person.image} seed={person._id} size={28} /><strong>{person.name}</strong></div>
          {rubric.map(({ key, label, help }) => (
            <div key={key} className={styles.rate}>
              <div><div style={{ fontSize: 'var(--t-sm)', fontWeight: 'calc(560 + var(--heavier))' }}>{label}</div><div className={styles.note} id={`${person._id}-${key}`}>{help}</div></div>
              <RatingInput label={`${label}, ${person.name}`} describedBy={`${person._id}-${key}`} value={scores[person._id]?.[key] ?? null} onChange={(value) => setScores({ ...scores, [person._id]: { ...scores[person._id], [key]: value } })} />
            </div>
          ))}
          <Textarea label={`One thing ${person.name} should do next time`} optional rows={2} maxLength={500} value={notes[person._id] ?? ''} onChange={(event) => setNotes({ ...notes, [person._id]: event.target.value })} />
        </fieldset>
      ))}
      <div><Button onClick={() => send.run()} loading={send.pending} disabled={!complete}>Send marks</Button></div>
    </section>
  );
}
