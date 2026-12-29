'use client';

import Link from 'next/link';
import { Check, Lock, Play, Star, Trophy } from 'lucide-react';
import { MOST_STARS } from '@campus/core/lessons/mark';
import type { Course, CourseUnit, Stop } from '@campus/core/lessons/service';
import { cn } from '@campus/core/utils';
import { useToast } from '@campus/ui/Toast';
import Mascot, { type MascotMood } from '@/components/game/Mascot';
import { useMe } from '@/lib/client/me';
import styles from './learn.module.css';

/** One each, in turn. White reads on all of them, in light and dark; `ink` is for writing in it on the page. */
const COLOURS = [
  { unit: '#6d4aff', ink: 'var(--violet-text)' }, { unit: '#00806a', ink: 'var(--teal-text)' }, { unit: '#c2410c', ink: 'var(--amber-text)' },
  { unit: '#c9246b', ink: 'var(--rose-text)' }, { unit: '#1a66e0', ink: 'var(--blue-text)' },
];
/** How far each stop swings from the middle. */
const WIND = [0, 54, 26, -48];
const MOODS: MascotMood[] = ['happy', 'focus', 'cheer', 'proud'];

const ICON = { next: Play, open: Play, done: Check, locked: Lock } as const;
const STATE: Record<Stop['state'], string> = { next: 'next', open: 'ready to start', done: 'done', locked: 'opens after the one before it' };

function StopNode({ stop, wind }: { stop: Stop; wind: number }) {
  const toast = useToast();
  const { id, title, state, stars, review } = stop;
  const Icon = review && state !== 'locked' ? Trophy : ICON[state];
  const name = `${title}, ${STATE[state]}${stars > 0 ? `, ${stars} of ${MOST_STARS} stars` : ''}`;
  const look = cn(styles.node, review && styles.nodeReview, state === 'locked' && styles.nodeLocked, state === 'open' && styles.nodeOpen, state === 'next' && styles.ringed);
  const inside = <Icon size={review ? 34 : 30} strokeWidth={state === 'done' && !review ? 4 : 2.6} fill={state === 'next' && !review ? 'currentColor' : 'none'} aria-hidden />;
  return (
    <li className={styles.stop} style={{ '--wind': wind } as React.CSSProperties}>
      <div style={{ position: 'relative' }}>
        {state === 'next' && <span className={styles.start} aria-hidden>Start</span>}
        {state === 'locked'
          ? <button type="button" className={look} aria-disabled aria-label={name} onClick={() => toast.info('Not open yet', 'Finish the one before it first.')}>{inside}</button>
          : <Link href={`/learn/${id}`} className={look} aria-label={name} prefetch={state === 'next' ? undefined : false}>{inside}</Link>}
      </div>
      <div className={cn(styles.stopLabel, wind > 0 ? styles.stopLabelLeft : styles.stopLabelRight)} aria-hidden>
        <div className={cn(styles.stopTitle, state === 'locked' && styles.stopTitleLocked)}>{title}</div>
        {state === 'done' && <span className={styles.stopStars}>{Array.from({ length: MOST_STARS }, (_, star) => <Star key={star} size={15} className={cn(star < stars && styles.starGot)} />)}</span>}
      </div>
    </li>
  );
}

/** `number` counts ours only. A college’s own go by its name. */
function UnitPart({ unit, index, number }: { unit: CourseUnit; index: number; number: number }) {
  const { me } = useMe();
  const { unit: colour, ink } = COLOURS[index % COLOURS.length];
  // Every other unit swings the other way, and the mascot stands where there is room.
  const swing = index % 2 ? -1 : 1;
  const [stars, most] = [unit.stops.reduce((sum, stop) => sum + stop.stars, 0), unit.stops.length * MOST_STARS];
  return (
    <section className={styles.unit} aria-labelledby={`unit-${unit.id}`} style={{ '--unit': colour, '--unit-ink': ink } as React.CSSProperties}>
      <header className={styles.unitHead}>
        <div>
          <p className={styles.unitCount}>{unit.own ? `From ${me?.campus ?? 'your college'}` : `Unit ${number}`}</p>
          <h2 id={`unit-${unit.id}`} className={styles.unitTitle}>{unit.title}</h2>
          <p className={styles.unitAbout}>{unit.about}</p>
        </div>
        <span className={styles.unitStars}><Star size={15} fill="currentColor" aria-hidden />{stars}/{most}<span className="sr-only"> stars</span></span>
      </header>
      <div style={{ position: 'relative' }}>
        <ol className={styles.stops}>{unit.stops.map((stop, place) => <StopNode key={stop.id} stop={stop} wind={WIND[place % WIND.length] * swing} />)}</ol>
        <span className={styles.beside} style={swing < 0 ? { right: '8%' } : { left: '8%' }} aria-hidden><Mascot mood={MOODS[index % MOODS.length]} size={110} /></span>
      </div>
    </section>
  );
}

/** The way through: every unit, one under the other, with one thing to do next. */
export default function CoursePath({ course: { units } }: { course: Course }) {
  const theirs = units.filter(({ own }) => own).length;
  return <div className={styles.course}>{units.map((unit, index) => <UnitPart key={unit.id} unit={unit} index={index} number={index - theirs + 1} />)}</div>;
}
