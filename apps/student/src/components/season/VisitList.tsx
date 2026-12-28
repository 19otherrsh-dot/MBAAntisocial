import Link from 'next/link';
import { Chip } from '@campus/ui/Display';
import { SEASON_AUDIENCE_LABEL, VISIT_KIND_META } from '@campus/core/constants';
import { cn, formatDayLabel, formatTime } from '@campus/core/utils';
import appStyles from '@/app/(app)/app.module.css';
import type { Visit } from './types';
import styles from './season.module.css';

/** Company visits, grouped by day. `actions` is where staff get their edit buttons. */
export default function VisitList({ visits, actions }: { visits: Visit[]; actions?: (visit: Visit) => React.ReactNode }) {
  const days = new Map<string, Visit[]>();
  for (const visit of visits) {
    const key = new Date(visit.startsAt).toDateString();
    days.set(key, [...(days.get(key) ?? []), visit]);
  }

  return (
    <>
      {[...days].map(([key, dayVisits]) => (
        <div key={key}>
          <h4 className={styles.day}>{formatDayLabel(dayVisits[0].startsAt)}</h4>
          {dayVisits.map((visit) => (
            <div key={visit._id} className={appStyles.miniRow} style={{ flexWrap: 'wrap' }}>
              <Link href={`/companies/${visit.companyKey}`} className="grow" style={{ minWidth: 180 }}>
                <div className={cn(appStyles.miniTitle, visit.cancelled && styles.cancelled)}>{visit.company}</div>
                <div className={appStyles.miniMeta}>
                  {[
                    formatTime(visit.startsAt),
                    visit.venue,
                    visit.audience !== 'all' && SEASON_AUDIENCE_LABEL[visit.audience],
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                {visit.note && <div className={appStyles.miniMeta}>{visit.note}</div>}
              </Link>
              {/* Kept together, so that no lone button ends up on a line of its own. */}
              <div className="row gap-2" style={{ flexShrink: 0 }}>
                {visit.cancelled ? (
                  <Chip tone="rose">Cancelled</Chip>
                ) : (
                  <>
                    <Chip tone={VISIT_KIND_META[visit.kind].tone}>{VISIT_KIND_META[visit.kind].label}</Chip>
                    {visit.tracking && <Chip outline>On your list</Chip>}
                  </>
                )}
                {actions?.(visit)}
              </div>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
