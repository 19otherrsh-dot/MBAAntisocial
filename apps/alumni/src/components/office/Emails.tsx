'use client';

import { useState } from 'react';
import { Mail, Plus } from 'lucide-react';
import { formatDateTime, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { CampaignRow } from '@/lib/mail/campaigns';
import { MAIL_KIND_COPY } from '@/lib/mail/kinds';
import styles from '@/app/(app)/app.module.css';
import EmailEditor from './EmailEditor';
import Head from './Head';

const STATUS: Record<CampaignRow['status'], { label: string; tone?: 'teal' | 'amber' }> = {
  sending: { label: 'Sending', tone: 'amber' }, paused: { label: 'Waiting', tone: 'amber' }, sent: { label: 'Sent', tone: 'teal' }, stopped: { label: 'Stopped' },
};

export default function Emails() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data, error, refetch } = useApiQuery<{ emails: CampaignRow[] }>('/api/office/emails');
  const [writing, setWriting] = useState(false);
  const act = async (id: string, action: 'stop' | 'resume') => {
    if (action === 'stop' && !(await confirm({ title: 'Stop sending?', body: 'People who already got it have it. Nobody else will.', confirmLabel: 'Stop it', destructive: true }))) return;
    try {
      await api.post('/api/office/emails', { action, id });
      refetch();
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    }
  };

  if (writing) return <EmailEditor onLeave={(sent) => { setWriting(false); if (sent) { toast.success('On its way'); refetch(); } }} />;
  return (
    <>
      <Head title="Email" body="Invite people on your list, or send news to members who asked for it. Nobody gets more than four a month.">
        <Button variant="secondary" onClick={refetch}>Refresh</Button>
        <Button icon={<Plus size={16} />} onClick={() => setWriting(true)}>Write an email</Button>
      </Head>
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data?.emails.length === 0 && <EmptyState art={<Mail size={28} />} title="Nothing sent yet" body="Start by inviting the people on your list." />}
      <div className={styles.stack}>
        {data?.emails.map((email) => (
          <article key={email.id} className={styles.card} aria-label={email.subject}>
            <div className={styles.cardHead}>
              <div>
                <h2 className={styles.section}>{email.subject}</h2>
                <p className={styles.hint}>{MAIL_KIND_COPY[email.kind].label} · {email.audience} · {email.by}, {formatDateTime(email.at)}</p>
              </div>
              <Chip tone={STATUS[email.status].tone}>{STATUS[email.status].label}</Chip>
            </div>
            {email.note && <p className={styles.hint}>{email.note}</p>}
            <p>{[
              `Sent to ${pluralise(email.counts.sent, 'person', 'people')}`,
              email.counts.skipped && `${email.counts.skipped.toLocaleString('en-IN')} skipped`,
              email.counts.bounced && `${email.counts.bounced.toLocaleString('en-IN')} did not arrive`,
              email.counts.complained && `${email.counts.complained.toLocaleString('en-IN')} marked it as spam`,
            ].filter(Boolean).join(', ')}.</p>
            {email.stuck && <Banner variant="danger" action={<Button size="sm" onClick={() => act(email.id, 'resume')}>Carry on</Button>}>The email service would not take it. It carries on from where it stopped, and nobody gets it twice.</Banner>}
            {(email.status === 'sending' || email.status === 'paused') && <div><Button size="sm" variant="secondary" onClick={() => act(email.id, 'stop')}>Stop sending</Button></div>}
          </article>
        ))}
      </div>
      {dialog}
    </>
  );
}
