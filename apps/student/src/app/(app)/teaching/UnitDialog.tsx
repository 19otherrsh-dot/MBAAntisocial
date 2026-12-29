'use client';

import { useState } from 'react';
import { EVERY_PORTAL, type PortalId } from '@campus/core/portals';
import type { UnitInput } from '@campus/core/lessons/write';
import { cn } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import { useAction } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';
import styles from '../app.module.css';
import own from './teaching.module.css';

/** What a unit is called, and who it is for. */
export default function UnitDialog({ unit, onSave, onClose }: { unit?: UnitInput; onSave: (unit: UnitInput) => Promise<void>; onClose: () => void }) {
  const { me } = useMe();
  const [form, setForm] = useState<UnitInput>(unit ?? { title: '', about: '', portals: [] });
  const save = useAction(() => onSave(form));
  const offered = EVERY_PORTAL.filter(({ id }) => !me || me.portals.includes(id));
  const toggle = (id: PortalId) => setForm((current) => ({ ...current, portals: current.portals.includes(id) ? current.portals.filter((each) => each !== id) : [...current.portals, id] }));
  return (
    <Dialog
      open onClose={onClose} title={unit ? 'Change this unit' : 'New unit'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} disabled={!form.title.trim()} onClick={() => void save.run()}>{unit ? 'Save' : 'Create it'}</Button></>}
    >
      <div className="stack gap-4">
        {save.error && <Banner variant="danger">{save.error}</Banner>}
        <Input label="Name" autoFocus maxLength={60} placeholder="Before your first interview" value={form.title} error={save.fieldErrors.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <Input label="What it is about" optional maxLength={100} placeholder="How placements work here" value={form.about} onChange={(event) => setForm({ ...form, about: event.target.value })} />
        {offered.length > 1 && (
          <fieldset className={own.fields}>
            <legend>Who it is for</legend>
            <div className={styles.checkGrid}>
              {offered.map(({ id, name }) => <button key={id} type="button" aria-pressed={form.portals.includes(id)} className={cn(styles.checkTile, form.portals.includes(id) && styles.checkTileActive)} onClick={() => toggle(id)}>{name}</button>)}
            </div>
            <p className={styles.settingsHint}>{form.portals.length === 0 ? 'Everyone. Pick fields to show it to those only.' : 'Only students in these fields see it.'}</p>
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
