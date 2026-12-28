import { cn } from '@campus/core/utils';
import styles from './rows.module.css';

/** A list of like things, one panel with a line for each. Easier to run an eye down than a card apiece. */
export function Rows({ children, label }: { children: React.ReactNode; label?: string }) {
  return <ul className={styles.rows} aria-label={label}>{children}</ul>;
}

interface RowProps {
  /** Who or what it is, at a glance: a face, an icon. */
  lead?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  /** The one figure or action people came for, at the end of the line. */
  aside?: React.ReactNode;
  /** The end of the line is wide, so on a phone it goes under the words. */
  wide?: boolean;
  /** Anything longer, under both. */
  children?: React.ReactNode;
  className?: string;
  /** What a screen reader calls the line, when its words are more than its name. */
  name?: string;
}

export function Row({ lead, title, meta, aside, wide, children, className, name }: RowProps) {
  return (
    <li className={cn(styles.row, wide && styles.wide, className)} aria-label={name}>
      {lead && <div className={styles.lead}>{lead}</div>}
      <div className={styles.words}>
        <div className={styles.title}>{title}</div>
        {meta && <div className={styles.meta}>{meta}</div>}
        {children}
      </div>
      {aside && <div className={styles.aside}>{aside}</div>}
    </li>
  );
}

/** A figure with what it means under it, for the end of a row. */
export function Figure({ value, note }: { value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className={styles.figure}>
      <strong>{value}</strong>
      {note && <span>{note}</span>}
    </div>
  );
}
