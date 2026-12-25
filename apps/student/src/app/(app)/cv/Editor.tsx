'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { CV_LIMITS, SECTION_META, type CvContact, type CvContent, type CvEntry, type CvSection } from '@campus/core/cv/content';
import { labelOf } from '@campus/core/cv/format';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import EntryDialog from './EntryDialog';
import styles from './cv.module.css';
import type { CvData } from './useCv';

type Saved = Pick<CvData, 'content' | 'revision' | 'versions'>;
interface Props {
  data: CvData;
  onSaved: (saved: Saved) => void;
  onVersions: () => void;
}

/** Everything they have done, section by section. Each change is saved as it is made. */
export default function Editor({ data, onSaved, onVersions }: Props) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [editing, setEditing] = useState<{ section: CvSection; entry?: CvEntry } | null>(null);
  const { content, format } = data;

  const save = async (next: CvContent) => onSaved(await api.put<Saved>('/api/cv', { content: next, revision: data.revision }));
  const saveEntries = (entries: CvEntry[]) => save({ ...content, entries }).catch((caught) => { toast.error('Not saved', errorMessage(caught)); });

  const keep = async (entry: CvEntry) => {
    const known = content.entries.some(({ id }) => id === entry.id);
    await save({ ...content, entries: known ? content.entries.map((old) => (old.id === entry.id ? entry : old)) : [...content.entries, entry] });
    setEditing(null);
  };
  const remove = async (entry: CvEntry) => {
    if (await confirm({ title: `Delete ${entry.title}?`, body: 'It goes from every version. To keep it here but off one version, untick it there instead.', confirmLabel: 'Delete', destructive: true })) {
      await saveEntries(content.entries.filter(({ id }) => id !== entry.id));
    }
  };
  /** Swaps it with the one before or after it in the same section. */
  const move = (entry: CvEntry, step: -1 | 1) => {
    const entries = [...content.entries];
    const own = entries.map((each, i) => ({ each, i })).filter(({ each }) => each.section === entry.section);
    const at = own.findIndex(({ each }) => each.id === entry.id);
    const other = own[at + step];
    if (!other) return;
    [entries[own[at].i], entries[other.i]] = [entries[other.i], entries[own[at].i]];
    void saveEntries(entries);
  };

  return (
    <div className="stack gap-4">
      {format.notes && <Banner variant="info" title="From your placement office"><span style={{ whiteSpace: 'pre-wrap' }}>{format.notes}</span></Banner>}
      <Contact contact={content.contact} onSave={(contact) => save({ ...content, contact })} />
      {format.sections.map((section) => {
        const meta = SECTION_META[section.id];
        const own = content.entries.filter((entry) => entry.section === section.id);
        const label = labelOf(section);
        return (
          <section key={section.id} className={styles.section} aria-label={label}>
            <div className={styles.sectionHead}>
              <h3 className={styles.title}>{label}</h3>
              <Button size="sm" variant="secondary" icon={<Plus size={14} />} disabled={content.entries.length >= CV_LIMITS.entries} onClick={() => setEditing({ section: section.id })}>Add {/^[aeiou]/.test(meta.one) ? 'an' : 'a'} {meta.one}</Button>
            </div>
            {own.length === 0 ? <p className={styles.note}>Nothing here yet.</p> : (
              <ul className={styles.entries}>
                {own.map((entry, i) => (
                  <li key={entry.id} className={styles.entry}>
                    <div className={styles.entryMain}>
                      <div className={styles.entryTitle}>{entry.title}</div>
                      <div className={styles.note}>{[entry.org, entry.result, entry.when].filter(Boolean).join(' · ')}</div>
                      {entry.bullets.length > 0 && <ul className={styles.points}>{entry.bullets.map((bullet) => <li key={bullet.id}>{bullet.text}</li>)}</ul>}
                    </div>
                    <div className={styles.tools}>
                      <Button size="sm" variant="ghost" icon={<ArrowUp size={14} />} aria-label={`Move ${entry.title} up`} disabled={i === 0} onClick={() => move(entry, -1)} />
                      <Button size="sm" variant="ghost" icon={<ArrowDown size={14} />} aria-label={`Move ${entry.title} down`} disabled={i === own.length - 1} onClick={() => move(entry, 1)} />
                      <Button size="sm" variant="ghost" icon={<Pencil size={14} />} aria-label={`Edit ${entry.title}`} onClick={() => setEditing({ section: section.id, entry })} />
                      <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} aria-label={`Delete ${entry.title}`} onClick={() => remove(entry)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {content.entries.length > 0 && <div><Button onClick={onVersions}>See your versions</Button></div>}
      {editing && <EntryDialog section={editing.section} entry={editing.entry} pointLength={format.pointLength} onClose={() => setEditing(null)} onSave={keep} />}
      {dialog}
    </div>
  );
}

const CONTACT: ReadonlyArray<{ id: keyof CvContact; label: string; type?: string; autoComplete?: string; placeholder?: string }> = [
  { id: 'name', label: 'Name', autoComplete: 'name' }, { id: 'programme', label: 'Programme and batch', placeholder: 'B.Tech, 2025-29' },
  { id: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel' }, { id: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { id: 'place', label: 'City', autoComplete: 'address-level2' }, { id: 'link', label: 'Link', type: 'url', placeholder: 'https://' },
];

function Contact({ contact, onSave }: { contact: CvContact; onSave: (contact: CvContact) => Promise<void> }) {
  const [form, setForm] = useState(contact);
  const toast = useToast();
  const save = useAction(async () => { await onSave(form); toast.success('Saved'); });
  const changed = CONTACT.some(({ id }) => form[id] !== contact[id]);
  return (
    <form className={styles.section} aria-label="About you" noValidate onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      <h3 className={styles.title}>About you</h3>
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <div className={styles.fields}>
        {CONTACT.map(({ id, ...field }) => <Input key={id} {...field} value={form[id]} onChange={(event) => setForm({ ...form, [id]: event.target.value })} error={save.fieldErrors[`content.contact.${id}`]} />)}
      </div>
      <div className="row gap-3"><Button type="submit" size="sm" loading={save.pending} disabled={!changed}>Save</Button>{changed && <span className={styles.note}>Not saved yet</span>}</div>
    </form>
  );
}
