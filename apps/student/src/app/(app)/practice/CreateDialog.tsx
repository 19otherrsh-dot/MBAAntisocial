'use client';

import { useState } from 'react';
import { KIND_META, type PracticeKind } from '@campus/core/practice/kinds';
import { topicsFor } from '@campus/core/practice/topics';
import { toDateTimeLocalValue } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Segmented } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { cn } from '@campus/core/utils';
import page from '../app.module.css';
import styles from './practice.module.css';
import { offered, usePortal } from '@/lib/client/portal';

const SURPRISE = 'surprise';
const OWN = 'own';
/** The next half hour, an hour or so from now. */
const soon = () => toDateTimeLocalValue(new Date(Math.ceil((Date.now() + 45 * 60_000) / 1_800_000) * 1_800_000));

export default function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const portal = usePortal();
  const [kind, setKind] = useState<PracticeKind>(portal.practice[0]);
  const meta = KIND_META[kind];
  const [topic, setTopic] = useState(SURPRISE);
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState(soon);
  const [minutes, setMinutes] = useState(String(meta.lengths.at(-1)!));
  const [seats, setSeats] = useState(String(meta.seats.usual));
  const [place, setPlace] = useState('');
  const pick = (next: PracticeKind) => {
    setKind(next); setTopic(SURPRISE); setSeats(String(KIND_META[next].seats.usual)); setMinutes(String(KIND_META[next].lengths.at(-1)!));
  };
  const create = useAction(async () => {
    const { id } = await api.post<{ id: string }>('/api/practice', {
      kind, startsAt: new Date(startsAt).toISOString(), minutes: Number(minutes), seats: Number(seats), place,
      topic: topic === SURPRISE ? { from: SURPRISE } : topic === OWN ? { from: OWN, title } : { from: 'library', id: topic },
    });
    onCreated(id);
  });
  const range = Array.from({ length: meta.seats.max - meta.seats.min + 1 }, (_, i) => String(meta.seats.min + i));
  return (
    <Dialog
      open wide onClose={onClose} title="Set up a practice" description="Anyone at your college can join until it is full."
      footer={<><Button variant="ghost" onClick={onClose} disabled={create.pending}>Cancel</Button><Button onClick={() => create.run()} loading={create.pending} disabled={!startsAt || place.trim().length < 3 || (topic === OWN && title.trim().length < 3)}>Set it up</Button></>}
    >
      {create.error && Object.keys(create.fieldErrors).length === 0 && <Banner variant="danger">{create.error}</Banner>}
      <Segmented ariaLabel="Kind of practice" value={kind} onChange={pick} options={offered(portal.practice, KIND_META)} />
      <p className={styles.note}>{meta.blurb}{meta.led && ' You will have the answers, so you run it and mark the others.'}</p>
      <Select
        label="Topic" value={topic} onChange={(event) => setTopic(event.target.value)} error={create.fieldErrors.topic}
        options={[
          { value: SURPRISE, label: 'Surprise us: drawn when we start' },
          ...(meta.led ? [] : [{ value: OWN, label: 'Our own topic' }]),
          ...topicsFor(kind).map((entry) => ({ value: entry.id, label: `${entry.about}: ${entry.title}` })),
        ]}
      />
      {topic === OWN && <Input label="Your topic" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} error={create.fieldErrors['topic.title']} />}
      <div className={page.checkGrid}>
        <Input label="Starts" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} error={create.fieldErrors.startsAt} />
        <Select label={meta.led ? 'Time to solve it' : 'Time to discuss'} value={minutes} onChange={(event) => setMinutes(event.target.value)} options={meta.lengths.map((value) => ({ value: String(value), label: `${value} minutes` }))} />
      </div>
      <div className={cn(page.checkGrid)}>
        <Select label="People, you included" value={seats} onChange={(event) => setSeats(event.target.value)} options={range.map((value) => ({ value, label: value }))} hint={`It can start with ${meta.quorum}.`} />
        <Input label="Where" placeholder="Library, room 3, or a meeting link" maxLength={300} value={place} onChange={(event) => setPlace(event.target.value)} hint="Only people who join see this." error={create.fieldErrors.place} />
      </div>
    </Dialog>
  );
}
