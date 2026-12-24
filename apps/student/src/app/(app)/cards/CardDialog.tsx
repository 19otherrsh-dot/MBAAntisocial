'use client';

import { useState } from 'react';
import { cardsFrom } from '@campus/core/cards/lines';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Segmented } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';

const WAYS = [{ value: 'one', label: 'One card' }, { value: 'many', label: 'Paste many' }] as const;

/** Adds cards to a deck, or changes the one given. */
export default function CardDialog({ deck, card, onClose, onSaved }: { deck: string; card?: { _id: string; front: string; back: string }; onClose: () => void; onSaved: (added: number) => void }) {
  const [way, setWay] = useState<(typeof WAYS)[number]['value']>('one');
  const [front, setFront] = useState(card?.front ?? '');
  const [back, setBack] = useState(card?.back ?? '');
  const [text, setText] = useState('');
  const pasted = cardsFrom(text);
  const save = useAction(async () => {
    if (card) await api.patch(`/api/cards/decks/${deck}/cards/${card._id}`, { front, back });
    else await api.post(`/api/cards/decks/${deck}/cards`, { cards: way === 'one' ? [{ front, back }] : pasted.cards });
    onSaved(card ? 0 : way === 'one' ? 1 : pasted.cards.length);
  });
  const ready = way === 'one' ? front.trim() && back.trim() : pasted.cards.length > 0 && pasted.cards.length <= 100;
  return (
    <Dialog open onClose={onClose} title={card ? 'Change this card' : 'Add cards'} footer={<><Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button><Button onClick={() => save.run()} loading={save.pending} disabled={!ready}>{card ? 'Save' : way === 'one' ? 'Add card' : `Add ${pluralise(pasted.cards.length, 'card')}`}</Button></>}>
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      {!card && <Segmented ariaLabel="How to add" options={WAYS} value={way} onChange={setWay} />}
      {way === 'one' ? (
        <>
          <Textarea label="Question" rows={2} maxLength={500} value={front} onChange={(event) => setFront(event.target.value)} hint="One idea to a card. Short ones stick." autoFocus />
          <Textarea label="Answer" rows={4} maxLength={1500} value={back} onChange={(event) => setBack(event.target.value)} />
        </>
      ) : (
        <Textarea
          label="One card to a line" rows={8} value={text} onChange={(event) => setText(event.target.value)} placeholder={'What is CAGR? :: The steady yearly rate that gets from the first figure to the last'}
          hint="Question, then ::, then the answer. Two columns copied from a spreadsheet work as well."
          error={pasted.cards.length > 100 ? 'Add up to 100 at a time.' : pasted.skipped > 0 ? `${pluralise(pasted.skipped, 'line')} without an answer will be left out.` : undefined}
        />
      )}
    </Dialog>
  );
}
