'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus, Target, Trash2, BookOpen, Bot } from 'lucide-react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { Banner, Chip, EmptyState, Segmented, Stat } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { useApiQuery, useAction } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import RoundDialog from './RoundDialog';
import IntelDialog from './IntelDialog';
import OfferCelebration from './OfferCelebration';
import { nextRound, type Application, type PipelineResponse, type Round } from './types';
import {
  APPLICATION_STAGES,
  APPLICATION_STAGE_META,
  APPLICATION_SOURCES,
  APPLICATION_SOURCE_META,
  ROLE_TRACK_META,
  ROUND_TYPE_META,
  type ApplicationStage,
  type ApplicationSource,
  type RoleTrack,
} from '@campus/core/constants';
import { companyHref } from '@campus/core/company';
import { cn, describeDeadline, formatDayLabel, pluralise } from '@campus/core/utils';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';

type Filter = 'open' | 'all' | 'offer' | 'rejected';

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'open', label: 'Live' },
  { value: 'offer', label: 'Offers' },
  { value: 'rejected', label: 'Closed' },
  { value: 'all', label: 'Everything' },
];

export default function PipelinePage() {
  // `useSearchParams` needs a Suspense boundary to keep the route prerenderable.
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
      <Pipeline />
    </Suspense>
  );
}

function Pipeline() {
  const portal = usePortal();
  // `?add=Bain` arrives from a company page or a visit.
  const adding = useSearchParams().get('add')?.slice(0, 120) ?? '';
  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();

  const [filter, setFilter] = useState<Filter>('open');
  const [addOpen, setAddOpen] = useState(Boolean(adding));
  const [roundTarget, setRoundTarget] = useState<{ application: Application; round: Round | null } | null>(null);
  const [intelTarget, setIntelTarget] = useState<{ application: Application; round: Round } | null>(null);
  const [celebrating, setCelebrating] = useState<Application | null>(null);

  const query = useMemo(() => ({ stage: filter }), [filter]);
  const { data, loading, error, refetch } = useApiQuery<PipelineResponse>('/api/applications', query);

  const applications = data?.applications ?? [];
  const summary = data?.summary;

  const remove = async (application: Application) => {
    const confirmed = await confirm({
      title: `Remove ${application.company}?`,
      body: 'The rounds and your private notes go with it.',
      warning:
        application.rounds.some((round) => round.questionsLogged > 0)
          ? 'Questions you contributed stay in the campus bank — they were given to your batch, not attached to your record-keeping.'
          : undefined,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await api.delete(`/api/applications/${application._id}`);
      toast.success('Removed');
      refetch();
    } catch (caught) {
      toast.error('Could not remove', caught instanceof Error ? caught.message : undefined);
    }
  };

  const setStage = async (application: Application, stage: ApplicationStage) => {
    try {
      await api.patch(`/api/applications/${application._id}`, { stage });
      refetch();
      if (stage === 'offer' && application.stage !== 'offer') setCelebrating({ ...application, stage });
    } catch (caught) {
      toast.error('Could not update', caught instanceof Error ? caught.message : undefined);
    }
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Your applications</h2>
          <p className={styles.pageSubtitle}>
            Every process you are in, round by round — and what your campus already knows about
            each place.
          </p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setAddOpen(true)}>
          Track {portal.words.anEmployer}
        </Button>
      </div>

      {summary && (summary.open > 0 || summary.closed > 0) && (
        <div className={styles.statStrip}>
          <Stat value={summary.open} label="Live processes" tone={summary.open > 0 ? 'violet' : undefined} />
          <Stat
            value={summary.upcomingRounds}
            label="Rounds scheduled"
            tone={summary.upcomingRounds > 0 ? 'amber' : undefined}
          />
          <Stat value={summary.offers} label="Offers" tone={summary.offers > 0 ? 'teal' : undefined} />
          <Stat value={summary.closed} label="Closed out" />
        </div>
      )}

      <Segmented ariaLabel="Filter pipeline" value={filter} onChange={setFilter} options={FILTERS} />

      {error && <div className={styles.errorBox}>{error}</div>}

      {loading ? (
        <div className={styles.cardList}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton" style={{ height: 150 }} />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          art={<Target size={40} strokeWidth={1.4} />}
          title={filter === 'open' ? 'Nothing tracked yet' : 'Nothing here'}
          body={
            filter === 'open'
              ? 'Add the first place you are applying to. Every round you log pulls up what your own campus was asked there — and adds to it when yours is done.'
              : 'Processes show up here once they close out.'
          }
          action={
            filter === 'open' && <Button onClick={() => setAddOpen(true)}>Track {portal.words.anEmployer}</Button>
          }
        />
      ) : (
        <div className={styles.cardList}>
          {applications.map((application) => (
            <ApplicationCard
              key={application._id}
              application={application}
              onAddRound={() => setRoundTarget({ application, round: null })}
              onOpenRound={(round) => setRoundTarget({ application, round })}
              onRemove={() => remove(application)}
              onStage={(stage) => setStage(application, stage)}
            />
          ))}
        </div>
      )}

      <AddApplicationDialog
        open={addOpen}
        initialCompany={adding}
        onClose={() => setAddOpen(false)}
        onDone={() => {
          setAddOpen(false);
          refetch();
        }}
      />

      {roundTarget && (
        <RoundDialog
          application={roundTarget.application}
          round={roundTarget.round}
          onClose={() => setRoundTarget(null)}
          onDone={({ round, promptIntel }) => {
            const application = roundTarget.application;
            setRoundTarget(null);
            refetch();
            // The debrief opens straight off the outcome change, while the round
            // is still fresh — this is the only moment the answers exist.
            if (promptIntel) setIntelTarget({ application, round });
          }}
        />
      )}

      {intelTarget && (
        <IntelDialog
          application={intelTarget.application}
          round={intelTarget.round}
          onClose={() => setIntelTarget(null)}
          onDone={() => {
            setIntelTarget(null);
            refetch();
          }}
        />
      )}

      {celebrating && <OfferCelebration application={celebrating} onClose={() => setCelebrating(null)} />}

      {confirmDialog}
    </>
  );
}

/* ───────────────────────── Card ───────────────────────── */

function ApplicationCard({
  application,
  onAddRound,
  onOpenRound,
  onRemove,
  onStage,
}: {
  application: Application;
  onAddRound: () => void;
  onOpenRound: (round: Round) => void;
  onRemove: () => void;
  onStage: (stage: ApplicationStage) => void;
}) {
  const stageMeta = APPLICATION_STAGE_META[application.stage];
  const trackMeta = ROLE_TRACK_META[application.track];
  const upcoming = nextRound(application);

  const deadline = upcoming?.scheduledAt ? describeDeadline(upcoming.scheduledAt) : null;

  return (
    <article
      className={styles.appCard}
      style={{ borderLeftColor: `var(--${stageMeta.tone})` }}
    >
      <div className={styles.appTop}>
        <div style={{ minWidth: 0 }}>
          <h3 className={styles.appCompany}>
            <Link href={companyHref(application.company)}>{application.company}</Link>
          </h3>
          <p className={styles.appRole}>{application.role}</p>
        </div>
        <div className="row gap-2 wrap" style={{ justifyContent: 'flex-end' }}>
          <Chip tone={stageMeta.tone}>{stageMeta.label}</Chip>
        </div>
      </div>

      <div className="row gap-2 wrap">
        <Chip tone={trackMeta.tone}>{trackMeta.label}</Chip>
        <Chip outline>{APPLICATION_SOURCE_META[application.source].label}</Chip>
        {deadline && upcoming && (
          <span
            className={cn(
              styles.taskDue,
              deadline.urgency === 'overdue'
                ? styles.dueOverdue
                : deadline.urgency === 'urgent'
                  ? styles.dueUrgent
                  : deadline.urgency === 'soon'
                    ? styles.dueSoon
                    : styles.dueSafe
            )}
          >
            {ROUND_TYPE_META[upcoming.type].label} · {deadline.text}
          </span>
        )}
      </div>

      {/* The process, left to right. Where someone stands reads without opening
          anything, which is the only way a board like this stays useful. */}
      <div className={styles.roundStrip}>
        {application.rounds.map((round) => {
          const meta = ROUND_TYPE_META[round.type];
          const isNext = upcoming?._id === round._id;
          const scheduled = round.scheduledAt ? new Date(round.scheduledAt) : null;

          return (
            <button
              key={round._id}
              className={cn(
                styles.roundPip,
                round.outcome === 'cleared' && styles.roundCleared,
                round.outcome === 'rejected' && styles.roundRejected,
                isNext && round.outcome === 'pending' && styles.roundNext
              )}
              onClick={() => onOpenRound(round)}
            >
              <span className={styles.roundPipLabel}>{round.label || meta.label}</span>
              <span className={styles.roundPipMeta}>
                {round.outcome !== 'pending'
                  ? round.questionsLogged > 0
                    ? `${pluralise(round.questionsLogged, 'question')} logged`
                    : 'Add what they asked'
                  : scheduled
                    ? formatDayLabel(scheduled)
                    : 'No date'}
              </span>
            </button>
          );
        })}

        <button className={styles.addRoundPip} onClick={onAddRound}>
          <Plus size={13} />
          Round
        </button>
      </div>

      <div className={styles.appFoot}>
        <Link
          href={`/intel?company=${encodeURIComponent(application.company)}`}
          className={cn(styles.intelPill, application.intelAvailable === 0 && styles.intelPillEmpty)}
        >
          <BookOpen size={12} />
          {application.intelAvailable > 0
            ? `${pluralise(application.intelAvailable, 'question')} from your campus`
            : 'No intel yet — be the first'}
        </Link>

        {!stageMeta.closed && (
          <Link
            href={`/ai-interview?company=${encodeURIComponent(application.company)}&track=${application.track}`}
            className={styles.intelPill}
          >
            <Bot size={12} />
            Practise
          </Link>
        )}

        {!stageMeta.closed && (
          <Select
            aria-label={`Stage for ${application.company}`}
            value={application.stage}
            onChange={(event) => onStage(event.target.value as ApplicationStage)}
            options={APPLICATION_STAGES.map((value) => ({
              value,
              label: APPLICATION_STAGE_META[value].label,
            }))}
            className={styles.stageSelect}
          />
        )}

        <button
          onClick={onRemove}
          aria-label={`Remove ${application.company}`}
          style={{ marginLeft: 'auto', color: 'var(--text-muted)', display: 'flex', padding: 4 }}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </article>
  );
}

/* ───────────────────────── Add ───────────────────────── */

function AddApplicationDialog({
  open,
  initialCompany,
  onClose,
  onDone,
}: {
  open: boolean;
  initialCompany: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const portal = usePortal();
  const toast = useToast();

  const [company, setCompany] = useState(initialCompany);
  const [role, setRole] = useState('');
  // Worked out as it is drawn, because the account, and so the field, may still be loading.
  const [chosenTrack, setTrack] = useState<RoleTrack | null>(null);
  const track = chosenTrack ?? portal.tracks[0];
  const [source, setSource] = useState<ApplicationSource>('campus');
  const [stage, setStage] = useState<ApplicationStage>('applied');
  const [notes, setNotes] = useState('');

  const create = useAction(async () => {
    await api.post('/api/applications', {
      company: company.trim(),
      role: role.trim(),
      track,
      source,
      stage,
      notes: notes.trim(),
    });
    toast.success('Tracking it', 'Add the rounds as they get scheduled.');
    setCompany('');
    setRole('');
    setNotes('');
    onDone();
  });

  if (!open) return null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Track a company"
      description="One row per company and role. Rounds go inside it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={create.pending}>
            Cancel
          </Button>
          <Button
            onClick={() => create.run()}
            loading={create.pending}
            disabled={!company.trim() || !role.trim()}
          >
            Add to pipeline
          </Button>
        </>
      }
    >
      {create.error && <Banner variant="danger">{create.error}</Banner>}

      <Input
        label="Company"
        placeholder={portal.examples.employer}
        value={company}
        onChange={(event) => setCompany(event.target.value)}
        maxLength={120}
        autoFocus
        hint="Spelling variations are matched automatically, so intel still aggregates."
      />

      <Input
        label="Role"
        placeholder={portal.examples.role}
        value={role}
        onChange={(event) => setRole(event.target.value)}
        maxLength={120}
      />

      <div className={styles.checkGrid}>
        <Select
          label="Track"
          value={track}
          onChange={(event) => setTrack(event.target.value as RoleTrack)}
          options={offered(portal.tracks, ROLE_TRACK_META, track)}
        />
        <Select
          label="Route"
          value={source}
          onChange={(event) => setSource(event.target.value as ApplicationSource)}
          options={APPLICATION_SOURCES.map((value) => ({
            value,
            label: APPLICATION_SOURCE_META[value].label,
          }))}
        />
      </div>

      <Select
        label="Where you are"
        value={stage}
        onChange={(event) => setStage(event.target.value as ApplicationStage)}
        options={APPLICATION_STAGES.filter(
          (value) => !APPLICATION_STAGE_META[value].closed
        ).map((value) => ({ value, label: APPLICATION_STAGE_META[value].label }))}
      />

      <Textarea
        label="Notes"
        placeholder="Referred by a senior. JD emphasises analytics more than the usual."
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        maxLength={2000}
        rows={2}
        optional
        hint="Private to you."
      />
    </Dialog>
  );
}
