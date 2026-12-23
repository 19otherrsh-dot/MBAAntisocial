import styles from './insights.module.css';

export interface Bar {
  label: string;
  value: number;
  /** What the number counts, when it is not people. */
  unit?: string;
  /** Said after the number, e.g. a share. */
  note?: string;
}

const number = (value: number) => value.toLocaleString('en-IN');

/** Amounts to compare, all drawn against the same largest one. The words and numbers are the data; the bars are for show. */
export function Bars({ bars, max }: { bars: readonly Bar[]; max: number }) {
  return (
    <dl className={styles.bars}>
      {bars.map(({ label, value, unit, note }) => (
        <div key={label} style={{ display: 'contents' }}>
          <dt>{label}</dt>
          <dd className={styles.number}>{number(value)}{unit}{note && <small>{note}</small>}</dd>
          <dd className={styles.track} aria-hidden="true">{value > 0 && <div className={styles.fill} style={{ width: `${(value / Math.max(max, 1)) * 100}%` }} />}</dd>
        </div>
      ))}
    </dl>
  );
}

const nameOf = (month: string, style: 'short' | 'long') =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: style, timeZone: 'UTC', ...(style === 'long' ? { year: 'numeric' } : {}) });

/** One number a month. The busiest and the latest are labelled; the rest say theirs when pointed at. */
export function Months({ months, label }: { months: ReadonlyArray<{ month: string; count: number }>; label: string }) {
  const max = Math.max(1, ...months.map((month) => month.count));
  const busiest = months.findIndex((month) => month.count === max);
  return (
    <ol className={styles.columns} aria-label={label}>
      {months.map(({ month, count }, i) => (
        <li key={month} className={styles.column} title={`${nameOf(month, 'long')}: ${number(count)}`}>
          <span className="sr-only">{nameOf(month, 'long')}: {number(count)}</span>
          <span className={styles.slot} aria-hidden="true">
            <span className={`${styles.cap} ${count > 0 && (i === busiest || i === months.length - 1) ? styles.capShown : ''}`}>{number(count)}</span>
            {count > 0 && <span className={styles.bar} style={{ height: `${Math.max(2, (count / max) * 112)}px` }} />}
          </span>
          <span className={styles.name} aria-hidden="true">{nameOf(month, 'short')}</span>
        </li>
      ))}
    </ol>
  );
}
