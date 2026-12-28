'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import MessageToAuthor from '@campus/ui/moderation/MessageToAuthor';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { Resolution } from '@campus/core/models/Report';
import { DECISIONS } from './words';

interface DecideDialogProps {
  reportId: string;
  decision: Resolution;
  onClose: () => void;
  onDone: () => void;
}

export default function DecideDialog({ reportId, decision, onClose, onDone }: DecideDialogProps) {
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const { title, description, confirm } = DECISIONS[decision];
  // A suspension without a reason could not be looked at again.
  const needsReason = decision === 'suspend_user';
  const settle = useAction(async () => {
    await api.patch('/api/reports', { reportId, resolution: decision, note: note.trim(), message: message.trim() });
    onDone();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={settle.pending}>Cancel</Button>
          <Button variant={decision === 'dismiss' ? 'primary' : 'danger'} onClick={() => settle.run()} loading={settle.pending} disabled={needsReason && !note.trim()}>{confirm}</Button>
        </>
      }
    >
      {settle.error && <Banner variant="danger">{settle.error}</Banner>}
      {decision === 'hide_content' && <MessageToAuthor value={message} onChange={setMessage} />}
      <Textarea
        label={needsReason ? 'Reason' : 'Note for the record'}
        hint="Only other moderators can read this."
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={1000}
        rows={3}
        optional={!needsReason}
      />
    </Dialog>
  );
}
