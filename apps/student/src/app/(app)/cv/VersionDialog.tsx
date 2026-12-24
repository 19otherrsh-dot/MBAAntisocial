'use client';

import { useState } from 'react';
import { ROLE_TRACKS, ROLE_TRACK_META, type RoleTrack } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { CvData, CvVersion } from './useCv';

type Saved = Pick<CvData, 'content' | 'revision' | 'versions'>;
export const TRACK_OPTIONS = [{ value: '', label: 'Any' }, ...ROLE_TRACKS.map((value) => ({ value, label: ROLE_TRACK_META[value].label }))];

export default function VersionDialog({ versions, onClose, onAdded }: { versions: CvVersion[]; onClose: () => void; onAdded: (saved: Saved) => void }) {
  const [name, setName] = useState('');
  const [track, setTrack] = useState('');
  const [from, setFrom] = useState(versions[0]._id);
  const add = useAction(async () => {
    const start = versions.find((version) => version._id === from);
    onAdded(await api.post<Saved>('/api/cv/versions', { name, track: (track || null) as RoleTrack | null, headline: '', leftOut: start?.leftOut ?? [] }));
  });
  return (
    <Dialog
      open onClose={onClose} title="New version" description="It starts as a copy. Then untick what this kind of job does not need."
      footer={<><Button variant="ghost" onClick={onClose} disabled={add.pending}>Cancel</Button><Button onClick={() => add.run()} loading={add.pending} disabled={name.trim().length < 2}>Make it</Button></>}
    >
      {add.error && Object.keys(add.fieldErrors).length === 0 && <Banner variant="danger">{add.error}</Banner>}
      <Input label="Name" placeholder="Consulting" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} error={add.fieldErrors.name} autoFocus />
      <Select label="For which roles" value={track} onChange={(event) => setTrack(event.target.value)} options={TRACK_OPTIONS} />
      <Select label="Start from" value={from} onChange={(event) => setFrom(event.target.value)} options={versions.map((version) => ({ value: version._id, label: version.name }))} />
    </Dialog>
  );
}
