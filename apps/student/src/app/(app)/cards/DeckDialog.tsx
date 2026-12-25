'use client';

import { useState } from 'react';
import { ROLE_TRACK_META, type RoleTrack } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Switch } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { offered, usePortal } from '@/lib/client/portal';

interface Fields {
  title: string;
  about: string;
  track: RoleTrack | null;
  shared: boolean;
}

/** Makes a deck, or changes the one given. */
export default function DeckDialog({ deck, onClose, onSaved }: { deck?: Fields & { _id: string }; onClose: () => void; onSaved: (id: string) => void }) {
  const portal = usePortal();
  const [form, setForm] = useState<Fields>({ title: deck?.title ?? '', about: deck?.about ?? '', track: deck?.track ?? null, shared: deck?.shared ?? false });
  const save = useAction(async () => {
    if (deck) await api.patch(`/api/cards/decks/${deck._id}`, form);
    onSaved(deck ? deck._id : (await api.post<{ id: string }>('/api/cards/decks', form)).id);
  });
  return (
    <Dialog open onClose={onClose} title={deck ? 'Change this deck' : 'New deck'} footer={<><Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button><Button onClick={() => save.run()} loading={save.pending} disabled={form.title.trim().length < 2}>{deck ? 'Save' : 'Make it'}</Button></>}>
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Name" maxLength={80} placeholder="Marketing metrics" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} error={save.fieldErrors.title} autoFocus />
      <Input label="What it covers" optional maxLength={200} value={form.about} onChange={(event) => setForm({ ...form, about: event.target.value })} />
      <Select label="For which roles" value={form.track ?? ''} onChange={(event) => setForm({ ...form, track: (event.target.value || null) as RoleTrack | null })} options={[{ value: '', label: 'Any' }, ...offered(portal.tracks, ROLE_TRACK_META, form.track ?? undefined)]} />
      <Switch label="Share it with your college" hint="Others can study it, with your name on it. Nobody sees how anyone else is doing." checked={form.shared} onChange={(shared) => setForm({ ...form, shared })} />
    </Dialog>
  );
}
