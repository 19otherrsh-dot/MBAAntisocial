'use client';

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Target } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { EmptyState, Segmented, Stat } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { useApiQuery } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import RoundDialog from './RoundDialog';
import IntelDialog from './IntelDialog';
import OfferCelebration from './OfferCelebration';
import { type Application, type PipelineResponse, type Round } from './types';
import { type ApplicationStage } from '@campus/core/constants';
import styles from '../app.module.css';
import { usePortal } from '@/lib/client/portal';
import AddApplicationDialog from './AddApplicationDialog';
import ApplicationCard from './ApplicationCard';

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
          <h2 className={styles.pageTitle}>Pipeline</h2>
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

      <LoadProblem error={error} />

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
