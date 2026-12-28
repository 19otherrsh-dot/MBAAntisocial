'use client';

import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { PledgeList } from '@campus/core/giving/office';
import { RHYTHM_META } from '@campus/core/giving/rhythm';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Chip, EmptyState } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import styles from '@/app/(app)/app.module.css';

const PATH = '/api/office/giving/pledges';

export default function Pledges() {
  const [show, setShow] = useState('active');
  const { data, error, mutate } = useApiQuery<PledgeList>(PATH, { show });
  const more = useButtonAction(async () => {
    const next = await api.get<PledgeList>(PATH, { show, page: data!.pagination.page + 1 });
    mutate((current) => ({ ...next, pledges: [...current.pledges, ...next.pledges] }));
  });
  return (
    <>
      <p className={styles.hint}>People are reminded three days before a gift is due, on the day, and once more two weeks later. After that, a call from you does more than another email.</p>
      <div className={styles.two}><Select label="Show" value={show} onChange={(event) => setShow(event.target.value)} options={[{ value: 'active', label: 'Going on' }, { value: 'late', label: 'Late' }, { value: 'done', label: 'Kept' }, { value: 'stopped', label: 'Stopped' }]} /></div>
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
      {data?.pledges.length === 0 && <EmptyState art={<CalendarClock size={28} />} title="None here" body="People can promise to give later, in parts, or regularly." />}
      {data && data.pledges.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.cards}`}>
            <thead><tr><th scope="col">Who</th><th scope="col">For</th><th scope="col">What</th><th scope="col">So far</th><th scope="col">Next</th></tr></thead>
            <tbody>
              {data.pledges.map((pledge) => (
                <tr key={pledge.id}>
                  <td><strong>{pledge.name}</strong><br /><span className={styles.hint}>{pledge.email}</span></td>
                  <td>{pledge.appeal}</td>
                  <td>{inRupees(pledge.amount)}{pledge.times !== 1 && ` ${RHYTHM_META[pledge.every].each}`} {pledge.auto && <Chip outline>By their bank</Chip>}</td>
                  <td data-label="So far:">{pledge.times ? `${pledge.given} of ${pledge.times}` : pledge.given}</td>
                  <td>{pledge.nextOn && <>{formatDate(pledge.nextOn)} {pledge.late && <Chip tone="amber">Late</Chip>}</>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.pagination.hasMore && <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>}
    </>
  );
}
