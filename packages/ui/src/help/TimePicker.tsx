'use client';

import { useState } from 'react';
import { cn, formatTime } from '@campus/core/utils';
import { Banner } from '../Display';
import { useApiQuery } from '../client/hooks';
import styles from './help.module.css';

export interface OpenTime {
  at: string;
  /** The student is already somewhere else then. */
  clash: boolean;
}

const dayOf = (at: string) => new Date(at).toDateString();

/** Picks a time from the ones on offer: a day, then an hour, on the reader's own clock. */
export default function TimePicker({ from, value, onChange }: { from: string; value: string | null; onChange: (at: string) => void }) {
  const [path, search] = from.split('?');
  const { data, error } = useApiQuery<{ times: OpenTime[] }>(path, Object.fromEntries(new URLSearchParams(search)));
  const [picked, setPicked] = useState<string | null>(null);
  if (error) return <Banner variant="danger">{error}</Banner>;
  if (!data) return <div className="skeleton" style={{ height: 150 }} />;
  if (data.times.length === 0) return <Banner variant="info">Nothing is free in the next three weeks. Look again in a few days.</Banner>;

  const days = [...new Set(data.times.map(({ at }) => dayOf(at)))];
  const day = picked ?? days[0];
  const times = data.times.filter(({ at }) => dayOf(at) === day);
  return (
    <div className={styles.stack} style={{ gap: 'var(--s-3)' }}>
      <div className={styles.days} role="group" aria-label="Day">
        {days.map((entry) => {
          const date = new Date(entry);
          return (
            <button key={entry} type="button" className={cn(styles.day, entry === day && styles.picked)} aria-pressed={entry === day} aria-label={date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => setPicked(entry)}>
              <span>{date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
              {date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </button>
          );
        })}
      </div>
      <div className={styles.times} role="group" aria-label="Time">
        {times.map(({ at, clash }) => (
          <button key={at} type="button" className={cn(styles.time, clash && styles.clash, at === value && styles.picked)} aria-pressed={at === value} onClick={() => onChange(at)}>
            {formatTime(at)}{clash && <span className="sr-only">, you have something else then</span>}
          </button>
        ))}
      </div>
      <p className={styles.hint}>
        Times are on your clock ({Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}).
        {times.some(({ clash }) => clash) && ' A dashed one overlaps something you already have.'}
      </p>
    </div>
  );
}
