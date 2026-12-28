'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import type { DeckPage } from '@campus/core/cards/service';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import ReportButton from '@/components/report/ReportButton';
import styles from '../../app.module.css';
import CardDialog from '../CardDialog';
import DeckDialog from '../DeckDialog';
import own from '../cards.module.css';

export default function DeckView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data, loading, error, refetch } = useApiQuery<DeckPage>(`/api/cards/decks/${id}`);
  const [open, setOpen] = useState<'deck' | 'add' | DeckPage['cards'][number] | null>(null);
  if (error && loading) return <LoadProblem error={error} />;
  if (error) return <EmptyState title="That deck does not exist" body="Its owner may have stopped sharing it." action={<ButtonLink href="/cards">See your decks</ButtonLink>} />;
  if (!data) return <div className="skeleton" style={{ height: 400 }} />;
  const attempt = (work: Promise<unknown>, then: () => void) => work.then(then, (caught) => toast.error('That did not work', errorMessage(caught)));
  const done = () => { setOpen(null); refetch(); };
  const removeDeck = async () => {
    if (await confirm({ title: `Delete ${data.title}?`, body: data.shared ? 'It goes for everyone studying it, with their progress.' : 'Its cards and your progress go with it.', confirmLabel: 'Delete', destructive: true })) await attempt(api.delete(`/api/cards/decks/${id}`), () => router.push('/cards'));
  };
  const removeCard = async (card: string) => {
    if (await confirm({ title: 'Delete this card?', confirmLabel: 'Delete', destructive: true })) await attempt(api.delete(`/api/cards/decks/${id}/cards/${card}`), refetch);
  };
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/cards" className={styles.panelLink}><ArrowLeft size={13} /> Flashcards</Link>
          <h2 className={styles.pageTitle}>{data.title}</h2>
          <p className={styles.pageSubtitle}>{[data.about, pluralise(data.cards.length, 'card'), data.own ? (data.shared ? 'shared with your college' : 'only you') : `by ${data.by}`].filter(Boolean).join('. ')}</p>
        </div>
        <div className="row gap-2 wrap">
          {data.own ? (
            <>
              <Button variant="ghost" icon={<Trash2 size={15} />} onClick={removeDeck}>Delete</Button>
              <Button variant="secondary" icon={<Pencil size={15} />} onClick={() => setOpen('deck')}>Change</Button>
              <Button variant="secondary" icon={<Plus size={15} />} onClick={() => setOpen('add')}>Add cards</Button>
            </>
          ) : (
            <>
              <ReportButton type="deck" target={id} what="this deck" />
              {data.studying ? <Button variant="ghost" onClick={() => attempt(api.delete(`/api/cards/decks/${id}/study`), refetch)}>Stop studying</Button> : <Button onClick={() => attempt(api.post(`/api/cards/decks/${id}/study`), refetch)}>Add to my decks</Button>}
            </>
          )}
          {data.studying && data.cards.length > 0 && <ButtonLink href={`/cards/study?deck=${id}`}>Study</ButtonLink>}
        </div>
      </div>
      {data.hidden && <Banner variant="warning">A moderator has stopped this deck being shared. You can still study it.</Banner>}
      {data.cards.length === 0 ? <EmptyState title="No cards yet" body="Write one, or paste a whole list." action={data.own && <Button onClick={() => setOpen('add')}>Add cards</Button>} /> : (
        <ul className={own.list} aria-label="Cards">
          {data.cards.map((card) => (
            <li key={card._id} className={own.row}>
              <div className={own.words}><strong>{card.front}</strong><span>{card.back}</span></div>
              {data.own && (
                <div className="row">
                  <Button size="sm" variant="ghost" icon={<Pencil size={14} />} aria-label={`Change: ${card.front}`} onClick={() => setOpen(card)} />
                  <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} aria-label={`Delete: ${card.front}`} onClick={() => removeCard(card._id)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {open === 'deck' && <DeckDialog deck={data} onClose={() => setOpen(null)} onSaved={done} />}
      {open === 'add' && <CardDialog deck={id} onClose={() => setOpen(null)} onSaved={(added) => { toast.success(`Added ${pluralise(added, 'card')}`); done(); }} />}
      {open !== null && typeof open === 'object' && <CardDialog deck={id} card={open} onClose={() => setOpen(null)} onSaved={done} />}
      {dialog}
    </>
  );
}
