'use client';

import { useId } from 'react';
import { Check, Circle } from 'lucide-react';
import Button from './Button';
import ButtonLink from './ButtonLink';
import { Progress } from './Display';
import styles from './ui.module.css';

export interface ChecklistItem {
  title: string;
  why: string;
  href: string;
  action: string;
  done: boolean;
}

/** First things first, in order, ticked by what has happened. Gone once everything on it is done. */
export default function Checklist({ title, items, onHide }: { title: string; items: readonly ChecklistItem[]; onHide?: () => void }) {
  const id = useId();
  const done = items.filter((item) => item.done).length;
  if (done === items.length) return null;
  const next = items.findIndex((item) => !item.done);
  return (
    <section className={styles.checklist} aria-labelledby={id}>
      <div className="row gap-3 wrap">
        <h2 id={id} className={`${styles.checklistTitle} grow`}>{title}</h2>
        <span className={styles.checklistNote}>{done} of {items.length} done</span>
        {onHide && <Button size="sm" variant="ghost" onClick={onHide}>Hide this</Button>}
      </div>
      <Progress value={done} max={items.length} label={title} />
      <ol className={styles.checklistItems}>
        {items.map((item, index) => (
          <li key={item.title}>
            {item.done ? <Check size={18} aria-hidden="true" style={{ color: 'var(--teal-text)' }} /> : <Circle size={18} aria-hidden="true" style={{ color: 'var(--line-strong)' }} />}
            <div className="grow">
              <strong>{item.title}</strong>{item.done && <span className="sr-only"> (done)</span>}
              {!item.done && <p className={styles.checklistNote}>{item.why}</p>}
            </div>
            {!item.done && <ButtonLink href={item.href} size="sm" variant={index === next ? 'primary' : 'secondary'}>{item.action}</ButtonLink>}
          </li>
        ))}
      </ol>
    </section>
  );
}
