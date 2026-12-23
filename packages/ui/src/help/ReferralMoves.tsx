'use client';

import { useState } from 'react';
import type { ReferralSide, ReferralStatus } from '@campus/core/referrals/states';
import Button from '../Button';
import Dialog from '../Dialog';
import { Banner } from '../Display';
import { Textarea } from '../Field';
import { useToast } from '../Toast';
import { api } from '../client/api';
import { useAction } from '../client/hooks';

/** What moving to each step is called, by who is moving it. */
const LABELS: Record<ReferralSide, Partial<Record<ReferralStatus, string>>> = {
  author: { accepted: 'I will refer them', declined: 'Not this time', referred: 'I have referred them', interviewing: 'They are interviewing', offer: 'They got an offer', not_selected: 'Not selected' },
  student: { withdrawn: 'Withdraw', interviewing: 'I have an interview', offer: 'I got an offer', not_selected: 'Not selected' },
};
const FORWARD: readonly ReferralStatus[] = ['accepted', 'referred'];

/** The next steps for one request, each with room for a word to the other person. */
export default function ReferralMoves({ id, side, next, other, onDone }: { id: string; side: ReferralSide; next: ReferralStatus[]; other: string; onDone: () => void }) {
  const toast = useToast();
  const [to, setTo] = useState<ReferralStatus | null>(null);
  const [note, setNote] = useState('');
  const close = () => { setTo(null); setNote(''); };
  const move = useAction(async () => {
    await api.patch(`/api/referrals/requests/${id}`, { status: to, note: note.trim() });
    close();
    toast.success('Updated', `${other} has been told.`);
    onDone();
  });
  if (next.length === 0) return null;
  return (
    <div className="row gap-2 wrap">
      {next.map((status) => <Button key={status} size="sm" variant={FORWARD.includes(status) ? 'primary' : 'secondary'} onClick={() => setTo(status)}>{LABELS[side][status] ?? status}</Button>)}
      {to && (
        <Dialog
          open onClose={close} title={LABELS[side][to] ?? to} description={`${other} is told straight away.`}
          footer={<><Button variant="ghost" onClick={close} disabled={move.pending}>Go back</Button><Button onClick={() => move.run()} loading={move.pending}>Confirm</Button></>}
        >
          {move.error && <Banner variant="danger">{move.error}</Banner>}
          <Textarea label="A word with it" optional rows={3} maxLength={500} showCount value={note} onChange={(event) => setNote(event.target.value)} />
        </Dialog>
      )}
    </div>
  );
}
