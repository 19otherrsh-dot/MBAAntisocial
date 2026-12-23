'use client';

import type { CurrentOpening } from '@campus/core/referrals/service';
import { timeAgo } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import styles from '@/app/(app)/app.module.css';

/** The openings students can see now. Nothing is checked before it goes up, so staff can take one down. */
export default function Openings() {
  const { data, error, refetch } = useApiQuery<{ openings: CurrentOpening[] }>('/api/office/openings');
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  if (error) return <Banner variant="danger">{error}</Banner>;
  if (!data) return <div className="skeleton" style={{ height: 80 }} />;
  if (data.openings.length === 0) return <p className={styles.hint}>No referral openings are up right now.</p>;
  const takeDown = async ({ _id, title }: CurrentOpening) => {
    if (!(await confirm({ title: `Take down ${title}?`, body: 'Nobody else can ask. Requests already made carry on. This goes in the activity log.', confirmLabel: 'Take it down', destructive: true }))) return;
    await api.post('/api/office/openings', { id: _id }).then(() => { toast.success('Taken down'); refetch(); }, (caught) => toast.error('That did not go through', errorMessage(caught)));
  };
  return (
    <>
      <h3 className={styles.hint}>Referral openings students can see</h3>
      {data.openings.map((opening) => (
        <div key={opening._id} className="row gap-3 wrap">
          <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{opening.title}, {opening.company} <span className={styles.hint}>from {opening.author}, {timeAgo(opening.createdAt)}</span></span>
          <Button size="sm" variant="ghost" aria-label={`Take down ${opening.title}`} onClick={() => takeDown(opening)}>Take down</Button>
        </div>
      ))}
      {dialog}
    </>
  );
}
