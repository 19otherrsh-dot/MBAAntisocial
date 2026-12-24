'use client';

import Link from 'next/link';
import { Gift } from 'lucide-react';
import type { AppealView } from '@campus/core/giving/read';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate, pluralise } from '@campus/core/utils';
import { Banner, Chip, EmptyState, Progress } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useViewer } from '@/lib/client/viewer';
import styles from './giving.module.css';
import Head from '../office/Head';

/** How far along, in words and a bar. With no target there is nothing to be far along. */
export function Raised({ appeal: { raised, goal, givers } }: { appeal: Pick<AppealView, 'raised' | 'goal' | 'givers'> }) {
  return (
    <div className="stack gap-2">
      <p><span className={styles.raised}>{inRupees(raised)}</span>{goal > 0 && <span className={styles.year}> of {inRupees(goal)}</span>}</p>
      {goal > 0 && <Progress value={Math.min(raised, goal)} max={goal} label="Raised" />}
      <p className={styles.year}>{givers === 0 ? 'Be the first to give' : `${pluralise(givers, 'person', 'people')} so far`}</p>
    </div>
  );
}

export default function Giving() {
  const { college } = useViewer();
  const { data, error } = useApiQuery<{ appeals: AppealView[] }>('/api/giving');
  return (
    <>
      <Head title="Give" body={`What ${college} is raising money for. It goes straight into the college’s own account.`} />
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 240 }} />}
      {data?.appeals.length === 0 && <EmptyState art={<Gift size={28} />} title="Nothing to give to yet" body="When your college opens an appeal, it shows up here." />}
      <div className={styles.appeals}>
        {data?.appeals.map((appeal) => (
          <Link key={appeal.id} href={`/giving/${appeal.id}`} className={styles.appeal} aria-label={appeal.title}>
            <div className="row gap-2"><strong className="grow">{appeal.title}</strong>{!appeal.taking && <Chip>Closed</Chip>}</div>
            {appeal.about && <p className={styles.clip}>{appeal.about}</p>}
            <div style={{ marginTop: 'auto' }}><Raised appeal={appeal} /></div>
            {appeal.taking && appeal.endsAt && <p className={styles.year}>Until {formatDate(appeal.endsAt)}</p>}
          </Link>
        ))}
      </div>
    </>
  );
}
