import styles from './practice.module.css';

/** Marks out of five, line by line. */
export default function Scores({ rows }: { rows: ReadonlyArray<{ key: string; label: string; value: number | null; note?: string }> }) {
  return (
    <dl className={styles.scores}>
      {rows.map(({ key, label, value, note }) => (
        <div key={key} style={{ display: 'contents' }}><dt>{label}</dt><dd>{value === null ? '—' : `${value} / 5`} {note && <small>{note}</small>}</dd></div>
      ))}
    </dl>
  );
}
