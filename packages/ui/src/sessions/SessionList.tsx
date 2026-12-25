'use client';

import { useState } from 'react';
import { CANCELLATION_NOTICE_HOURS } from '@campus/core/constants';
import { formatDateTime, toDateTimeLocalValue } from '@campus/core/utils';
import Button from '../Button';
import Dialog from '../Dialog';
import { Banner } from '../Display';
import { Input } from '../Field';
import { useToast } from '../Toast';
import { api, errorMessage } from '../client/api';
import { useAction } from '../client/hooks';
import { useConfirm } from '../useConfirm';
import FeedbackDialog from './FeedbackDialog';
import SlotCard, { type SlotAction } from './SlotCard';
import type { Person, SessionView, Slot } from './types';
import styles from './sessions.module.css';

export type { Slot } from './types';

interface SessionListProps {
  slots: Slot[];
  view: SessionView;
  onChanged: () => void;
  /** Taking an open slot. Only where there are open slots to take. */
  onBook?: (slot: Slot) => void;
  messageHref?: (person: Person) => string;
}

/** Sessions, and everything that can be done to one. The same in both apps. */
export default function SessionList({ slots, view, onChanged, onBook, messageHref }: SessionListProps) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<{ action: SlotAction; slot: Slot } | null>(null);
  const close = () => setOpen(null);
  const done = (message: string) => {
    close();
    toast.success(message);
    onChanged();
  };

  const run = async (slot: Slot, work: () => Promise<unknown>, message: string) => {
    setBusy(slot._id);
    try {
      await work();
      done(message);
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };
  const patch = (slot: Slot, body: Record<string, unknown>) => () => api.patch(`/api/sessions/${slot._id}`, body);

  const ACTIONS: Record<SlotAction, (slot: Slot) => unknown> = {
    book: (slot) => onBook?.(slot),
    move: (slot) => setOpen({ action: 'move', slot }),
    link: (slot) => setOpen({ action: 'link', slot }),
    feedback: (slot) => setOpen({ action: 'feedback', slot }),
    complete: (slot) => run(slot, patch(slot, { action: 'complete', noShow: false }), 'Session closed out'),
    async noShow(slot) {
      const sure = await confirm({ title: 'Record a no-show?', body: 'This appears on their profile. Use it when someone simply did not turn up.', confirmLabel: 'Record no-show', destructive: true });
      if (sure) await run(slot, patch(slot, { action: 'complete', noShow: true }), 'Recorded as a no-show');
    },
    async cancel(slot) {
      const hours = (new Date(slot.startAt).getTime() - Date.now()) / 3_600_000;
      const returns = slot.viewerRole === 'mentee' && slot.origin === 'published';
      const sure = await confirm({
        title: 'Cancel this session?',
        body: returns ? 'The slot goes back into the pool for someone else.' : slot.viewerRole === 'mentor' ? 'The time is withdrawn and whoever booked it is told.' : `${slot.mentor.name} is told, and gets the time back.`,
        warning: hours > 0 && hours < CANCELLATION_NOTICE_HOURS ? `This is inside the ${CANCELLATION_NOTICE_HOURS}-hour notice window, so it is recorded as a late cancellation.` : undefined,
        confirmLabel: 'Cancel session', cancelLabel: 'Keep it', destructive: true,
      });
      if (sure) await run(slot, patch(slot, { action: 'cancel', reason: '' }), 'Session cancelled');
    },
    async withdraw(slot) {
      const sure = await confirm({ title: 'Withdraw this slot?', body: 'Nobody has booked it, so it just disappears from the list.', confirmLabel: 'Withdraw', destructive: true });
      if (sure) await run(slot, () => api.delete(`/api/sessions/${slot._id}`), 'Slot withdrawn');
    },
  };

  return (
    <>
      <div className={styles.list}>
        {slots.map((slot) => (
          <SlotCard key={slot._id} slot={slot} view={view} busy={busy === slot._id} messageHref={messageHref} onBlocked={onChanged} onAction={(action, target) => void ACTIONS[action](target)} />
        ))}
      </div>
      {open?.action === 'feedback' && <FeedbackDialog slot={open.slot} onClose={close} onSent={() => done('Feedback sent')} />}
      {open?.action === 'move' && <MoveDialog slot={open.slot} onClose={close} onDone={() => done('Session moved')} />}
      {open?.action === 'link' && <LinkDialog slot={open.slot} onClose={close} onDone={() => done('Link saved')} />}
      {dialog}
    </>
  );
}

interface EditProps {
  slot: Slot;
  onClose: () => void;
  onDone: () => void;
}

function MoveDialog({ slot, onClose, onDone }: EditProps) {
  const [value, setValue] = useState(() => toDateTimeLocalValue(new Date(slot.startAt)));
  const move = useAction(async () => {
    const start = new Date(value);
    const length = new Date(slot.endAt).getTime() - new Date(slot.startAt).getTime();
    await api.patch(`/api/sessions/${slot._id}`, { action: 'reschedule', startAt: start.toISOString(), endAt: new Date(start.getTime() + length).toISOString() });
    onDone();
  });
  return (
    <Dialog
      open onClose={onClose} title="Move this session"
      description={slot.bookedBy ? `${slot.bookedBy.name} will be notified of the new time.` : 'Nobody has booked this yet, so nobody needs telling.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={move.pending}>Keep it</Button>
          <Button onClick={() => move.run()} loading={move.pending} disabled={!value}>Move session</Button>
        </>
      }
    >
      {move.error && <Banner variant="danger">{move.fieldErrors.startAt ?? move.error}</Banner>}
      <p className="muted" style={{ fontSize: 'var(--t-sm)' }}>Currently {formatDateTime(slot.startAt)}. Length stays the same.</p>
      <Input label="New start time" type="datetime-local" value={value} onChange={(event) => setValue(event.target.value)} />
    </Dialog>
  );
}

function LinkDialog({ slot, onClose, onDone }: EditProps) {
  const [link, setLink] = useState(slot.meetingLink);
  const save = useAction(async () => {
    await api.patch(`/api/sessions/${slot._id}`, { action: 'link', meetingLink: link.trim() });
    onDone();
  });
  return (
    <Dialog
      open onClose={onClose} title="Where to meet" description={slot.bookedBy ? `${slot.bookedBy.name} is sent the link.` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.pending}>Not now</Button>
          <Button onClick={() => save.run()} loading={save.pending} disabled={!link.trim()}>Save link</Button>
        </>
      }
    >
      {save.error && !save.fieldErrors.meetingLink && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Meeting link" type="url" placeholder="https://meet.google.com/…" value={link} onChange={(event) => setLink(event.target.value)} error={save.fieldErrors.meetingLink} />
    </Dialog>
  );
}
