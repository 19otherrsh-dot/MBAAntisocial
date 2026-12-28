'use client';

import { useState } from 'react';
import type { CardsOverview } from '@campus/core/cards/service';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';

const NEW = 'new';

/** Turns a question a panel asked into a card, with the student's own answer on the back. */
export default function FlashcardDialog({ question, hint, onClose }: { question: string; hint: string; onClose: () => void }) {
  const toast = useToast();
  const { data, error } = useApiQuery<CardsOverview>('/api/cards');
  const decks = data?.decks.filter((deck) => deck.own) ?? [];
  const [picked, setPicked] = useState('');
  const [front, setFront] = useState(question.slice(0, 500));
  const [back, setBack] = useState(hint.slice(0, 1500));
  const deck = picked || decks[0]?._id || NEW;
  const save = useAction(async () => {
    const id = deck === NEW ? (await api.post<{ id: string }>('/api/cards/decks', { title: 'Interview questions' })).id : deck;
    await api.post(`/api/cards/decks/${id}/cards`, { cards: [{ front, back }] });
    toast.success('Card added', 'It is waiting under Flashcards.');
    onClose();
  });
  return (
    <Dialog open onClose={onClose} title="Make a flashcard" footer={<><Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button><Button onClick={() => save.run()} loading={save.pending} disabled={!data || !front.trim() || !back.trim()}>Add card</Button></>}>
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      {/* Which decks there are has to be known before a card can go in one. */}
      {!data && <LoadProblem error={error} />}
      <Textarea label="Question" rows={3} maxLength={500} value={front} onChange={(event) => setFront(event.target.value)} />
      <Textarea label="Your answer" rows={4} maxLength={1500} value={back} onChange={(event) => setBack(event.target.value)} hint="What you would say, in the fewest words that work." />
      <Select label="Deck" value={deck} onChange={(event) => setPicked(event.target.value)} options={[...decks.map((entry) => ({ value: entry._id, label: entry.title })), { value: NEW, label: 'A new deck: Interview questions' }]} />
    </Dialog>
  );
}
