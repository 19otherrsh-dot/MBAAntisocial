'use client';

import { useState } from 'react';
import { toDateTimeLocalValue } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { Practice } from './[id]/page';

export default function ChangeDialog({ data, onClose, onChanged }: { data: Practice; onClose: () => void; onChanged: (data: Practice) => void }) {
  const [startsAt, setStartsAt] = useState(toDateTimeLocalValue(new Date(data.startsAt)));
  const [place, setPlace] = useState(data.place ?? '');
  const save = useAction(async () => onChanged(await api.patch<Practice>(`/api/practice/${data._id}`, { action: 'change', change: { startsAt: new Date(startsAt).toISOString(), place } })));
  return (
    <Dialog open onClose={onClose} title="Change the time or place" description="Everyone who joined is told." footer={<><Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button><Button onClick={() => save.run()} loading={save.pending} disabled={!startsAt || place.trim().length < 3}>Save</Button></>}>
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Starts" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
      <Input label="Where" maxLength={300} value={place} onChange={(event) => setPlace(event.target.value)} />
    </Dialog>
  );
}
