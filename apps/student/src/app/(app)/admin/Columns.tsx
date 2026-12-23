import styles from './engagement.module.css';

export interface ColumnPoint {
  key: string;
  /** Under the axis. */
  label: string;
  value: number;
  /** The full sentence, for hover and screen readers. */
  description: string;
}

/** A small column chart. Only the latest value is labelled; hover gives the rest. */
export default function Columns({ points, label }: { points: ColumnPoint[]; label: string }) {
  const peak = Math.max(1, ...points.map((point) => point.value));
  const latest = points.length - 1;
  return (
    <>
      <div className={styles.columns} role="list" aria-label={label}>
        {points.map((point, index) => (
          <div key={point.key} className={styles.column} role="listitem" tabIndex={0} aria-label={point.description}>
            <span className={styles.tooltip} aria-hidden>
              {point.description}
            </span>
            {index === latest && <span className={styles.columnValue}>{point.value}</span>}
            <span className={styles.bar} style={{ height: `${(point.value / peak) * 85}%` }} />
          </div>
        ))}
      </div>
      <div className={styles.axis} aria-hidden>
        {points.map((point) => (
          <span key={point.key}>{point.label}</span>
        ))}
      </div>
    </>
  );
}
