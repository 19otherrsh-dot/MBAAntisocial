'use client';

import { useState } from 'react';
import { Hourglass } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import College, { type CollegeChoice } from '@campus/ui/College';
import { Banner } from '@campus/ui/Display';
import Button from '@campus/ui/Button';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useViewer } from '@/lib/client/viewer';
import { leave } from '@/lib/client/leave';
import app from '@/app/(app)/app.module.css';
import RequestFields, { type RequestDetails } from './RequestFields';
import { Wordmark } from './Logo';
import SignOutButton from './SignOut';
import LeaveOrExport from './LeaveOrExport';
import styles from './shell.module.css';

interface OwnRequest {
  status: 'waiting' | 'approved' | 'declined' | null;
  gradYear: number | null;
  programme: string;
  rollNumber: string;
  note: string;
}

/** For someone who says they graduated here and whom the college has not confirmed. */
export default function Waiting({ brand, colleges }: { brand: { name: string; logoUrl: string } | null; colleges: CollegeChoice[] }) {
  const viewer = useViewer();
  const { data, error, refetch } = useApiQuery<OwnRequest>('/api/me/request');
  return (
    <>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Wordmark />
          <div className={styles.end}>
            <College brand={brand} colleges={colleges} />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className={styles.main}>
        <div className={app.narrow}>
          <div>
            <h1 style={{ fontSize: 'var(--t-2xl)', letterSpacing: '-0.025em' }}>Almost there, {viewer.name.split(' ')[0]}</h1>
            <p className="muted" style={{ marginTop: 'var(--s-2)', lineHeight: 1.6 }}>
              {viewer.college} needs to confirm that you graduated there before you can see its alumni, or they can see you.
            </p>
          </div>
          <LoadProblem error={error} />
          {data?.status === 'waiting' && (
            <Banner variant="info" icon={<Hourglass size={16} />} title="Your request is in">
              People from your batch and the alumni office can see it. We will email {viewer.email} as soon as someone answers.
            </Banner>
          )}
          {data?.status === 'declined' && (
            <Banner variant="warning" title="Your college could not confirm you">
              Check the details below and ask again, or contact the alumni office.
            </Banner>
          )}
          {data && <Ask key={data.status} initial={data} onSent={refetch} />}
          <LeaveOrExport onDeleted={() => leave('/')} />
        </div>
      </main>
    </>
  );
}

function Ask({ initial, onSent }: { initial: OwnRequest; onSent: () => void }) {
  const [details, setDetails] = useState<RequestDetails>({
    gradYear: initial.gradYear ? String(initial.gradYear) : '', programme: initial.programme, rollNumber: initial.rollNumber, note: initial.note,
  });
  const send = useAction(async () => {
    await api.post('/api/me/request', details);
    onSent();
  });
  return (
    <form className={app.card} onSubmit={(event) => { event.preventDefault(); void send.run(); }}>
      <h2 className={app.section}>{initial.status === 'waiting' ? 'What you told us' : 'Help your college recognise you'}</h2>
      {send.error && Object.keys(send.fieldErrors).length === 0 && <Banner variant="danger">{send.error}</Banner>}
      <RequestFields value={details} onChange={setDetails} errors={send.fieldErrors} />
      <div><Button type="submit" loading={send.pending}>{initial.status === 'waiting' ? 'Update my request' : 'Ask to be confirmed'}</Button></div>
    </form>
  );
}
