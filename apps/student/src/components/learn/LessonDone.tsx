'use client';

import { useEffect, useRef } from 'react';
import { Star } from 'lucide-react';
import { MOST_STARS } from '@campus/core/lessons/mark';
import Confetti from '@campus/ui/Confetti';
import { useCountUpFromZero } from '@campus/ui/client/useCountUp';
import { cn } from '@campus/core/utils';
import Mascot from '@/components/game/Mascot';
import { playSound } from '@/lib/client/sound';
import styles from './learn.module.css';

const TITLES = ['Mistakes put right!', 'Lesson done!', 'Nicely done!', 'Not one mistake!'];

function Tile({ label, value, suffix = '', tone }: { label: string; value: number; suffix?: string; tone: 'amber' | 'teal' | 'blue' }) {
  const shown = useCountUpFromZero(value);
  return (
    <div className={styles.tile} style={{ '--tile': `var(--${tone})`, '--tile-text': `var(--${tone}-text)` } as React.CSSProperties}>
      <dt>{label}</dt>
      <dd>{shown}{suffix}</dd>
    </div>
  );
}

/** How it went. `stars` is 0 for a round of old mistakes, which has none to give. */
export default function LessonDone({ stars, right, asked, bestRow, xp, note, children }: { stars: number; right: number; asked: number; bestRow: number; xp: number | null; note?: string; children: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { playSound('success'); heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className={styles.done}>
      {(stars === MOST_STARS || stars === 0) && <Confetti />}
      <Mascot mood={stars === 1 ? 'proud' : 'cheer'} size={132} />
      {stars > 0 && (
        <div className={styles.stars} role="img" aria-label={`${stars} of ${MOST_STARS} stars`}>
          {Array.from({ length: MOST_STARS }, (_, index) => <Star key={index} size={index === 1 ? 54 : 42} className={cn(styles.star, index < stars && styles.starOn)} style={{ animationDelay: `${200 + index * 160}ms` }} />)}
        </div>
      )}
      <h2 ref={heading} tabIndex={-1} className={styles.doneTitle}>{TITLES[stars]}</h2>
      {note && <p className={styles.doneNote}>{note}</p>}
      <dl className={styles.tiles}>
        {xp !== null && <Tile label="XP" value={xp} suffix="" tone="amber" />}
        <Tile label="First time right" value={Math.round((right / Math.max(1, asked)) * 100)} suffix="%" tone="teal" />
        <Tile label="Best run" value={bestRow} tone="blue" />
      </dl>
      <div className={styles.doneActions}>{children}</div>
    </div>
  );
}
