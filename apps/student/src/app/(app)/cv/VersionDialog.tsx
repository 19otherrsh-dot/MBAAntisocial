'use client';

import { useState } from 'react';
import { ROLE_TRACK_META, type RoleTrack } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { CvData, CvVersion } from './useCv';
import { offered, usePortal } from '@/lib/client/portal';

type Saved = Pick<CvData, 'content' | 'revision' | 'versions'>;
/** The kinds of work a version can be for. */
export const useTrackOptions = (chosen?: string | null) => [{ value: '', label: 'Any' }, ...offered(usePortal().tracks, ROLE_TRACK_META, (chosen || undefined) as RoleTrack | undefined)];

export default function VersionDialog({ versions, onClose, onAdded }: { versions: CvVersion[]; onClose: () => void; onAdded: (saved: Saved) => void }) {
  const portal = usePortal();
  const [name, setName] = useState('');
  const [track, setTrack] = useState('');
  const trackOptions = useTrackOptions();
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
      <Input label="Name" placeholder={ROLE_TRACK_META[portal.tracks[0]].label} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} error={add.fieldErrors.name} autoFocus />
      <Select label="For which roles" value={track} onChange={(event) => setTrack(event.target.value)} options={trackOptions} />
      <Select label="Start from" value={from} onChange={(event) => setFrom(event.target.value)} options={versions.map((version) => ({ value: version._id, label: version.name }))} />
    </Dialog>
  );
}
