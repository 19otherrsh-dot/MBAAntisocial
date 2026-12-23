import { Progress } from '@campus/ui/Display';
import { METRIC_META, type Metric } from '@campus/core/plans/registry';
import styles from './college.module.css';

export interface UsageLine {
  metric: Metric;
  used: number;
  limit: number;
}

const figure = (value: number) => value.toLocaleString('en-IN');

/** What a college uses, against what it is allowed. */
export default function UsageBars({ usage }: { usage: UsageLine[] }) {
  return (
    <ul className={styles.usage}>
      {usage.map(({ metric, used, limit }) => {
        const { label, period } = METRIC_META[metric];
        const share = limit > 0 ? used / limit : 1;
        return (
          <li key={metric}>
            <div className={styles.usageHead}>
              <span>
                {label} <span className="dim">{period}</span>
              </span>
              <span className="tnum">
                {figure(used)} of {figure(limit)}
              </span>
            </div>
            <Progress value={used} max={limit} tone={share >= 1 ? 'rose' : share >= 0.8 ? 'amber' : undefined} label={`${label}: ${figure(used)} of ${figure(limit)}`} />
          </li>
        );
      })}
    </ul>
  );
}
