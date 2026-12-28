'use client';

import type { MyMembership, PlanView } from '@campus/core/dues/service';
import { rupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Chip } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import { goPay } from '@/lib/client/pay';
import { useViewer } from '@/lib/client/viewer';
import styles from '@/app/(app)/app.module.css';
import Head from '../office/Head';

export default function Membership() {
  const viewer = useViewer();
  const { data, error, refetch } = useApiQuery<MyMembership>('/api/membership');
  return (
    <>
      <Head title="Membership" body={`Being a member of the alumni association of ${viewer.college}.`} />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 240 }} />}
      {data && (
        <div className={styles.stack}>
          {data.member && <Standing member={data.member} />}
          {!viewer.isAlum && <p className={styles.hint}>Membership is for people who graduated from here. You are here as staff.</p>}
          {viewer.isAlum && !data.member?.lifetime && <Plans plans={data.plans} renewing={Boolean(data.member)} onJoined={refetch} />}
        </div>
      )}
    </>
  );
}

function Standing({ member }: { member: NonNullable<MyMembership['member']> }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const replace = useAction(async () => {
    if (!(await confirm({ title: 'Get a new card?', body: 'Copies and pictures of the old one stop working at once. Your member number stays the same.', confirmLabel: 'Replace it' }))) return;
    await api.patch('/api/membership');
    toast.success('Card replaced');
  });
  return (
    <section className={`${styles.card} ${styles.narrow}`} aria-labelledby="standing">
      <div className={styles.cardHead}>
        <div>
          <h2 id="standing" className={styles.section}>{member.lifetime ? 'Member for life' : member.current ? `Member until ${formatDate(member.endsAt!)}` : `Your membership ended on ${formatDate(member.endsAt!)}`}</h2>
          <p className={styles.hint}>Member number {member.number}</p>
        </div>
        <Chip tone={member.current ? 'teal' : 'amber'}>{member.current ? 'Current' : 'Ended'}</Chip>
      </div>
      {replace.error && <Banner variant="danger">{replace.error}</Banner>}
      <div className="row gap-2 wrap">
        <ButtonLink href="/membership/card">Show card</ButtonLink>
        <Button variant="ghost" loading={replace.pending} onClick={() => replace.run()}>Replace card</Button>
      </div>
      <details>
        <summary className={styles.hint} style={{ cursor: 'pointer' }}>History</summary>
        <ul className={styles.hint} style={{ marginTop: 'var(--s-2)', paddingLeft: 'var(--s-4)' }}>
          {member.terms.map((term) => <li key={term.id}>{term.plan}: {formatDate(term.from)} {term.to ? `to ${formatDate(term.to)}` : 'on'}</li>)}
        </ul>
      </details>
      {dialog}
    </section>
  );
}

function Plans({ plans, renewing, onJoined }: { plans: PlanView[]; renewing: boolean; onJoined: () => void }) {
  const toast = useToast();
  const take = useAction(async (plan: PlanView) => {
    const { payment } = await api.post<{ payment?: string }>('/api/membership', { plan: plan.id });
    if (payment) return goPay(payment);
    toast.success('You are a member');
    onJoined();
  });
  if (plans.length === 0) return <p className={styles.hint}>Your alumni office has not opened membership here yet.</p>;
  return (
    <section className={styles.stack} aria-labelledby="plans">
      <h2 id="plans" className={styles.section}>{renewing ? 'Renew' : 'Become a member'}</h2>
      {take.error && <Banner variant="danger">{take.error}</Banner>}
      <div className={styles.people}>
        {plans.map((plan) => (
          <div key={plan.id} className={styles.card}>
            <div>
              <h3 className={styles.section}>{plan.name}</h3>
              <p>{rupees(plan.price)} <span className={styles.hint}>{plan.kind === 'lifetime' ? 'once, for life' : 'for a year'}</span></p>
            </div>
            {plan.about && <p className={styles.hint} style={{ whiteSpace: 'pre-line' }}>{plan.about}</p>}
            <div style={{ marginTop: 'auto' }}><Button disabled={take.pending} aria-label={`${renewing ? 'Renew with' : 'Join with'} ${plan.name}`} onClick={() => take.run(plan)}>{renewing ? 'Renew' : 'Join'}</Button></div>
          </div>
        ))}
      </div>
      <p className={styles.hint}>Nothing renews by itself. We remind you before a year runs out.{renewing ? ' Renewing early adds a year to the end.' : ''}</p>
    </section>
  );
}
