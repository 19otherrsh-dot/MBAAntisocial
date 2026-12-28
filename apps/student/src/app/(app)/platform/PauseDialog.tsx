'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { CollegeRow } from './college-form';

export default function PauseDialog({ college, onClose, onDone }: { college: CollegeRow; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const pause = useAction(async () => {
    await api.patch('/api/platform', { action: 'pause', id: college.id, reason });
    onDone();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Pause ${college.name}?`}
      description="Nobody there can use the apps until you resume it. Nothing is deleted."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pause.pending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => pause.run()} loading={pause.pending} disabled={!reason.trim()}>
            Pause
          </Button>
        </>
      }
    >
      {pause.error && <Banner variant="danger">{pause.error}</Banner>}
      <Textarea label="Reason" placeholder="Kept in the college’s audit log." value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} autoFocus />
    </Dialog>
  );
}
