import Link from 'next/link';
import Button from '@campus/ui/Button';
import type { PlanItem } from '@/lib/season/plan';
import { cn, formatDateTime } from '@campus/core/utils';
import appStyles from '@/app/(app)/app.module.css';
import styles from './season.module.css';

export default function PlanList({ plan }: { plan: PlanItem[] }) {
  if (plan.length === 0) return <p className={appStyles.miniEmpty}>Nothing pressing today. Rest counts as preparation.</p>;
  return (
    <ul className={styles.planList}>
      {plan.map((item) => (
        <li key={item.id} className={styles.planItem}>
          <span className={cn(styles.planMark, item.urgent && styles.planUrgent)} aria-hidden />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className={appStyles.miniTitle}>
              {item.urgent && <span className="sr-only">Soon: </span>}
              {item.title}
            </div>
            <div className={appStyles.miniMeta}>{[item.at && formatDateTime(item.at), item.detail].filter(Boolean).join(' · ')}</div>
          </div>
          <Link href={item.href} aria-label={`${item.action}: ${item.title}`}>
            <Button size="sm" variant="soft" tabIndex={-1}>
              {item.action}
            </Button>
          </Link>
        </li>
      ))}
    </ul>
  );
}
