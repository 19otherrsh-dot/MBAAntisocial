'use client';

import { useId } from 'react';
import styles from './giving.module.css';

/** A question with a few answers, and none of them chosen for you. */
export default function Choice<T extends string>({ label, hint, value, onChange, options, error }: { label: string; hint?: string; value: T | null; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; label: string }>; error?: string }) {
  const name = useId();
  return (
    <fieldset className={styles.choices}>
      <legend>{label}</legend>
      <div className={styles.options}>
        {options.map((option) => (
          <label key={option.value} className={styles.option}>
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : hint && <p className={styles.year}>{hint}</p>}
    </fieldset>
  );
}
