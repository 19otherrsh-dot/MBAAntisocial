'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Globe, Plus, Search, ShieldAlert } from 'lucide-react';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { EmptyState } from '@campus/ui/Display';
import { Input, Switch } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import InviteDialog, { type InviteResult } from '@/components/college/InviteDialog';
import { Rows } from '@/components/rows/Rows';
import StepUpGate from '@campus/ui/security/StepUpGate';
import { useMe } from '@/lib/client/me';
import styles from '../app.module.css';
import BackgroundWork, { type Jobs } from './BackgroundWork';
import Billing from './Billing';
import CollegeDialog from './CollegeDialog';
import Enquiries from './Enquiries';
import CollegeLine, { type CollegeAction } from './CollegeLine';
import PauseDialog from './PauseDialog';
import PilotDialog from './PilotDialog';
import type { CollegeRow } from './college-form';

interface PlatformData {
  feedOpen: boolean;
  colleges: CollegeRow[];
  jobs: Jobs;
}

type Open = { kind: 'create' } | { kind: CollegeAction; college: CollegeRow } | null;

export default function PlatformPage() {
  const { me } = useMe();
  if (!me) return <div className="skeleton" style={{ height: 420 }} />;
  if (!me.isOperator) {
    return <EmptyState art={<ShieldAlert size={40} strokeWidth={1.4} />} title="Platform team only" body="This page is for the people who run the service." />;
  }
  return (
    <StepUpGate>
      <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}><Sections /></Suspense>
    </StepUpGate>
  );
}

/** The colleges, what they pay, and those that would like to join. */
function Sections() {
  const router = useRouter();
  const tab = useSearchParams().get('tab');
  if (tab === 'enquiries') return <Asking />;
  if (tab !== 'billing') return <Colleges onOpenTab={(name) => router.push(`/platform?tab=${name}`)} />;
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Billing</h2>
          <p className={styles.pageSubtitle}>What colleges pay for the platform, and who has.</p>
        </div>
        <Button variant="secondary" onClick={() => router.push('/platform')}>Back to colleges</Button>
      </div>
      <Billing />
    </>
  );
}

/** Colleges that would like to join. Setting one up starts from the name they gave. */
function Asking() {
  const router = useRouter();
  const [name, setName] = useState<string | null>(null);
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Enquiries</h2>
          <p className={styles.pageSubtitle}>Colleges that asked for a demo, and how far each talk has got.</p>
        </div>
        <Button variant="secondary" onClick={() => router.push('/platform')}>Back to colleges</Button>
      </div>
      <Enquiries onCreate={setName} />
      {name !== null && <CollegeDialog college={null} name={name} onClose={() => setName(null)} onDone={() => router.push('/platform')} />}
    </>
  );
}

function Colleges({ onOpenTab }: { onOpenTab: (tab: 'billing' | 'enquiries') => void }) {
  const { data, error, refetch } = useApiQuery<PlatformData>('/api/platform');
  const [open, setOpen] = useState<Open>(null);
  const [search, setSearch] = useState('');
  const toast = useToast();
  const wanted = search.trim().toLowerCase();
  const shown = data?.colleges.filter((college) => [college.name, ...college.emailDomains, ...college.hosts].some((text) => text.toLowerCase().includes(wanted))) ?? [];
  const close = () => setOpen(null);
  const done = () => {
    close();
    refetch();
  };

  const change = async (body: Record<string, unknown>, success: string) => {
    try {
      await api.patch('/api/platform', body);
      toast.success(success);
    } catch (caught) {
      toast.error('That did not work', caught instanceof Error ? caught.message : undefined);
    }
    refetch();
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Platform</h2>
          <p className={styles.pageSubtitle}>Every college on the service, and what runs behind the scenes.</p>
        </div>
        <div className="row gap-2 wrap">
          <Button variant="secondary" onClick={() => onOpenTab('enquiries')}>Enquiries</Button>
          <Button variant="secondary" onClick={() => onOpenTab('billing')}>Billing</Button>
          <Button icon={<Plus size={16} />} onClick={() => setOpen({ kind: 'create' })}>
            Add a college
          </Button>
        </div>
      </div>

      <LoadProblem error={error} />
      {!data ? (
        !error && <div className="skeleton" style={{ height: 420 }} />
      ) : (
        <>
          <BackgroundWork jobs={data.jobs} onRetry={(id) => change({ action: 'retry_job', id }, 'Back in the queue')} />
          <Switch
            label="One feed for every college"
            hint="On, students at every college read each other’s posts to everyone. Off, each college has its own feed. A college can be set differently in its own settings. Nothing already written is ever shown more widely than its author chose."
            checked={data.feedOpen}
            onChange={(open) => change({ action: 'feed', open }, open ? 'Every college now shares one feed' : 'Each college now has its own feed')}
          />
          <Input aria-label="Search colleges" placeholder={`Search ${pluralise(data.colleges.length, 'college')}`} icon={<Search size={15} />} value={search} onChange={(event) => setSearch(event.target.value)} />
          {shown.length === 0 ? (
            <EmptyState art={<Globe size={40} strokeWidth={1.4} />} title="No college matches" body="Try part of its name or its email domain." />
          ) : (
            <Rows label="Colleges">
              {shown.map((college) => (
                <CollegeLine
                  key={college.key}
                  college={college}
                  onOpen={(kind) => setOpen({ kind, college })}
                  onResume={() => change({ action: 'resume', id: college.id }, `${college.name} is open again`)}
                />
              ))}
            </Rows>
          )}
        </>
      )}

      {open?.kind === 'create' && <CollegeDialog college={null} onClose={close} onDone={done} />}
      {open?.kind === 'edit' && <CollegeDialog college={open.college} onClose={close} onDone={done} />}
      {open?.kind === 'pilot' && <PilotDialog college={open.college} onClose={close} />}
      {open?.kind === 'pause' && <PauseDialog college={open.college} onClose={close} onDone={done} />}
      {open?.kind === 'invite' && (
        <InviteDialog
          college={open.college.name}
          defaultRole="admin"
          send={(input) => api.patch<InviteResult>('/api/platform', { action: 'invite', id: open.college.id, ...input })}
          onClose={close}
        />
      )}
    </>
  );
}
