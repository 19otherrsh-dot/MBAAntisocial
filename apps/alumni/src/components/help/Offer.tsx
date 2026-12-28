'use client';

import { useMemo, useState } from 'react';
import { ROLE_TRACK_META, ROLE_TRACKS, type RoleTrack } from '@campus/core/constants';
import { PORTALS } from '@campus/core/portals';
import { FORMAT_IDS, FORMATS } from '@campus/core/mentoring/formats';
import type { OfferInput } from '@campus/core/mentoring/offers';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Checkbox, Input, Select, Switch, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';
import Hours from './Hours';
import type { OwnOffer } from './Sessions';

export default function Offer() {
  const { data, error } = useApiQuery<OwnOffer>('/api/offer');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 520 }} />;
  return <Form own={data} />;
}

const toggled = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((entry) => entry !== item));
const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function Form({ own }: { own: OwnOffer }) {
  const toast = useToast();
  // Someone new keeps their hours by the clock they are looking at.
  const [form, setForm] = useState<OfferInput>(() => (own.isNew ? { ...own.offer, timeZone: here() } : own.offer));
  const [companies, setCompanies] = useState(own.offer.companies.join(', '));
  const [limit, setLimit] = useState(String(own.offer.monthlyLimit));
  const zones = useMemo(() => [...new Set([form.timeZone, here(), ...Intl.supportedValuesOf('timeZone')])], [form.timeZone]);
  const set = <K extends keyof OfferInput>(field: K, value: OfferInput[K]) => setForm((current) => ({ ...current, [field]: value }));
  const save = useAction(async () => {
    await api.patch('/api/offer', { ...form, monthlyLimit: Number(limit), companies: companies.split(',').map((name) => name.trim()).filter(Boolean) });
    toast.success('Saved', form.active ? 'Students at your college can see you.' : 'Students cannot see you.');
  });
  // Their own field's, and whatever they picked before. Thirty at once is a wall.
  const [near] = useState(() => ROLE_TRACKS.filter((track) => PORTALS[own.field].tracks.includes(track) || own.offer.tracks.includes(track)));
  const role = (track: RoleTrack) => <Checkbox key={track} label={ROLE_TRACK_META[track].label} checked={form.tracks.includes(track)} onChange={(on) => set('tracks', toggled(form.tracks, track, on))} />;
  const wrong = (field: string) => save.fieldErrors[field] ?? Object.entries(save.fieldErrors).find(([path]) => path.startsWith(`${field}.`))?.[1];

  return (
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      <div>
        <h1 className={styles.section}>Your offer to students</h1>
        <p className={styles.hint}>Students at your college see only what is on this page, with your name, photo and batch. Never your email, phone or anything else in your profile.</p>
      </div>
      {save.error && <Banner variant="danger">{Object.keys(save.fieldErrors).length > 0 ? 'Some of this needs another look.' : save.error}</Banner>}
      <Switch label="Take requests from students" hint="Switch it off whenever life gets busy. What is already booked still stands." checked={form.active} onChange={(active) => set('active', active)} />

      <Input label="What you do" maxLength={120} placeholder="Product manager at Acme, was in consulting" value={form.headline} onChange={(event) => set('headline', event.target.value)} error={wrong('headline')} />
      <Textarea label="What you can help with" optional rows={3} maxLength={600} showCount value={form.about} onChange={(event) => set('about', event.target.value)} placeholder="Moving from consulting to product. Case prep. Working in Singapore." />
      <div className={styles.two}>
        <Input label="Companies you know from the inside" optional value={companies} onChange={(event) => setCompanies(event.target.value)} error={wrong('companies')} hint="Separate with commas. Up to six." />
        <Input label="City" optional maxLength={80} value={form.city} onChange={(event) => set('city', event.target.value)} />
      </div>
      <Choices legend="Roles you know" hint="Up to four. Students looking for these see you first." error={wrong('tracks')} columns>
        {near.map(role)}
        <details className={styles.others}>
          <summary>Roles in other fields</summary>
          <div className={styles.ticks}>{ROLE_TRACKS.filter((track) => !near.includes(track)).map(role)}</div>
        </details>
      </Choices>
      <Choices legend="How you want to help" error={wrong('formats')}>
        {FORMAT_IDS.map((format) => <Checkbox key={format} label={FORMATS[format].label} hint={FORMATS[format].detail} checked={form.formats.includes(format)} onChange={(on) => set('formats', toggled(form.formats, format, on))} />)}
      </Choices>

      <Hours value={form.hours} onChange={(hours) => set('hours', hours)} error={wrong('hours')} />
      <div className={styles.two}>
        <Select label="Time zone for these hours" value={form.timeZone} onChange={(event) => set('timeZone', event.target.value)} options={zones.map((zone) => ({ value: zone, label: zone.replace(/_/g, ' ') }))} error={wrong('timeZone')} />
        <Input label="Most requests in a month" type="number" min={1} max={30} inputMode="numeric" value={limit} onChange={(event) => setLimit(event.target.value)} error={wrong('monthlyLimit')} hint="Chats and programme requests together. After that, nobody can ask until the 1st." />
      </div>
      <Input label="Your meeting link" optional type="url" placeholder="https://" value={form.meetingLink} onChange={(event) => set('meetingLink', event.target.value)} error={wrong('meetingLink')} hint="Used for every session. Leave it empty if you connect a calendar, which makes a new one each time." />
      <Switch label="Email me when someone asks, books or cancels" hint="They are always under the bell here too." checked={form.email} onChange={(email) => set('email', email)} />
      <div><Button type="submit" loading={save.pending}>Save</Button></div>
    </form>
  );
}

function Choices({ legend, hint, error, columns, children }: { legend: string; hint?: string; error?: string; columns?: boolean; children: React.ReactNode }) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend style={{ fontSize: 'var(--t-sm)', fontWeight: 560 }}>{legend}</legend>
      {hint && <p className={styles.hint} style={{ fontSize: 'var(--t-xs)' }}>{hint}</p>}
      <div className={columns ? styles.ticks : styles.stack} style={{ gap: 'var(--s-3)', marginTop: 'var(--s-3)' }}>{children}</div>
      {error && <p role="alert" style={{ marginTop: 'var(--s-2)', color: 'var(--danger)', fontSize: 'var(--t-xs)' }}>{error}</p>}
    </fieldset>
  );
}
