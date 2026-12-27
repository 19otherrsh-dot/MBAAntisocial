'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock, Plus, Speech, Users } from 'lucide-react';
import { KIND_META, type PracticeStatus } from '@campus/core/practice/kinds';
import type { PracticeList, PracticeSummary } from '@campus/core/practice/service';
import type { Tone } from '@campus/core/constants';
import { formatDateTime, pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Avatar, Banner, Chip, EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '../app.module.css';
import CreateDialog from './CreateDialog';
import Scores from './Scores';
import own from './practice.module.css';
import { usePortal } from '@/lib/client/portal';

/** As it arrives: dates are text. */
export type Row = Omit<PracticeSummary, 'startsAt'> & { startsAt: string };
type List = Omit<PracticeList, 'open' | 'mine'> & { open: Row[]; mine: Row[] };

const STATUS: Record<PracticeStatus, { label: string; tone: Tone }> = {
  open: { label: 'Coming up', tone: 'blue' }, running: { label: 'On now', tone: 'teal' }, rating: { label: 'Waiting for marks', tone: 'amber' },
  finished: { label: 'Done', tone: 'slate' }, cancelled: { label: 'Called off', tone: 'slate' }, missed: { label: 'Did not happen', tone: 'slate' },
};

export default function PracticePage() {
  const portal = usePortal();
  const router = useRouter();
  const { data, error } = useApiQuery<List>('/api/practice');
  const [creating, setCreating] = useState(false);
  const current = data?.mine.filter(({ status }) => status !== 'finished') ?? [];
  const past = data?.mine.filter(({ status }) => status === 'finished') ?? [];
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Group practice</h2>
          <p className={styles.pageSubtitle}>With classmates, against a clock: {portal.practice.map((kind) => KIND_META[kind].label.toLowerCase()).join(' and ')}. You mark each other, and nobody sees who said what.</p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>Set one up</Button>
      </div>
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 320 }} />}
      {data && (
        <>
          {current.length > 0 && <Section title="Yours">{current.map((row) => <Group key={row._id} row={row} />)}</Section>}
          <Section title="You can join">
            {data.open.length === 0
              ? <EmptyState art={<Speech size={40} strokeWidth={1.4} />} title="Nothing to join right now" body="Pick a time this evening, and whoever is free will find it." action={<Button onClick={() => setCreating(true)}>Set one up</Button>} />
              : data.open.map((row) => <Group key={row._id} row={row} />)}
          </Section>
          {data.progress.length > 0 && (
            <section className={styles.section} aria-label="How you are doing">
              <h3 className={styles.sectionHead}>How you are doing</h3>
              <div className={styles.cardGrid}>
                {data.progress.map(({ kind, count, scores }) => (
                  <div key={kind} className={own.card}>
                    <div className="row between gap-3"><h4 className={own.title}>{KIND_META[kind].label}</h4><span className={own.note}>{pluralise(count, 'time')}</span></div>
                    <Scores rows={scores.map(({ key, label, latest, before }) => ({ key, label, value: latest, note: before === null ? '' : `before: ${before}` }))} />
                  </div>
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && <Section title="Done">{past.map((row) => <Group key={row._id} row={row} />)}</Section>}
        </>
      )}
      {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={(id) => router.push(`/practice/${id}`)} />}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className={styles.section} aria-label={title}><h3 className={styles.sectionHead}>{title}</h3><div className={styles.cardGrid}>{children}</div></section>;
}

function Group({ row }: { row: Row }) {
  const status = STATUS[row.status];
  const full = row.taken >= row.seats;
  return (
    <Link href={`/practice/${row._id}`} className={own.card}>
      <div className="row gap-2 wrap">
        <Chip tone={row.kind === 'gd' ? 'violet' : 'blue'}>{KIND_META[row.kind].label}</Chip>
        {row.joined ? <Chip tone={status.tone}>{status.label}</Chip> : full && <Chip tone="slate">Full</Chip>}
      </div>
      <div className={own.title}>{row.title || 'A surprise topic'}</div>
      <div className="row gap-3 wrap">
        <span className={`${own.note} row gap-1`}><Clock size={13} aria-hidden /> {formatDateTime(row.startsAt)}, {row.minutes} min</span>
        <span className={`${own.note} row gap-1`}><Users size={13} aria-hidden /> {row.taken} of {row.seats}</span>
        <span className={`${own.note} row gap-2`}><Avatar name={row.host.name} image={row.host.image} seed={row.host._id} size={18} /> {row.hosting ? 'You' : row.host.name}</span>
      </div>
    </Link>
  );
}
