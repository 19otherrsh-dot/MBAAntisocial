'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers, Plus } from 'lucide-react';
import { ROLE_TRACK_META, type RoleTrack } from '@campus/core/constants';
import type { CardsOverview } from '@campus/core/cards/service';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import styles from '../app.module.css';
import DeckDialog from './DeckDialog';
import own from './cards.module.css';

export default function CardsPage() {
  const router = useRouter();
  const toast = useToast();
  const { data, error, refetch } = useApiQuery<CardsOverview>('/api/cards');
  const [making, setMaking] = useState(false);
  const add = useAction(async (what: { starter: string } | { deck: string }) => {
    if ('starter' in what) await api.post('/api/cards/decks', what);
    else await api.post(`/api/cards/decks/${what.deck}/study`);
    toast.success('Added to your decks');
    refetch();
  });
  const waiting = data ? data.due + data.fresh : 0;
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Flashcards</h2>
          <p className={styles.pageSubtitle}>A few minutes a day. Each card comes back just before you would forget it.</p>
        </div>
        <Button variant="secondary" icon={<Plus size={16} />} onClick={() => setMaking(true)}>New deck</Button>
      </div>
      <LoadProblem error={error} />
      {add.error && <Banner variant="danger">{add.error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 360 }} />}
      {data && (
        <>
          {data.decks.length > 0 && (
            <section className={own.today} aria-label="Today">
              <div>
                <div className={own.big}>{waiting === 0 ? 'All done' : pluralise(waiting, 'card')}</div>
                <p className={own.note}>{waiting === 0 ? (data.doneToday > 0 ? `${pluralise(data.doneToday, 'card')} today. Come back tomorrow.` : 'Nothing is due. Add a deck, or come back tomorrow.') : [data.due > 0 && `${data.due} to revise`, data.fresh > 0 && `${data.fresh} new`].filter(Boolean).join(', ')}</p>
              </div>
              {waiting > 0 && <ButtonLink href="/cards/study" size="lg">Start</ButtonLink>}
            </section>
          )}
          <section className={styles.section} aria-label="Your decks">
            <h3 className={styles.sectionHead}>Your decks</h3>
            {data.decks.length === 0 ? (
              <EmptyState art={<Layers size={40} strokeWidth={1.4} />} title="Pick a deck to begin" body="Take one of ours below, one a classmate shares, or write your own." />
            ) : (
              <div className={styles.cardGrid}>
                {data.decks.map((deck) => (
                  <article key={deck._id} className={own.deck} aria-label={deck.title}>
                    <h4 className={own.title}><Link href={`/cards/${deck._id}`}>{deck.title}</Link></h4>
                    <p className={own.note}>{pluralise(deck.count, 'card')}, {deck.known} known well{!deck.own && `. By ${deck.by}`}</p>
                    <div className="row gap-2 wrap">
                      {deck.due > 0 && <Chip tone="amber">{deck.due} due</Chip>}
                      {deck.fresh > 0 && <Chip tone="blue">{deck.fresh} not seen</Chip>}
                      {deck.own && deck.shared && <Chip outline>Shared</Chip>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          {data.starters.length > 0 && (
            <section className={styles.section} aria-label="To get you going">
              <h3 className={styles.sectionHead}>To get you going</h3>
              <div className={styles.cardGrid}>
                {data.starters.map((starter) => <Offer key={starter.id} {...starter} busy={add.pending} onAdd={() => add.run({ starter: starter.id })} />)}
              </div>
            </section>
          )}
          {data.library.length > 0 && (
            <section className={styles.section} aria-label="Shared by classmates">
              <h3 className={styles.sectionHead}>Shared by classmates</h3>
              <div className={styles.cardGrid}>
                {data.library.map((deck) => <Offer key={deck._id} {...deck} href={`/cards/${deck._id}`} busy={add.pending} onAdd={() => add.run({ deck: deck._id })} />)}
              </div>
            </section>
          )}
        </>
      )}
      {making && <DeckDialog onClose={() => setMaking(false)} onSaved={(id) => router.push(`/cards/${id}`)} />}
    </>
  );
}

function Offer({ title, about, track, count, by, href, busy, onAdd }: { title: string; about: string; track: RoleTrack | null; count: number; by?: string; href?: string; busy: boolean; onAdd: () => void }) {
  return (
    <article className={own.deck} aria-label={title}>
      <h4 className={own.title}>{href ? <Link href={href}>{title}</Link> : title}</h4>
      <p className={own.note}>{[about, pluralise(count, 'card'), by && `by ${by}`].filter(Boolean).join('. ')}</p>
      <div className={own.deckFoot}>
        {track && <Chip tone={ROLE_TRACK_META[track].tone}>{ROLE_TRACK_META[track].label}</Chip>}
        <Button size="sm" variant="secondary" icon={<Plus size={14} />} aria-label={`Add ${title}`} disabled={busy} onClick={onAdd}>Add</Button>
      </div>
    </article>
  );
}
