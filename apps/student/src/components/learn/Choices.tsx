'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { Choose, Fill, Judge } from '@campus/core/lessons/types';
import { GAP } from '@campus/core/lessons/types';
import { cn } from '@campus/core/utils';
import { mixed } from './run';
import styles from './learn.module.css';

interface Asked<Kind, Value> {
  item: Kind;
  value: Value | null;
  /** Once it is marked, nothing can be changed. */
  marked: boolean;
  onChange: (value: Value) => void;
}

interface Option<Value> { value: Value; label: string; right: boolean }

/** A few answers, of which one is right. The numbers are keys as well. */
function Options<Value extends number | boolean>({ options, value, marked, onChange, side }: Pick<Asked<never, Value>, 'value' | 'marked' | 'onChange'> & { options: ReadonlyArray<Option<Value>>; side?: boolean }) {
  return (
    <div className={cn(styles.options, side && styles.optionsSide)} role="group" aria-label="Answers">
      {options.map(({ value: own, label, right }, index) => {
        const chosen = own === value;
        return (
          <button
            key={label} type="button" data-option={index + 1} aria-pressed={chosen} aria-disabled={marked}
            className={cn(styles.option, chosen && styles.optionChosen, marked && right && styles.optionRight, marked && chosen && !right && styles.optionWrong)}
            onClick={() => { if (!marked) onChange(own); }}
          >
            <span className={styles.optionKey} aria-hidden>{marked && right ? <Check size={15} strokeWidth={3} /> : marked && chosen ? <X size={15} strokeWidth={3} /> : index + 1}</span>
            <span>{label}</span>
            {marked && right && <span className="sr-only">, the right answer</span>}
          </button>
        );
      })}
    </div>
  );
}

const useOptions = (options: readonly string[]): Array<Option<number>> => {
  const [places] = useState(() => mixed(options.length));
  return places.map((place) => ({ value: place, label: options[place], right: place === 0 }));
};

export function ChooseOne({ item, ...rest }: Asked<Choose, number>) {
  return <Options options={useOptions(item.options)} {...rest} />;
}

export function TrueOrFalse({ item, ...rest }: Asked<Judge, boolean>) {
  return <Options side options={[{ value: true, label: 'True', right: item.so }, { value: false, label: 'False', right: !item.so }]} {...rest} />;
}

/** The sentence, with whatever was picked standing in the gap. */
export function FillGap({ item, ...rest }: Asked<Fill, number>) {
  const [before, afterGap] = item.text.split(GAP);
  const picked = rest.value === null ? null : item.options[rest.value];
  return (
    <>
      <p className={styles.sentence}>
        {before}
        <span className={cn(styles.gap, picked && styles.gapFilled)}>{picked ?? <span className="sr-only">blank</span>}</span>
        {afterGap}
      </p>
      <Options options={useOptions(item.options)} {...rest} />
    </>
  );
}
