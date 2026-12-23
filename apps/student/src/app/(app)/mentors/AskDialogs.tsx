'use client';

import { useState } from 'react';
import { CANCELLATION_NOTICE_HOURS } from '@campus/core/constants';
import type { MentorCard } from '@campus/core/mentoring/find';
import { PROGRAMME_MONTHS } from '@campus/core/mentoring/formats';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import TimePicker from '@campus/ui/help/TimePicker';

export function ChatDialog({ mentor, onClose, onBooked }: { mentor: MentorCard; onClose: () => void; onBooked: () => void }) {
  const [at, setAt] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [attempt, setAttempt] = useState(0);
  const book = useAction(async () => {
    try {
      await api.post(`/api/mentors/${mentor._id}`, { ask: 'chat', startAt: at, note });
      onBooked();
    } catch (error) {
      // Most often someone else took it, so look again at what is left.
      setAt(null);
      setAttempt((count) => count + 1);
      throw error;
    }
  });
  return (
    <Dialog
      open onClose={onClose} title={`Fifteen minutes with ${mentor.name}`} description={mentor.headline}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={book.pending}>Cancel</Button>
          <Button onClick={() => book.run()} loading={book.pending} disabled={!at || note.trim().length < 10}>Book it</Button>
        </>
      }
    >
      {book.error && !book.fieldErrors.note && <Banner variant="danger">{book.error}</Banner>}
      <TimePicker key={attempt} from={`/api/mentors/${mentor._id}`} value={at} onChange={setAt} />
      <Textarea
        label="What do you want to talk about?" rows={3} maxLength={500} showCount value={note} onChange={(event) => setNote(event.target.value)} error={book.fieldErrors.note}
        placeholder="I am choosing between product and consulting. How did you decide?" hint="A specific question gets a much better answer. Only they see this."
      />
      <p className="dim" style={{ fontSize: 'var(--t-xs)' }}>If you cannot make it, cancel at least {CANCELLATION_NOTICE_HOURS} hours before so someone else can have the time.</p>
    </Dialog>
  );
}

export function ProgrammeDialog({ mentor, onClose, onAsked }: { mentor: MentorCard; onClose: () => void; onAsked: (id: string) => void }) {
  const [message, setMessage] = useState('');
  const [goals, setGoals] = useState(['', '', '']);
  const [months, setMonths] = useState('3');
  const filled = goals.map((goal) => goal.trim()).filter(Boolean);
  const ask = useAction(async () => {
    const { id } = await api.post<{ id: string }>(`/api/mentors/${mentor._id}`, { ask: 'programme', message, goals: filled, months: Number(months) });
    onAsked(id);
  });
  return (
    <Dialog
      open onClose={onClose} title={`Ask ${mentor.name} to mentor you`} description="They say yes or no. Then you book check-ins, and each say how it went at the end."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={ask.pending}>Cancel</Button>
          <Button onClick={() => ask.run()} loading={ask.pending} disabled={message.trim().length < 40 || filled.length === 0}>Send request</Button>
        </>
      }
    >
      {ask.error && Object.keys(ask.fieldErrors).length === 0 && <Banner variant="danger">{ask.error}</Banner>}
      <Textarea
        label="Why them, and what do you hope to get out of it?" rows={4} maxLength={1000} showCount value={message} onChange={(event) => setMessage(event.target.value)} error={ask.fieldErrors.message}
        hint="At least a sentence or two."
      />
      {goals.map((goal, index) => (
        <Input
          key={index} label={index === 0 ? 'First goal' : index === 1 ? 'Second goal' : 'Third goal'} optional={index > 0} maxLength={200} value={goal}
          placeholder={index === 0 ? 'Land a product internship by March' : undefined} error={ask.fieldErrors[`goals.${index}`]}
          onChange={(event) => setGoals(goals.map((entry, i) => (i === index ? event.target.value : entry)))}
        />
      ))}
      <Select label="For how long" value={months} onChange={(event) => setMonths(event.target.value)} options={PROGRAMME_MONTHS.map((value) => ({ value: String(value), label: pluralise(value, 'month') }))} />
    </Dialog>
  );
}
