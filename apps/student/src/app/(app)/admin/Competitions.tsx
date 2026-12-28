'use client';

import LoadProblem from '@campus/ui/LoadProblem';
import { useState } from 'react';
import { Archive, Pencil, Plus, Swords } from 'lucide-react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import Menu from '@campus/ui/Menu';
import { Row, Rows } from '@/components/rows/Rows';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useApiQuery, useAction } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import { COMP_CATEGORIES, COMP_CATEGORY_META, type CompCategory } from '@campus/core/constants';
import { formatDate, toDateTimeLocalValue } from '@campus/core/utils';
import styles from '../app.module.css';

interface Comp {
  _id: string;
  title: string;
  host: string;
  description: string;
  category: CompCategory;
  registrationDeadline: string;
  eventDate?: string | null;
  prizePool: string;
  teamSize: string;
  eligibility: string;
  url: string;
  archivedAt?: string | null;
  saves: number;
}

export default function Competitions() {
  const { data, loading, error, refetch } = useApiQuery<{ comps: Comp[] }>('/api/admin/comps');
  const [editing, setEditing] = useState<Comp | 'new' | null>(null);
  const toast = useToast();

  const archive = async (comp: Comp) => {
    try {
      await api.patch('/api/admin/comps', { action: 'archive', compId: comp._id });
      toast.success('Archived', 'It no longer shows on the calendar.');
      refetch();
    } catch (caught) {
      toast.error('Could not archive', caught instanceof Error ? caught.message : undefined);
    }
  };

  return (
    <>
      <LoadProblem error={error} />

      {loading ? (
        <div className="skeleton" style={{ height: 240 }} />
      ) : !data || data.comps.length === 0 ? (
        !error && (
          <EmptyState
            art={<Swords size={36} strokeWidth={1.4} />}
            title="No competitions of your own yet"
            body="What you add here is on every student’s calendar. When one of them tracks it, the deadline goes on their task list."
            action={<Button onClick={() => setEditing('new')}>Add a competition</Button>}
          />
        )
      ) : (
        <>
          <div className="row between wrap gap-3">
            <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>On every student’s calendar. Tracking one puts its deadline on their task list.</p>
            <Button size="sm" icon={<Plus size={15} />} onClick={() => setEditing('new')}>Add a competition</Button>
          </div>
          <Rows label="Competitions">
            {data.comps.map((comp) => (
              <Row
                key={comp._id}
                title={<>{comp.title} {comp.archivedAt && <Chip tone="slate">Archived</Chip>}</>}
                meta={[comp.host, COMP_CATEGORY_META[comp.category].label, `closes ${formatDate(comp.registrationDeadline)}`, comp.saves > 0 && `${comp.saves} tracking it`].filter(Boolean).join(' · ')}
                aside={!comp.archivedAt && (
                  <Menu
                    label={`More for ${comp.title}`}
                    items={[
                      { label: 'Edit', icon: <Pencil size={15} />, onSelect: () => setEditing(comp) },
                      { label: 'Archive', icon: <Archive size={15} />, onSelect: () => archive(comp) },
                    ]}
                  />
                )}
              />
            ))}
          </Rows>
        </>
      )}

      {editing && (
        <CompDialog
          comp={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            refetch();
          }}
        />
      )}
    </>
  );
}

function CompDialog({ comp, onClose, onDone }: { comp: Comp | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    title: comp?.title ?? '',
    host: comp?.host ?? '',
    description: comp?.description ?? '',
    category: (comp?.category ?? 'general') as CompCategory,
    registrationDeadline: comp ? toDateTimeLocalValue(new Date(comp.registrationDeadline)) : '',
    eventDate: comp?.eventDate ? toDateTimeLocalValue(new Date(comp.eventDate)) : '',
    prizePool: comp?.prizePool ?? '',
    teamSize: comp?.teamSize ?? '',
    eligibility: comp?.eligibility ?? '',
    url: comp?.url ?? '',
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useAction(async () => {
    const payload = {
      ...form,
      registrationDeadline: new Date(form.registrationDeadline).toISOString(),
      eventDate: form.eventDate ? new Date(form.eventDate).toISOString() : null,
    };
    if (comp) await api.patch('/api/admin/comps', { action: 'update', compId: comp._id, comp: payload });
    else await api.post('/api/admin/comps', payload);
    toast.success(comp ? 'Saved' : 'Added to the calendar');
    onDone();
  });

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={comp ? 'Edit competition' : 'Add a competition'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.pending}>
            Cancel
          </Button>
          <Button
            onClick={() => save.run()}
            loading={save.pending}
            disabled={!form.title.trim() || !form.host.trim() || !form.registrationDeadline || !form.url.trim()}
          >
            {comp ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      <div className={styles.checkGrid}>
        <Input label="Title" value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} autoFocus />
        <Input label="Host" placeholder="e.g. IIT Bombay, HUL" value={form.host} onChange={(e) => set('host', e.target.value)} maxLength={120} />
      </div>
      <div className={styles.checkGrid}>
        <Select
          label="Category"
          value={form.category}
          onChange={(e) => set('category', e.target.value as CompCategory)}
          options={COMP_CATEGORIES.map((value) => ({ value, label: COMP_CATEGORY_META[value].label }))}
        />
        <Input label="Link" type="url" placeholder="https://" value={form.url} onChange={(e) => set('url', e.target.value)} />
      </div>
      <div className={styles.checkGrid}>
        <Input label="Registration closes" type="datetime-local" value={form.registrationDeadline} onChange={(e) => set('registrationDeadline', e.target.value)} />
        <Input label="Event date" type="datetime-local" value={form.eventDate} onChange={(e) => set('eventDate', e.target.value)} optional />
      </div>
      <div className={styles.checkGrid}>
        <Input label="Prize pool" placeholder="₹2,00,000" value={form.prizePool} onChange={(e) => set('prizePool', e.target.value)} optional />
        <Input label="Team size" placeholder="2–4" value={form.teamSize} onChange={(e) => set('teamSize', e.target.value)} optional />
      </div>
      <Input label="Eligibility" value={form.eligibility} onChange={(e) => set('eligibility', e.target.value)} optional />
      <Textarea label="Description" value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} maxLength={2000} optional />
    </Dialog>
  );
}
