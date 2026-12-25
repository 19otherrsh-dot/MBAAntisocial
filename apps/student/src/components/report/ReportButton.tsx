'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import type { ReportTarget } from '@campus/core/models/Report';
import { REPORT_REASONS, REPORT_REASON_META, type ReportReason } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';

/** Sends something to the college's moderators. */
export default function ReportButton({ type, target, excerpt, what, note }: { type: ReportTarget; target?: string; /** The words themselves, when they are kept nowhere. */ excerpt?: string; /** "this deck" */ what: string; note?: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [detail, setDetail] = useState('');
  const send = useAction(async () => {
    await api.post('/api/reports', { targetType: type, target, excerpt, reason, detail });
    toast.success('Reported', 'A moderator will look at it.');
    setOpen(false);
  });
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Flag size={13} />} aria-label={`Report ${what}`} onClick={() => setOpen(true)} />
      {open && (
        <Dialog
          open onClose={() => setOpen(false)} title={`Report ${what}`} description={note ?? 'Only moderators see who reported it.'}
          footer={<><Button variant="ghost" onClick={() => setOpen(false)} disabled={send.pending}>Cancel</Button><Button onClick={() => send.run()} loading={send.pending}>Report</Button></>}
        >
          {send.error && <Banner variant="danger">{send.error}</Banner>}
          <Select label="What is wrong with it" value={reason} onChange={(event) => setReason(event.target.value as ReportReason)} options={REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_META[value].label }))} />
          <Textarea label="Anything to add" optional rows={3} maxLength={1000} value={detail} onChange={(event) => setDetail(event.target.value)} />
        </Dialog>
      )}
    </>
  );
}
