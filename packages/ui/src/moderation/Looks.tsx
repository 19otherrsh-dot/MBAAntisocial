'use client';

import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import type { Look } from '@campus/core/moderation/hidings';
import { timeAgo } from '@campus/core/utils';
import Button from '../Button';
import Dialog from '../Dialog';
import { Banner } from '../Display';
import LoadProblem from '../LoadProblem';
import { useToast } from '../Toast';
import { api } from '../client/api';
import { useAction, useApiQuery } from '../client/hooks';
import { useButtonAction } from '../client/useButtonAction';
import MessageToAuthor from './MessageToAuthor';
import styles from './moderation.module.css';

/** People who asked for a second look at something hidden. Nothing at all when nobody has. */
export default function Looks() {
  const { data, error, mutate } = useApiQuery<{ looks: Look[] }>('/api/looks');
  const toast = useToast();
  const [keeping, setKeeping] = useState<Look | null>(null);
  const settled = (id: string) => mutate(({ looks }) => ({ looks: looks.filter((look) => look.id !== id) }));
  const back = useButtonAction(async ({ id, thing }: Look) => {
    await api.post('/api/looks', { id, putBack: true });
    toast.success('Put back', `Whoever wrote the ${thing} has been told.`);
    settled(id);
  });
  if (!data) return <LoadProblem error={error} />;
  if (data.looks.length === 0) return null;
  return (
    <section className={styles.looks} aria-labelledby="looks">
      <h3 id="looks" className={styles.heading}>Asked for a second look</h3>
      {data.looks.map((look) => (
        <article key={look.id} className={styles.card} aria-label={`A second look at a ${look.thing}`}>
          <p className={styles.hint}>
            {look.author ? `A ${look.thing} by ${look.author}` : `A ${look.thing}, written without a name`}, hidden by {look.yours ? 'you' : look.hiddenBy} {timeAgo(look.hiddenAt)}. {look.reason}.
          </p>
          <p className={styles.words}>{look.text}</p>
          <div className={styles.why}><strong>Why they think it should be put back</strong>{look.why}</div>
          {look.yours && <p className={styles.hint}>You hid this yourself. If someone else can look at it, leave it for them.</p>}
          <div className={styles.actions}>
            <Button size="sm" icon={<Undo2 size={14} />} disabled={back.pending} onClick={() => back.run(look)}>Put it back</Button>
            <Button size="sm" variant="secondary" disabled={back.pending} onClick={() => setKeeping(look)}>Keep it hidden</Button>
          </div>
        </article>
      ))}
      {keeping && <KeepDialog look={keeping} onClose={() => setKeeping(null)} onDone={() => { settled(keeping.id); setKeeping(null); toast.success('Answered', 'They have been told.'); }} />}
    </section>
  );
}

function KeepDialog({ look, onClose, onDone }: { look: Look; onClose: () => void; onDone: () => void }) {
  const [message, setMessage] = useState('');
  const keep = useAction(async () => {
    await api.post('/api/looks', { id: look.id, putBack: false, message: message.trim() });
    onDone();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Keep it hidden?"
      description="They are told that someone looked again. They cannot ask a second time."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={keep.pending}>Cancel</Button>
          <Button onClick={() => keep.run()} loading={keep.pending}>Keep it hidden</Button>
        </>
      }
    >
      {keep.error && <Banner variant="danger">{keep.error}</Banner>}
      <MessageToAuthor value={message} onChange={setMessage} />
    </Dialog>
  );
}
