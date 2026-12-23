'use client';

import { useState } from 'react';
import type { BoardOpening } from '@campus/core/referrals/service';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Select, Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { UploadCv, useCvs } from './Cvs';

export default function AskDialog({ opening, onClose, onAsked }: { opening: BoardOpening; onClose: () => void; onAsked: () => void }) {
  const { data, mutate } = useCvs();
  const [picked, setPicked] = useState('');
  const [note, setNote] = useState('');
  const cvs = data?.cvs ?? [];
  const cv = picked || cvs[0]?._id || '';
  const ask = useAction(async () => {
    await api.post('/api/referrals', { opening: opening._id, cv, note });
    onAsked();
  });
  return (
    <Dialog
      open onClose={onClose} title="Ask for a referral" description={`${opening.title} at ${opening.company}, through ${opening.author.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={ask.pending}>Cancel</Button>
          <Button onClick={() => ask.run()} loading={ask.pending} disabled={!cv || note.trim().length < 40}>Send request</Button>
        </>
      }
    >
      {ask.error && Object.keys(ask.fieldErrors).length === 0 && <Banner variant="danger">{ask.error}</Banner>}
      <Textarea
        label="Why are you right for this?" rows={5} maxLength={1000} showCount value={note} onChange={(event) => setNote(event.target.value)} error={ask.fieldErrors.note}
        hint="They are putting their name to it. Two or three facts beat enthusiasm."
      />
      {!data ? <div className="skeleton" style={{ height: 60 }} /> : cvs.length > 0 && (
        <Select label="CV to send" value={cv} onChange={(event) => setPicked(event.target.value)} options={cvs.map((entry) => ({ value: entry._id, label: entry.name }))} error={ask.fieldErrors.cv} />
      )}
      {data && cvs.length < 3 && <UploadCv variant="secondary" onUploaded={(added) => { mutate((current) => ({ cvs: [added, ...current.cvs] })); setPicked(added._id); }} />}
      <p className="dim" style={{ fontSize: 'var(--t-xs)' }}>{opening.author.name} can open your CV until this request is over.</p>
    </Dialog>
  );
}
