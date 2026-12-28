'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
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
  const { title, description, confirm } = DECISIONS[decision];
  // A suspension without a reason could not be looked at again.
  const needsReason = decision === 'suspend_user';
  const settle = useAction(async () => {
    await api.patch('/api/reports', { reportId, resolution: decision, note: note.trim() });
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
      <Textarea
        label={needsReason ? 'Reason' : 'Note for the record'}
        placeholder="Why you decided this. Other moderators can read it."
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={1000}
        rows={3}
        optional={!needsReason}
      />
    </Dialog>
  );
}
