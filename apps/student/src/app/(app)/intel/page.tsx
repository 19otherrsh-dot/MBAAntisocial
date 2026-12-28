'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, BookOpen, Plus } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Input, Select } from '@campus/ui/Field';
import { EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { nextPage, useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';
import { api } from '@campus/ui/client/api';
import { ROUND_TYPE_META, ROLE_TRACK_META, type RoundType, type RoleTrack } from '@campus/core/constants';
import { cn } from '@campus/core/utils';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';
import ShowMore from '@campus/ui/ShowMore';
import AddQuestionDialog from './AddQuestionDialog';
import QuestionCard from './QuestionCard';
import type { IntelResponse, Question } from './types';

export default function IntelPage() {
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 320 }} />}>
      <Asked />
    </Suspense>
  );
}

/** Starts again for each search that quick find sends here, also from this page. */
function Asked() {
  const asked = (useSearchParams().get('search') ?? '').slice(0, 120);
  return <IntelView key={asked} asked={asked} />;
}

function IntelView({ asked }: { asked: string }) {
  const portal = usePortal();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { me } = useMe();
  const { confirm, dialog: confirmDialog } = useConfirm();

  const company = searchParams.get('company') ?? '';
  const [search, setSearch] = useState(asked);
  const [roundType, setRoundType] = useState<RoundType | ''>('');
  const [track, setTrack] = useState<RoleTrack | ''>('');
  const [sort, setSort] = useState<'recent' | 'useful'>('recent');
  const [addOpen, setAddOpen] = useState(false);

  const debouncedSearch = useDebounced(search, 300);

  const query = useMemo(
    () => ({ search: debouncedSearch, company, roundType, track, sort }),
    [debouncedSearch, company, roundType, track, sort]
  );

  const { data, loading, error, refetch, mutate } = useApiQuery<IntelResponse>(
    '/api/questions',
    query
  );

  const questions = data?.questions ?? [];
  const companies = data?.companies ?? [];

  const setCompany = (next: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set('company', next);
    else params.delete('company');
    router.replace(`/intel${params.toString() ? `?${params}` : ''}`, { scroll: false });
  };

  const upvote = async (question: Question) => {
    const next = !question.hasUpvoted;

    mutate((current) => ({
      ...current,
      questions: current.questions.map((row) =>
        row._id === question._id
          ? { ...row, hasUpvoted: next, upvoteCount: row.upvoteCount + (next ? 1 : -1) }
          : row
      ),
    }));

    try {
      await api.patch('/api/questions', { action: 'upvote', questionId: question._id });
    } catch (caught) {
      mutate((current) => ({
        ...current,
        questions: current.questions.map((row) => (row._id === question._id ? question : row)),
      }));
      toast.error('Could not vote', caught instanceof Error ? caught.message : undefined);
    }
  };

  const remove = async (question: Question) => {
    const confirmed = await confirm({
      title: 'Delete this question?',
      body: 'It disappears from the campus bank for everyone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await api.patch('/api/questions', { action: 'delete', questionId: question._id });
      toast.success('Deleted');
      refetch();
    } catch (caught) {
      toast.error('Could not delete', caught instanceof Error ? caught.message : undefined);
    }
  };

  const narrowed = Boolean(search.trim() || debouncedSearch.trim() || roundType || track);
  // Nothing to look through yet, so nothing to look through it with.
  const bare = !loading && questions.length === 0 && !narrowed && !company;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Interview intel</h2>
          <p className={styles.pageSubtitle}>
            What panels actually asked at {me?.campus ?? 'your campus'}, logged by the people who were in the room. Every round you log helps the
            batch behind you.
          </p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setAddOpen(true)}>
          Log a question
        </Button>
      </div>

      {companies.length > 0 && (
        <div className={cn(styles.companyRail, 'scroll-fade')}>
          <button
            className={cn(styles.companyChip, !company && styles.companyChipActive)}
            onClick={() => setCompany('')}
          >
            All companies
            <span className={styles.companyChipCount}>{data?.total ?? 0}</span>
          </button>
          {companies.map((entry) => (
            <button
              key={entry.key}
              className={cn(
                styles.companyChip,
                company.toLowerCase() === entry.company.toLowerCase() && styles.companyChipActive
              )}
              onClick={() => setCompany(entry.company)}
            >
              {entry.company}
              <span className={styles.companyChipCount}>{entry.count}</span>
            </button>
          ))}
        </div>
      )}

      {!bare && (
        <div className={styles.toolbar}>
          <div className={styles.searchBox}>
            <Input
              aria-label="Search questions"
              placeholder="Search questions, companies, or tags"
              icon={<Search size={15} />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <Select
            aria-label="Filter by round"
            value={roundType}
            onChange={(event) => setRoundType(event.target.value as RoundType | '')}
            options={[
              { value: '', label: 'All rounds' },
              ...offered(portal.rounds, ROUND_TYPE_META),
            ]}
          />

          <Select
            aria-label="Filter by track"
            value={track}
            onChange={(event) => setTrack(event.target.value as RoleTrack | '')}
            options={[
              { value: '', label: 'All tracks' },
              ...offered(portal.tracks, ROLE_TRACK_META),
            ]}
          />

          <Select
            aria-label="Sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
            options={[
              { value: 'recent', label: 'Most recent' },
              { value: 'useful', label: 'Most useful' },
            ]}
          />
        </div>
      )}

      <LoadProblem error={error} />

      {loading ? (
        <div className={styles.cardList}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 150 }} />
          ))}
        </div>
      ) : questions.length === 0 ? (
        <EmptyState
          art={<BookOpen size={40} strokeWidth={1.4} />}
          title={narrowed ? 'Nothing matches that' : company ? `Nothing logged for ${company} yet` : 'The bank is empty'}
          body={
            narrowed
              ? 'Try a broader term, or another round.'
              : company
              ? 'Somebody from your campus will sit that process eventually. If it was you, this is the moment to write down what they asked.'
              : 'This fills up one debrief at a time. The first entry is the hardest and the most valuable.'
          }
          action={!narrowed && <Button onClick={() => setAddOpen(true)}>Log the first one</Button>}
        />
      ) : (
        <div className={styles.cardList}>
          {questions.map((question) => (
            <QuestionCard
              key={question._id}
              question={question}
              onUpvote={() => upvote(question)}
              onDelete={() => remove(question)}
            />
          ))}
        </div>
      )}

      <ShowMore {...nextPage('/api/questions', query, { data, mutate }, 'questions')} />

      <AddQuestionDialog
        open={addOpen}
        defaultCompany={company}
        onClose={() => setAddOpen(false)}
        onDone={() => {
          setAddOpen(false);
          refetch();
        }}
      />

      {confirmDialog}
    </>
  );
}
