'use client';

import CollegePlan from '@campus/ui/billing/CollegePlan';
import StepUpGate from '@campus/ui/security/StepUpGate';
import AiUsage from './AiUsage';
import College from './College';
import Invitations from './Invitations';
import Engagement from './Engagement';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { EmptyState, Segmented } from '@campus/ui/Display';
import { useMe } from '@/lib/client/me';
import styles from '../app.module.css';
import AuditTrail from './AuditTrail';
import Competitions from './Competitions';
import People from './People';

const TABS = [
  { value: 'people', label: 'People' },
  { value: 'engagement', label: 'Engagement' },
  { value: 'ai', label: 'AI usage' },
  { value: 'comps', label: 'Competitions' },
  { value: 'college', label: 'College' },
  { value: 'plan', label: 'Plan' },
  { value: 'audit', label: 'Audit log' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export default function AdminPage() {
  return (
    <StepUpGate>
      <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
        <Admin />
      </Suspense>
    </StepUpGate>
  );
}

function Admin() {
  const { me } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get('tab');
  const tab: Tab = TABS.find((entry) => entry.value === requested)?.value ?? 'people';

  if (me && me.role !== 'admin') {
    return (
      <EmptyState
        art={<ShieldAlert size={40} strokeWidth={1.4} />}
        title="Admins only"
        body="This console is for your institute's administrators."
      />
    );
  }

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Admin</h2>
          <p className={styles.pageSubtitle}>
            {me?.campus} · people, roles, the competition calendar, and the audit trail.
          </p>
        </div>
      </div>

      <Segmented
        ariaLabel="Admin section"
        value={tab}
        onChange={(next) => router.replace(`/admin?tab=${next}`, { scroll: false })}
        options={[...TABS]}
      />

      {tab === 'people' && (
        <>
          <Invitations college={me?.campus ?? 'your college'} />
          <People />
        </>
      )}
      {tab === 'engagement' && <Engagement />}
      {tab === 'ai' && <AiUsage />}
      {tab === 'comps' && <Competitions />}
      {tab === 'college' && <College />}
      {tab === 'plan' && <CollegePlan />}
      {tab === 'audit' && <AuditTrail />}
    </>
  );
}
