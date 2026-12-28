'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, PartyPopper } from 'lucide-react';
import { GRADES, GRADE_META, type Grade } from '@campus/core/cards/schedule';
import type { Sitting } from '@campus/core/cards/service';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Chip, EmptyState, Progress } from '@campus/ui/Display';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import page from '../../app.module.css';
import styles from '../cards.module.css';

export default function StudyPage() {
  return <Suspense fallback={<div className="skeleton" style={{ height: 400 }} />}><Study /></Suspense>;
}

function Study() {
  const deck = useSearchParams().get('deck') ?? '';
  const { data, error } = useApiQuery<Sitting>('/api/cards/study', { deck });
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 400 }} />;
  return <Session cards={data.cards} />;
}

/** One card at a time. Forgotten ones go to the back and come round again before the end. */
function Session({ cards }: { cards: Sitting['cards'] }) {
  const [queue, setQueue] = useState(cards);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reveal = useRef<HTMLButtonElement>(null);
  const answers = useRef<HTMLDivElement>(null);
  const card = queue[0];

  const grade = async (value: Grade) => {
    if (!card || busy) return;
    setBusy(true);
    setError('');
    try {
      const { again, waits } = await api.post<{ again: boolean; waits: Record<Grade, string> }>('/api/cards/study', { card: card._id, grade: value });
      setQueue(([first, ...rest]) => (again ? [...rest, { ...first, isNew: false, waits }] : rest));
      if (!again) setDone((count) => count + 1);
      setShown(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  // Space turns the card over, and 1 to 4 answer. Held in a ref so the listener is set up once.
  const latest = useRef({ grade, shown });
  useEffect(() => { latest.current = { grade, shown }; });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || (event.target as HTMLElement).closest('input, textarea, select')) return;
      const choice = GRADES[Number(event.key) - 1];
      if (latest.current.shown && choice) void latest.current.grade(choice);
      else if (!latest.current.shown && event.key === ' ' && !(event.target as HTMLElement).closest('button, a')) { event.preventDefault(); setShown(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  // The button that had focus is gone, so focus goes to what to do next.
  useEffect(() => {
    if (shown) answers.current?.focus(); else reveal.current?.focus({ preventScroll: true });
  }, [shown, card]);

  if (!card) {
    return (
      <EmptyState
        art={<PartyPopper size={40} strokeWidth={1.4} />} title={done > 0 ? `${pluralise(done, 'card')} done` : 'Nothing is due'}
        body={done > 0 ? 'That is it for now. They come back when you are about to forget them.' : 'Everything you know is resting. Come back tomorrow, or add a deck.'}
        action={<ButtonLink href="/cards">Back to your decks</ButtonLink>}
      />
    );
  }
  return (
    <div className={styles.stage}>
      <div className="row gap-3">
        <Link href="/cards" className={page.panelLink}><ArrowLeft size={13} /> Stop here</Link>
        <div className="grow"><Progress value={done} max={done + queue.length} label="Cards done" /></div>
        <span className={styles.note}>{queue.length} left</span>
      </div>
      {error && <Banner variant="danger">{error}</Banner>}
      <article className={styles.face} aria-label="Card">
        <div className="row gap-2 wrap"><Chip outline>{card.deck}</Chip>{card.isNew && <Chip tone="blue">New</Chip>}</div>
        <p className={styles.front}>{card.front}</p>
        {shown && <div className={styles.back} ref={answers} tabIndex={-1} style={{ outline: 'none' }}>{card.back}</div>}
      </article>
      {!shown ? <Button size="lg" fullWidth ref={reveal} onClick={() => setShown(true)}>Show the answer</Button> : (
        <div>
          <p className={styles.note} id="how-well" style={{ marginBottom: 'var(--s-2)' }}>How well did you know it?</p>
          <div className={styles.grades} role="group" aria-labelledby="how-well">
            {GRADES.map((value) => (
              <button key={value} type="button" className={styles.grade} disabled={busy} title={GRADE_META[value].hint} onClick={() => grade(value)}>{GRADE_META[value].label}<small>{card.waits[value]}</small></button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
