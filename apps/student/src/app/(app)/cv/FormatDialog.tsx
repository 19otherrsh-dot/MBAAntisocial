'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { CV_SECTIONS, SECTION_META, type CvSection } from '@campus/core/cv/content';
import type { CvFormat } from '@campus/core/cv/format';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Switch, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import styles from './cv.module.css';

/** For the placement office: how every CV from this college looks. */
export default function FormatDialog({ format, onClose, onSaved }: { format: CvFormat; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const used = format.sections.map(({ id }) => id);
  const [rows, setRows] = useState(() => [...format.sections.map((section) => ({ ...section, on: true })), ...CV_SECTIONS.filter((id) => !used.includes(id)).map((id) => ({ id, label: '', on: false }))]);
  const [form, setForm] = useState({ pages: String(format.pages), pointLength: String(format.pointLength), logo: format.logo, notes: format.notes });
  const save = useAction(async () => {
    await api.put('/api/cv/format', { sections: rows.filter((row) => row.on).map(({ id, label }) => ({ id, label })), pages: Number(form.pages), pointLength: Number(form.pointLength), logo: form.logo, notes: form.notes });
    toast.success('Saved', 'New downloads use it at once. PDFs already sent stay as they were.');
    onSaved();
  });
  const change = (id: CvSection, to: Partial<(typeof rows)[number]>) => setRows(rows.map((row) => (row.id === id ? { ...row, ...to } : row)));
  const move = (at: number, step: -1 | 1) => {
    const next = [...rows];
    [next[at], next[at + step]] = [next[at + step], next[at]];
    setRows(next);
  };
  return (
    <Dialog
      open wide onClose={onClose} title="College CV format" description="Every student’s CV is printed this way, in your college’s colour."
      footer={<><Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button><Button onClick={() => save.run()} loading={save.pending} disabled={!rows.some((row) => row.on)}>Save</Button></>}
    >
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <div className={styles.fields}>
        <Select label="Length" value={form.pages} onChange={(event) => setForm({ ...form, pages: event.target.value })} options={[{ value: '1', label: 'One page' }, { value: '2', label: 'Two pages' }]} />
        <Input label="Longest a point may be" inputMode="numeric" value={form.pointLength} onChange={(event) => setForm({ ...form, pointLength: event.target.value.replace(/\D/g, '') })} hint="In characters, 60 to 300" error={save.fieldErrors.pointLength} />
      </div>
      <Switch label="Print the college’s logo" hint="The one uploaded under Admin, College." checked={form.logo} onChange={(logo) => setForm({ ...form, logo })} />
      <fieldset className={`${styles.plain} stack gap-2`}>
        <legend className={styles.entryTitle} style={{ marginBottom: 'var(--s-2)' }}>Sections, in order</legend>
        {rows.map((row, i) => {
          const name = SECTION_META[row.id].label;
          return (
            <div key={row.id} className="row gap-2">
              <label className={styles.pick}><input type="checkbox" checked={row.on} onChange={() => change(row.id, { on: !row.on })} aria-label={`Print ${name}`} /></label>
              <div className="grow" style={{ minWidth: 0 }}><Input aria-label={`What to call ${name}`} placeholder={name} maxLength={40} value={row.label} disabled={!row.on} onChange={(event) => change(row.id, { label: event.target.value })} /></div>
              <Button size="sm" variant="ghost" icon={<ArrowUp size={14} />} aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, -1)} />
              <Button size="sm" variant="ghost" icon={<ArrowDown size={14} />} aria-label={`Move ${name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
            </div>
          );
        })}
      </fieldset>
      <Textarea label="Your own rules" optional rows={3} maxLength={1000} showCount value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} hint="Shown to students while they write." error={save.fieldErrors.notes} />
    </Dialog>
  );
}
