'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flag, Globe, Pause, Pencil, Play, Plus, RotateCw, Search, ShieldAlert, UserPlus } from 'lucide-react';
import { PLANS, type PlanId } from '@campus/core/plans/registry';
import { pluralise, timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState, Stat } from '@campus/ui/Display';
import { Input, Switch, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import InviteDialog, { type InviteResult } from '@/components/college/InviteDialog';
import UsageBars from '@/components/college/UsageBars';
import StepUpGate from '@campus/ui/security/StepUpGate';
import { useMe } from '@/lib/client/me';
import styles from '../app.module.css';
import Billing from './Billing';
import CollegeDialog from './CollegeDialog';
import PilotDialog from './PilotDialog';
import type { CollegeRow } from './college-form';

interface PlatformData {
  feedOpen: boolean;
  colleges: CollegeRow[];
  jobs: {
    counts: Partial<Record<'queued' | 'running' | 'done' | 'failed', number>>;
    failed: Array<{ _id: string; type: string; campus: string; error: string; finishedAt: string | null }>;
  };
}

type Open = { kind: 'create' } | { kind: 'edit' | 'invite' | 'pause' | 'pilot'; college: CollegeRow } | null;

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

/** The colleges, and what they pay. */
function Sections() {
  const router = useRouter();
  const section = useSearchParams().get('tab') === 'billing' ? 'billing' : 'colleges';
  if (section === 'colleges') return <Colleges onBilling={() => router.push('/platform?tab=billing')} />;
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

function Colleges({ onBilling }: { onBilling: () => void }) {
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
          <p className={styles.pageSubtitle}>Every college on the service, what each one uses, and the work running behind the scenes.</p>
        </div>
        <div className="row gap-2 wrap">
          <Button variant="secondary" onClick={onBilling}>Billing</Button>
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
          <div className={styles.cardList}>
            {shown.length === 0 && <EmptyState art={<Globe size={40} strokeWidth={1.4} />} title="No college matches" body="Try part of its name or its email domain." />}
            {shown.map((college) => (
              <CollegeCard
                key={college.key}
                college={college}
                onOpen={(kind) => setOpen({ kind, college })}
                onResume={() => change({ action: 'resume', id: college.id }, `${college.name} is open again`)}
              />
            ))}
          </div>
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

interface CollegeCardProps {
  college: CollegeRow;
  onOpen: (kind: 'edit' | 'invite' | 'pause' | 'pilot') => void;
  onResume: () => void;
}

function CollegeCard({ college, onOpen, onResume }: CollegeCardProps) {
  return (
    <article className={styles.slotCard} aria-label={college.name}>
      <div className={styles.slotMain}>
        <div className={styles.slotTop}>
          <Chip tone={college.status === 'active' ? 'teal' : 'amber'}>{college.status === 'active' ? 'Open' : 'Paused'}</Chip>
          <Chip outline>{PLANS[college.plan as PlanId]?.label ?? college.plan}</Chip>
          {college.apps.student && <Chip outline>Student app</Chip>}
          {college.apps.alumni && <Chip outline>Alumni app</Chip>}
        </div>
        <div className={styles.slotName}>{college.name}</div>
        <div className={styles.slotRole}>
          {college.emailDomains.length > 0 ? college.emailDomains.join(', ') : college.openSignup ? 'Anyone can sign up' : 'By invitation only'}
          {college.hosts.length > 0 && ` · ${college.hosts.join(', ')}`}
        </div>
        <UsageBars usage={college.usage} />
        <div className={styles.slotActions}>
          {college.id === null ? (
            <span className="dim" style={{ fontSize: 'var(--t-sm)' }}>
              Built in. Run the latest migration to manage it here.
            </span>
          ) : (
            <>
              <Button size="sm" variant="secondary" icon={<Pencil size={14} />} aria-label={`Edit ${college.name}`} onClick={() => onOpen('edit')}>
                Edit
              </Button>
              <Button size="sm" variant="secondary" icon={<UserPlus size={14} />} aria-label={`Invite someone to ${college.name}`} onClick={() => onOpen('invite')}>
                Invite
              </Button>
              {college.apps.alumni && (
                <Button size="sm" variant="secondary" icon={<Flag size={14} />} aria-label={`Pilot at ${college.name}`} onClick={() => onOpen('pilot')}>
                  Pilot
                </Button>
              )}
              {college.status === 'active' ? (
                <Button size="sm" variant="ghost" icon={<Pause size={14} />} aria-label={`Pause ${college.name}`} onClick={() => onOpen('pause')}>
                  Pause
                </Button>
              ) : (
                <Button size="sm" variant="soft" icon={<Play size={14} />} aria-label={`Resume ${college.name}`} onClick={onResume}>
                  Resume
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function PauseDialog({ college, onClose, onDone }: { college: CollegeRow; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const pause = useAction(async () => {
    await api.patch('/api/platform', { action: 'pause', id: college.id, reason });
    onDone();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Pause ${college.name}?`}
      description="Nobody there can use the apps until you resume it. Nothing is deleted."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pause.pending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => pause.run()} loading={pause.pending} disabled={!reason.trim()}>
            Pause
          </Button>
        </>
      }
    >
      {pause.error && <Banner variant="danger">{pause.error}</Banner>}
      <Textarea label="Reason" placeholder="Kept in the college’s audit log." value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} autoFocus />
    </Dialog>
  );
}

function BackgroundWork({ jobs, onRetry }: { jobs: PlatformData['jobs']; onRetry: (id: string) => void }) {
  return (
    <section className="stack gap-3" aria-labelledby="background-work">
      <h3 id="background-work" style={{ fontSize: 'var(--t-md)' }}>
        Background work
      </h3>
      <div className={styles.statStrip}>
        <Stat value={jobs.counts.queued ?? 0} label="Waiting" />
        <Stat value={jobs.counts.running ?? 0} label="Running" />
        <Stat value={jobs.counts.done ?? 0} label="Finished" meta="last 30 days" />
        <Stat value={jobs.counts.failed ?? 0} label="Gave up" />
      </div>
      {jobs.failed.length > 0 && (
        <div className={styles.board}>
          {jobs.failed.map((job) => (
            <div key={job._id} className={styles.boardRow} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
              <div style={{ minWidth: 0 }}>
                <div className={styles.boardName}>
                  {job.type}
                  {job.campus && <span className="dim"> · {job.campus}</span>}
                </div>
                <div className={styles.boardSub}>
                  {job.error} {job.finishedAt && `· ${timeAgo(job.finishedAt)}`}
                </div>
              </div>
              <Button size="sm" variant="secondary" icon={<RotateCw size={14} />} onClick={() => onRetry(job._id)}>
                Try again
              </Button>
            </div>
          ))}
        </div>
      )}
      {jobs.failed.length > 0 && <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>{pluralise(jobs.failed.length, 'job')} stopped after repeated errors. Trying again carries on from where it stopped.</p>}
    </section>
  );
}
