'use client';

import { useEffect, useRef, useState } from 'react';
import type { Match } from '@campus/core/lessons/types';
import { cn } from '@campus/core/utils';
import { playSound } from '@/lib/client/sound';
import { mixed } from './run';
import styles from './learn.module.css';

type Side = 0 | 1;
type Tried = [left: number, right: number];
const SHAKE_MS = 450;

/** One from each side makes a pair. It marks itself: once all are found, it is done. */
export default function FindPairs({ item, onFound }: { item: Match; onFound: (tries: Tried[]) => void }) {
  const [columns] = useState(() => [mixed(item.pairs.length), mixed(item.pairs.length)] as const);
  const [held, setHeld] = useState<{ side: Side; place: number } | null>(null);
  const [tries, setTries] = useState<Tried[]>([]);
  const [slip, setSlip] = useState<Tried | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const found = new Set(tries.filter(([left, right]) => left === right).map(([left]) => left));

  const tap = (side: Side, place: number) => {
    if (found.has(place) || slip) return;
    if (!held || held.side === side) {
      playSound('tap');
      setHeld(held?.side === side && held.place === place ? null : { side, place });
      return;
    }
    const tried: Tried = side === 1 ? [held.place, place] : [place, held.place];
    const next = [...tries, tried];
    setHeld(null);
    setTries(next);
    if (tried[0] !== tried[1]) {
      playSound('wrong');
      setSlip(tried);
      timer.current = setTimeout(() => setSlip(null), SHAKE_MS);
    } else if (found.size + 1 === item.pairs.length) onFound(next);
    else playSound('xp');
  };

  return (
    <>
      <div className={styles.pairs}>
        {([0, 1] as const).map((side) => (
          <div key={side} className={styles.pairColumn} role="group" aria-label={side === 0 ? 'First half' : 'Second half'}>
            {columns[side].map((place) => {
              const isFound = found.has(place);
              return (
                <button
                  key={place} type="button" aria-pressed={held?.side === side && held.place === place} aria-disabled={isFound}
                  className={cn(styles.pair, held?.side === side && held.place === place && styles.optionChosen, isFound && styles.pairFound, slip?.[side] === place && styles.pairSlip)}
                  onClick={() => tap(side, place)}
                >
                  {item.pairs[place][side]}{isFound && <span className="sr-only">, matched</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">{slip ? 'Not a pair. Try another.' : tries.length > 0 ? `${found.size} of ${item.pairs.length} found.` : ''}</p>
    </>
  );
}
