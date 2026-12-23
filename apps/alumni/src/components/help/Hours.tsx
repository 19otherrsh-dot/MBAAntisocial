'use client';

import { Plus, X } from 'lucide-react';
import type { OfferInput } from '@campus/core/mentoring/offers';
import Button from '@campus/ui/Button';
import { Select } from '@campus/ui/Field';
import styles from './help.module.css';

type Block = OfferInput['hours'][number];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = (minutes: number) => {
  const hour = Math.floor(minutes / 60) % 24;
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
};
const HALF_HOURS = Array.from({ length: 49 }, (_, index) => index * 30);
const option = (minutes: number) => ({ value: String(minutes), label: minutes === 1440 ? 'Midnight' : clock(minutes) });

/** The hours someone is free each week. Kept by their own clock, whatever the season does to it. */
export default function Hours({ value, onChange, error }: { value: Block[]; onChange: (blocks: Block[]) => void; error?: string }) {
  const change = (index: number, patch: Partial<Block>) =>
    onChange(value.map((block, i) => {
      if (i !== index) return block;
      const next = { ...block, ...patch };
      // Moving the start past the end carries the end along with it.
      return next.to > next.from ? next : { ...next, to: Math.min(1440, next.from + 60) };
    }));
  return (
    <fieldset className={styles.hours}>
      <legend>When you are free, most weeks</legend>
      {value.map((block, index) => {
        const name = `${DAYS[block.day]} ${clock(block.from)}`;
        return (
          <div key={index} className={styles.block}>
            <Select aria-label="Day" value={String(block.day)} onChange={(event) => change(index, { day: Number(event.target.value) })} options={DAYS.map((label, day) => ({ value: String(day), label }))} />
            <Select aria-label="From" value={String(block.from)} onChange={(event) => change(index, { from: Number(event.target.value) })} options={HALF_HOURS.slice(0, -1).map(option)} />
            <span aria-hidden>to</span>
            <Select aria-label="To" value={String(block.to)} onChange={(event) => change(index, { to: Number(event.target.value) })} options={HALF_HOURS.filter((minutes) => minutes > block.from).map(option)} />
            <Button size="sm" variant="ghost" icon={<X size={15} />} aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((_, i) => i !== index))} />
          </div>
        );
      })}
      {value.length < 14 && <div><Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => onChange([...value, { day: ((value.at(-1)?.day ?? 2) + 1) % 7, from: 1080, to: 1140 }])}>Add hours</Button></div>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <p className={styles.hint}>Students book inside these, at least twelve hours ahead.</p>
    </fieldset>
  );
}
