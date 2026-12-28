'use client';

import { useState } from 'react';
import type { Order } from '@campus/core/lessons/types';
import { cn } from '@campus/core/utils';
import { playSound } from '@/lib/client/sound';
import { mixed } from './run';
import styles from './learn.module.css';

/** Tap each step to put it next. Tap it again to take it back. */
export default function PutInOrder({ item, value, marked, onChange }: { item: Order; value: number[] | null; marked: boolean; onChange: (value: number[]) => void }) {
  const [places] = useState(() => mixed(item.steps.length, 'sorted'));
  const put = value ?? [];
  const move = (next: number[]) => { if (!marked) { playSound('tap'); onChange(next); } };
  return (
    <div className={styles.ordering}>
      <ol className={styles.slots} aria-label="Your order">
        {item.steps.map((_, slot) => {
          const place = put[slot];
          return (
            <li key={slot} className={cn(styles.slot, place !== undefined && styles.slotFull)}>
              <span className={styles.slotNumber} aria-hidden>{slot + 1}</span>
              {place === undefined ? <span className="sr-only">Empty</span> : (
                <button type="button" aria-disabled={marked} className={cn(styles.step, marked && (place === slot ? styles.optionRight : styles.optionWrong))} onClick={() => move(put.filter((each) => each !== place))}>
                  {item.steps[place]}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {put.length < places.length && (
        <div className={styles.pool} role="group" aria-label="Still to place">
          {places.filter((place) => !put.includes(place)).map((place) => (
            <button key={place} type="button" className={styles.step} onClick={() => move([...put, place])}>{item.steps[place]}</button>
          ))}
        </div>
      )}
    </div>
  );
}
