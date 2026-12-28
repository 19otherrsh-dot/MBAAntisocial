'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { EmptyState, Segmented } from '@campus/ui/Display';
import StepUpGate from '@campus/ui/security/StepUpGate';
import { MODERATOR_ROLES } from '@campus/core/constants';
import { useMe } from '@/lib/client/me';
import styles from '../app.module.css';
import Decided from './Decided';
import Figures from './Figures';
import Queue from './Queue';

const TABS = [
  { value: 'queue', label: 'Waiting', Part: Queue },
  { value: 'decided', label: 'Decided', Part: Decided },
  { value: 'figures', label: 'Figures', Part: Figures },
] as const;

/**
 * Where a college's moderators work.
 *
 * §11 makes moderation tooling a precondition for anything anonymous. It ships
 * here in version one so the tooling exists before the pressure to loosen the
 * rules does — the API enforces the role independently of this page rendering.
 */
export default function ModerationPage() {
  return (
    <StepUpGate>
      <Suspense fallback={<div className="skeleton" style={{ height: 260 }} />}><Moderation /></Suspense>
    </StepUpGate>
  );
}

function Moderation() {
  const { me } = useMe();
  const router = useRouter();
  const asked = useSearchParams().get('tab');
  if (!me) return <div className="skeleton" style={{ height: 260 }} />;
  if (!MODERATOR_ROLES.includes(me.role)) {
    return <EmptyState art={<ShieldCheck size={40} strokeWidth={1.4} />} title="Moderators only" body="If you reported something, you will hear back through your notifications." />;
  }
  const { value, Part } = TABS.find((tab) => tab.value === asked) ?? TABS[0];
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Moderation</h2>
          <p className={styles.pageSubtitle}>What people at {me.campus} have reported. Hiding something never deletes it, and it can be put back.</p>
        </div>
      </div>
      <Segmented ariaLabel="Moderation" value={value} onChange={(next) => router.replace(`/moderation?tab=${next}`, { scroll: false })} options={TABS.map(({ value: tab, label }) => ({ value: tab, label }))} />
      <Part />
    </>
  );
}
