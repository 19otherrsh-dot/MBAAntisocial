'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CV_LIMITS, FIELD_IDS, SECTION_META, type CvEntry, type CvSection } from '@campus/core/cv/content';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Textarea } from '@campus/ui/Field';
import { useAction } from '@campus/ui/client/hooks';
import styles from './cv.module.css';
import { newId } from './useCv';

interface Props {
  section: CvSection;
  entry?: CvEntry;
  /** The college's limit for one point. */
  pointLength: number;
  onClose: () => void;
  onSave: (entry: CvEntry) => Promise<void>;
}

export default function EntryDialog({ section, entry, pointLength, onClose, onSave }: Props) {
  const meta = SECTION_META[section];
  const [form, setForm] = useState<CvEntry>(() => entry ?? { id: newId(), section, title: '', org: '', when: '', result: '', bullets: meta.bullets ? [{ id: newId(), text: '' }] : [] });
  const save = useAction(() => onSave({ ...form, bullets: form.bullets.filter((bullet) => bullet.text.trim()) }));
  const setPoint = (id: string, text: string) => setForm({ ...form, bullets: form.bullets.map((bullet) => (bullet.id === id ? { id, text } : bullet)) });
  const tooLong = form.bullets.some((bullet) => bullet.text.length > CV_LIMITS.bullet);
  return (
    <Dialog
      open wide onClose={onClose} title={entry ? `Edit ${meta.one}` : `Add ${/^[aeiou]/.test(meta.one) ? 'an' : 'a'} ${meta.one}`}
      footer={<><Button variant="ghost" onClick={onClose} disabled={save.pending}>Cancel</Button><Button onClick={() => save.run()} loading={save.pending} disabled={!form.title.trim() || tooLong}>Save</Button></>}
    >
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      <div className={styles.fields}>
        {FIELD_IDS.map((id) => {
          const field = meta.fields[id];
          return field && <Input key={id} label={field.label} placeholder={field.example} optional={id !== 'title'} maxLength={id === 'title' ? 160 : id === 'org' ? 200 : 40} value={form[id]} onChange={(event) => setForm({ ...form, [id]: event.target.value })} />;
        })}
      </div>
      {meta.bullets && (
        <div className="stack gap-3">
          <p className={styles.note}>What you did and what came of it, one point at a time. Write more than you need: each version can leave some out.</p>
          {form.bullets.map((bullet, i) => (
            <div key={bullet.id} className={styles.pointRow}>
              <Textarea label={`Point ${i + 1}`} rows={2} showCount maxLength={pointLength} value={bullet.text} onChange={(event) => setPoint(bullet.id, event.target.value)} placeholder={i === 0 ? 'Cut delivery time by 2 days for 40 dealers by redrawing three routes' : undefined} />
              <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} aria-label={`Remove point ${i + 1}`} onClick={() => setForm({ ...form, bullets: form.bullets.filter(({ id }) => id !== bullet.id) })} />
            </div>
          ))}
          {form.bullets.length < CV_LIMITS.bullets && <div><Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setForm({ ...form, bullets: [...form.bullets, { id: newId(), text: '' }] })}>Another point</Button></div>}
        </div>
      )}
    </Dialog>
  );
}
