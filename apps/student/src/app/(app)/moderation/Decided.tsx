'use client';

import Link from 'next/link';
import { History, Undo2 } from 'lucide-react';
import Button from '@campus/ui/Button';
import { EmptyState } from '@campus/ui/Display';
import LoadProblem from '@campus/ui/LoadProblem';
import ShowMore from '@campus/ui/ShowMore';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { nextPage, useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { REPORT_REASON_META } from '@campus/core/constants';
import { timeAgo } from '@campus/core/utils';
import { Row, Rows } from '@/components/rows/Rows';
import { useMe } from '@/lib/client/me';
import type { decidedCases } from '@/lib/moderation/queue';
import styles from './moderation.module.css';
import { DECISIONS, thingOf } from './words';

type Page = Awaited<ReturnType<typeof decidedCases>>;
type Settled = Page['decided'][number];

/** What moderators have decided, so that a wrong call can be found and put right. */
export default function Decided() {
  const { data, error, refetch, mutate } = useApiQuery<Page>('/api/reports?show=decided');
  if (!data) return error ? <LoadProblem error={error} /> : <div className="skeleton" style={{ height: 240 }} />;
  if (data.decided.length === 0) return <EmptyState art={<History size={40} strokeWidth={1.4} />} title="Nothing decided yet" body="Each decision is kept here, with who made it and why." />;
  return (
    <>
      <Rows label="Decided">
        {data.decided.map((item) => <SettledRow key={item._id} item={item} onChanged={refetch} />)}
      </Rows>
      <ShowMore {...nextPage('/api/reports', { show: 'decided' }, { data, mutate }, 'decided')} />
    </>
  );
}

function SettledRow({ item, onChanged }: { item: Settled; onChanged: () => void }) {
  const { me } = useMe();
  const toast = useToast();
  const back = useButtonAction(async () => {
    await api.patch('/api/reports', { reportId: item._id, resolution: 'put_back' });
    toast.success('Put back', 'Everyone who could see it can again.');
    onChanged();
  });
  const { targetType, preview, reason, decision, undone } = item;
  return (
    <Row
      wide={item.canPutBack}
      title={<span className={styles.excerpt}>{[targetType === 'user' && preview.subject, preview.text].filter(Boolean).join(', ')}</span>}
      meta={
        <>
          {undone ? `Hidden by ${item.by}, put back by ${undone.by} ${timeAgo(undone.at)}` : `${DECISIONS[decision].done} by ${item.by}, ${timeAgo(item.at)}`}
          {` · ${thingOf(targetType, preview.subject)} · ${REPORT_REASON_META[reason].label}`}
        </>
      }
      aside={item.canPutBack && <Button size="sm" variant="secondary" icon={<Undo2 size={14} />} loading={back.pending} onClick={() => back.run()}>Put back</Button>}
    >
      {item.note && <p className={styles.report}><q>{item.note}</q></p>}
      {decision === 'suspend_user' && (
        <p className={styles.report}>{me?.role === 'admin' ? <>To let them back in, restore the account under <Link href="/admin">Admin</Link>.</> : 'An admin can let them back in.'}</p>
      )}
    </Row>
  );
}
