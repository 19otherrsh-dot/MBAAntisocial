'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import Dialog from '@/components/ui/Dialog';
import { Banner } from '@/components/ui/Display';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import type { Season, Visit } from '@/components/season/types';
import { useAction } from '@/lib/client/hooks';
import { api } from '@/lib/client/api';
import { SEASON_AUDIENCES, SEASON_AUDIENCE_LABEL, VISIT_KINDS, VISIT_KIND_META, type SeasonAudience, type VisitKind } from '@/lib/constants';
import { toDateTimeLocalValue } from '@/lib/utils';
import styles from '../app.module.css';

/** The placement office's forms: season dates, and who is visiting. */
interface DialogProps {
  onClose: () => void;
  onDone: () => void;
}

const AUDIENCE_OPTIONS = SEASON_AUDIENCES.map((value) => ({ value, label: SEASON_AUDIENCE_LABEL[value] }));
const dateValue = (iso: string) => toDateTimeLocalValue(new Date(iso)).slice(0, 10);

export function SeasonDialog({ season, onClose, onDone }: DialogProps & { season: Season | null }) {
  const toast = useToast();
  const [name, setName] = useState(season?.name ?? '');
  const [starts, setStarts] = useState(season ? dateValue(season.startsAt) : '');
  const [ends, setEnds] = useState(season ? dateValue(season.endsAt) : '');
  const [audience, setAudience] = useState<SeasonAudience>(season?.audience ?? 'all');

  const save = useAction(async () => {
    await api.post('/api/season', {
      seasonId: season?._id,
      season: {
        name: name.trim(),
        startsAt: new Date(`${starts}T00:00`).toISOString(),
        endsAt: new Date(`${ends}T23:59`).toISOString(),
        audience,
      },
    });
    toast.success('Season saved', 'Students see the countdown on their home page.');
    onDone();
  });
  const remove = useAction(async () => {
    await api.delete('/api/season', undefined, { seasonId: season!._id });
    toast.success('Season removed');
    onDone();
  });
  const busy = save.pending || remove.pending;

  return (
    <Dialog
      open
      onClose={onClose}
      title={season ? 'Season dates' : 'Set season dates'}
      footer={
        <>
          {season && (
            <Button variant="dangerGhost" onClick={() => void remove.run()} loading={remove.pending} disabled={busy}>
              Remove
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save.run()} loading={save.pending} disabled={busy || !name.trim() || !starts || !ends}>
            Save
          </Button>
        </>
      }
    >
      {(save.error || remove.error) && <Banner variant="danger">{save.error || remove.error}</Banner>}
      <Input label="Name" placeholder="Summer placements 2027" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
      <div className={styles.checkGrid}>
        <Input label="First day" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} />
        <Input label="Last day" type="date" value={ends} min={starts} onChange={(e) => setEnds(e.target.value)} />
      </div>
      <Select label="Who is it for?" value={audience} onChange={(e) => setAudience(e.target.value as SeasonAudience)} options={AUDIENCE_OPTIONS} />
    </Dialog>
  );
}

export function VisitDialog({ visit, onClose, onDone }: DialogProps & { visit: Visit | null }) {
  const toast = useToast();
  const [form, setForm] = useState({
    company: visit?.company ?? '',
    kind: (visit?.kind ?? 'talk') as VisitKind,
    startsAt: visit ? toDateTimeLocalValue(new Date(visit.startsAt)) : '',
    endsAt: visit?.endsAt ? toDateTimeLocalValue(new Date(visit.endsAt)) : '',
    venue: visit?.venue ?? '',
    note: visit?.note ?? '',
    audience: (visit?.audience ?? 'all') as SeasonAudience,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useAction(async () => {
    const payload = {
      ...form,
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
    };
    if (visit) await api.patch('/api/season/visits', { action: 'update', visitId: visit._id, visit: payload });
    else await api.post('/api/season/visits', payload);
    toast.success(visit ? 'Visit saved' : 'Visit added', 'Students tracking the company are reminded the day before.');
    onDone();
  });
  const cancelVisit = useAction(async () => {
    await api.patch('/api/season/visits', { action: 'cancel', visitId: visit!._id });
    toast.success('Visit cancelled', 'Students tracking the company have been told.');
    onDone();
  });
  const busy = save.pending || cancelVisit.pending;

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={visit ? 'Edit visit' : 'Add a company visit'}
      footer={
        <>
          {visit && (
            <Button variant="dangerGhost" onClick={() => void cancelVisit.run()} loading={cancelVisit.pending} disabled={busy}>
              Cancel this visit
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button onClick={() => void save.run()} loading={save.pending} disabled={busy || !form.company.trim() || !form.startsAt}>
            {visit ? 'Save' : 'Add visit'}
          </Button>
        </>
      }
    >
      {(save.error || cancelVisit.error) && <Banner variant="danger">{save.error || cancelVisit.error}</Banner>}
      <div className={styles.checkGrid}>
        <Input label="Company" value={form.company} onChange={(e) => set('company', e.target.value)} maxLength={120} autoFocus />
        <Select
          label="What is it?"
          value={form.kind}
          onChange={(e) => set('kind', e.target.value as VisitKind)}
          options={VISIT_KINDS.map((value) => ({ value, label: VISIT_KIND_META[value].label }))}
        />
      </div>
      <div className={styles.checkGrid}>
        <Input label="Starts" type="datetime-local" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
        <Input label="Ends" type="datetime-local" value={form.endsAt} min={form.startsAt} onChange={(e) => set('endsAt', e.target.value)} optional />
      </div>
      <div className={styles.checkGrid}>
        <Input label="Where" placeholder="Auditorium, or a link" value={form.venue} onChange={(e) => set('venue', e.target.value)} maxLength={160} optional />
        <Select label="Who is it for?" value={form.audience} onChange={(e) => set('audience', e.target.value as SeasonAudience)} options={AUDIENCE_OPTIONS} />
      </div>
      <Textarea label="Note" placeholder="Bring two copies of your resume." value={form.note} onChange={(e) => set('note', e.target.value)} rows={2} maxLength={500} optional />
    </Dialog>
  );
}
