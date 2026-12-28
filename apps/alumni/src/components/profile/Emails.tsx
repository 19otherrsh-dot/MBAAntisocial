'use client';

import LoadProblem from '@campus/ui/LoadProblem';
import { Switch } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';

export default function Emails() {
  const toast = useToast();
  const { data, error, mutate } = useApiQuery<{ email: boolean }>('/api/me/emails');
  const set = (email: boolean) => {
    mutate(() => ({ email }));
    api.patch('/api/me/emails', { email }).catch((error) => { mutate(() => ({ email: !email })); toast.error('That was not saved', errorMessage(error)); });
  };
  if (!data) return <LoadProblem error={error} />;
  return (
    <section className={styles.card} aria-labelledby="email-me">
      <h2 id="email-me" className={styles.section}>Email me</h2>
      <Switch label="About my tickets, membership and requests" hint="Receipts and news about an event you booked. All of it is also under the bell." checked={data.email} onChange={set} />
    </section>
  );
}
