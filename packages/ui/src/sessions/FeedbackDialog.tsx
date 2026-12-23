'use client';

import { useState } from 'react';
import { rubricFor } from '@campus/core/constants';
import Button from '../Button';
import Dialog from '../Dialog';
import { Banner, RatingInput } from '../Display';
import { Textarea } from '../Field';
import { api } from '../client/api';
import { useAction } from '../client/hooks';
import type { Slot } from './types';
import styles from './sessions.module.css';

const MIN_COMMENT = 10;

/** A chat is asked about differently from a performance. */
const wordsFor = (isMentor: boolean, chat: boolean, name: string) => ({
  title: isMentor && !chat ? `How did ${name} do?` : `How was ${chat ? 'talking to ' : ''}${name}?`,
  description: isMentor
    ? 'They will see this in full. Say the thing you would want said to you.'
    : 'Your mentor sees this. Being polite instead of specific helps nobody.',
  question: chat ? (isMentor ? 'What should they do next?' : 'What did you take away from it?') : 'What should they actually do differently?',
  placeholder: chat ? 'One thing worth remembering from this conversation.' : 'One thing that worked, one thing to fix. Specifics beat encouragement.',
});

/** The rubric form. Which questions appear depends on the session and the side, matching what the server enforces. */
export default function FeedbackDialog({ slot, onClose, onSent }: { slot: Slot; onClose: () => void; onSent: () => void }) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comments, setComments] = useState('');
  const [touched, setTouched] = useState(false);
  const isMentor = slot.viewerRole === 'mentor';
  const rubric = rubricFor(slot.sessionType, isMentor ? 'mentor' : 'mentee');
  const words = wordsFor(isMentor, slot.sessionType === 'career_chat' || slot.sessionType === 'check_in', (isMentor ? slot.bookedBy?.name : slot.mentor.name) ?? 'the session');

  const missing = rubric.filter((criterion) => scores[criterion.key] === undefined);
  const tooShort = comments.trim().length < MIN_COMMENT;
  const ready = missing.length === 0 && !tooShort;
  const send = useAction(async () => {
    await api.post(`/api/sessions/${slot._id}/feedback`, { scores, comments: comments.trim() });
    onSent();
  });

  return (
    <Dialog
      open onClose={onClose} title={words.title} description={words.description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={send.pending}>Not now</Button>
          <Button onClick={() => { setTouched(true); if (ready) void send.run(); }} loading={send.pending} disabled={touched && !ready}>Submit feedback</Button>
        </>
      }
    >
      {send.error && <Banner variant="danger">{send.error}</Banner>}
      <div className={styles.rubric}>
        {rubric.map(({ key, label, help }) => (
          <div key={key} className={styles.criterion}>
            <div>
              <div className={styles.criterionName}>{label}</div>
              <p className={styles.criterionHelp} id={`help-${key}`}>{help}</p>
            </div>
            <RatingInput label={label} describedBy={`help-${key}`} value={scores[key] ?? null} onChange={(value) => setScores((current) => ({ ...current, [key]: value }))} />
          </div>
        ))}
      </div>
      <Textarea
        label={words.question} placeholder={words.placeholder} value={comments} onChange={(event) => setComments(event.target.value)}
        maxLength={2000} showCount rows={5} error={touched && tooShort ? `Write at least ${MIN_COMMENT} characters.` : undefined}
      />
      {touched && missing.length > 0 && <Banner variant="warning">Still to rate: {missing.map((criterion) => criterion.label).join(', ')}.</Banner>}
    </Dialog>
  );
}
