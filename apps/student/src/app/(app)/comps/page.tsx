'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Swords, ExternalLink, Bookmark, BookmarkCheck, CalendarPlus, Trophy, Users } from 'lucide-react';
import ShowMore from '@campus/ui/ShowMore';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Select } from '@campus/ui/Field';
import { Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { nextPage, useApiQuery } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import { COMP_CATEGORY_META, type CompCategory } from '@campus/core/constants';
import { cn, describeDeadline, formatDate, pluralise } from '@campus/core/utils';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';

interface Comp {
  _id: string;
  title: string;
  host: string;
  description: string;
  category: CompCategory;
  registrationDeadline: string;
  eventDate?: string;
  prizePool: string;
  teamSize: string;
  eligibility: string;
  url: string;
  isSaved: boolean;
  saveCount: number;
  isGlobal: boolean;
}

const URGENCY_CLASS = {
  none: styles.dueSafe,
  safe: styles.dueSafe,
  soon: styles.dueSoon,
  urgent: styles.dueUrgent,
  overdue: styles.dueOverdue,
} as const;

export default function CompsPage() {
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 300 }} />}>
      <CompsView />
    </Suspense>
  );
}

function CompsView() {
  const portal = usePortal();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const savedOnly = searchParams.get('saved') === 'true';
  const [category, setCategory] = useState<CompCategory | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useMemo(
    () => ({ category, saved: String(savedOnly) }),
    [category, savedOnly]
  );

  const { data, loading, error, refetch, mutate } = useApiQuery<{ comps: Comp[]; pagination: { page: number; hasMore: boolean } }>(
    '/api/comps',
    query
  );

  const comps = data?.comps ?? [];

  const setSavedOnly = (value: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set('saved', 'true');
    else params.delete('saved');
    router.replace(`/comps${params.toString() ? `?${params}` : ''}`, { scroll: false });
  };

  const toggleSave = async (comp: Comp) => {
    const next = !comp.isSaved;

    mutate((current) => ({
      ...current,
      comps: current.comps.map((row) =>
        row._id === comp._id
          ? { ...row, isSaved: next, saveCount: row.saveCount + (next ? 1 : -1) }
          : row
      ),
    }));

    try {
      await api.patch('/api/comps', { action: next ? 'save' : 'unsave', compId: comp._id });
    } catch (caught) {
      mutate((current) => ({
        ...current,
        comps: current.comps.map((row) => (row._id === comp._id ? comp : row)),
      }));
      toast.error('Could not save', caught instanceof Error ? caught.message : undefined);
    }
  };

  const track = async (comp: Comp) => {
    setBusyId(comp._id);
    try {
      await api.patch('/api/comps', { action: 'track', compId: comp._id });
      toast.success('Added to your tasks', `Deadline set for ${formatDate(comp.registrationDeadline)}.`);
      refetch();
    } catch (caught) {
      toast.error('Could not track that', caught instanceof Error ? caught.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const narrowed = category !== 'all';

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>{portal.words.contests}</h2>
          <p className={styles.pageSubtitle}>
            Track one and its deadline lands in your task list.
          </p>
        </div>
      </div>

      <div className={styles.toolbar}>
        <Segmented
          ariaLabel="Saved filter"
          value={savedOnly ? 'saved' : 'all'}
          onChange={(value) => setSavedOnly(value === 'saved')}
          options={[
            { value: 'all', label: 'All open' },
            { value: 'saved', label: 'Saved' },
          ]}
        />

        {(loading || comps.length > 0 || narrowed) && (
          <div className={styles.toolbarPush}>
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(event) => setCategory(event.target.value as CompCategory | 'all')}
              options={[
                { value: 'all', label: 'All categories' },
                ...offered(portal.contests, COMP_CATEGORY_META, category === 'all' ? undefined : category),
              ]}
            />
          </div>
        )}
      </div>

      <LoadProblem error={error} />

      {loading ? (
        <div className={styles.cardGrid}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn('skeleton', styles.skeletonCard)} />
          ))}
        </div>
      ) : comps.length === 0 ? (
        <EmptyState
          art={<Swords size={40} strokeWidth={1.4} />}
          title={narrowed ? 'Nothing matches that' : savedOnly ? 'Nothing saved yet' : 'No open competitions listed'}
          body={
            narrowed
              ? 'Try another category.'
              : savedOnly
              ? 'Save a competition and it shows up here — plus on your home screen until the deadline passes.'
              : 'The calendar is curated by campus moderators. Nothing is open right now, which happens between seasons.'
          }
          action={
            savedOnly && (
              <Button variant="secondary" onClick={() => setSavedOnly(false)}>
                Browse everything
              </Button>
            )
          }
        />
      ) : (
        <div className={styles.cardGrid}>
          {comps.map((comp) => {
            const deadline = describeDeadline(comp.registrationDeadline);

            return (
              <article key={comp._id} className={styles.compCard}>
                <div className={styles.compTop}>
                  <div style={{ minWidth: 0 }}>
                    <h3 className={styles.compTitle}>{comp.title}</h3>
                    <p className={styles.compHost}>{comp.host}</p>
                  </div>
                  <button
                    onClick={() => toggleSave(comp)}
                    aria-label={comp.isSaved ? 'Remove from saved' : 'Save this competition'}
                    aria-pressed={comp.isSaved}
                    style={{
                      color: comp.isSaved ? 'var(--accent)' : 'var(--text-muted)',
                      display: 'flex',
                      flexShrink: 0,
                    }}
                  >
                    {comp.isSaved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
                  </button>
                </div>

                <div className="row gap-2 wrap">
                  <Chip tone={COMP_CATEGORY_META[comp.category].tone}>
                    {COMP_CATEGORY_META[comp.category].label}
                  </Chip>
                  {comp.isGlobal && <Chip outline>Global</Chip>}
                </div>

                {comp.description && (
                  <p className={cn(styles.compDesc, 'clamp-3')}>{comp.description}</p>
                )}

                <div className={styles.compFacts}>
                  {comp.prizePool && (
                    <span className={styles.compFact}>
                      <span className={styles.compFactLabel}>
                        <Trophy size={9} style={{ display: 'inline', marginRight: 3 }} />
                        Prize
                      </span>
                      <span className={styles.compFactValue}>{comp.prizePool}</span>
                    </span>
                  )}
                  {comp.teamSize && (
                    <span className={styles.compFact}>
                      <span className={styles.compFactLabel}>
                        <Users size={9} style={{ display: 'inline', marginRight: 3 }} />
                        Team
                      </span>
                      <span className={styles.compFactValue}>{comp.teamSize}</span>
                    </span>
                  )}
                  <span className={styles.compFact}>
                    <span className={styles.compFactLabel}>Closes</span>
                    <span className={cn(styles.compFactValue, URGENCY_CLASS[deadline.urgency])}>
                      {formatDate(comp.registrationDeadline, { year: undefined })}, {deadline.text}
                    </span>
                  </span>
                </div>

                <div className={styles.compFoot}>
                  <Button
                    size="sm"
                    icon={<CalendarPlus size={14} />}
                    onClick={() => track(comp)}
                    loading={busyId === comp._id}
                  >
                    Track deadline
                  </Button>
                  <ButtonLink plain href={comp.url} target="_blank" rel="noopener noreferrer nofollow" size="sm" variant="secondary" iconAfter={<ExternalLink size={13} />}>
                      Details
                    </ButtonLink>
                  {comp.saveCount > 0 && (
                    <span className="dim" style={{ fontSize: 'var(--t-xs)', marginLeft: 'auto' }}>
                      {pluralise(comp.saveCount, 'save')}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <ShowMore {...nextPage('/api/comps', query, { data, mutate }, 'comps')} />
    </>
  );
}
