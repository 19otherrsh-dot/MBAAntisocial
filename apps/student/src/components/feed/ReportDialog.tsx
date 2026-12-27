'use client';

import { useState } from 'react';
import { REPORT_REASONS, REPORT_REASON_META, type ReportReason } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Select, Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { ReportTarget } from './types';

export default function ReportDialog({ target, onClose, onDone }: { target: ReportTarget; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [detail, setDetail] = useState('');
  const send = useAction(async () => {
    await api.post('/api/reports', { targetType: target.type, target: target.id, parent: target.parent, reason, detail: detail.trim() });
    onDone();
  });
  return (
    <Dialog
      open onClose={onClose} title="Report this" description="A moderator at the college it was posted from reviews it. You will hear back either way."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={send.pending}>Cancel</Button>
          <Button variant="danger" onClick={() => send.run()} loading={send.pending}>Send report</Button>
        </>
      }
    >
      {send.error && <Banner variant="danger">{send.error}</Banner>}
      <Select label="What is wrong with it?" value={reason} onChange={(event) => setReason(event.target.value as ReportReason)} options={REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_META[value].label }))} />
      <Textarea label="Anything else we should know?" placeholder="Context helps a moderator make the right call." value={detail} onChange={(event) => setDetail(event.target.value)} maxLength={1000} rows={3} optional />
    </Dialog>
  );
}
