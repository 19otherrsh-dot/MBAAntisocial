'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MISTAKES } from '@campus/core/lessons/names';
import type { Course, Finished, LessonSheet } from '@campus/core/lessons/service';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { EmptyState } from '@campus/ui/Display';
import { api, errorMessage } from '@campus/ui/client/api';
import LessonDone from '@/components/learn/LessonDone';
import LessonPlayer from '@/components/learn/LessonPlayer';
import RemindMe from '@/components/learn/RemindMe';
import ShareButton from '@/components/share/ShareButton';
import { useMe } from '@/lib/client/me';
import type { Run } from '@/components/learn/run';
import styles from '@/components/learn/learn.module.css';

const HOME = '/home';

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Asked for each time, and not kept: mistakes that were put right should not come back from an old answer.
  const [got, setGot] = useState<{ id: string; sheet?: LessonSheet; error?: string } | null>(null);
  const load = useCallback(() => {
    api.get<LessonSheet>(`/api/lessons/${encodeURIComponent(id)}`).then((sheet) => setGot({ id, sheet }), (caught) => setGot({ id, error: errorMessage(caught) }));
  }, [id]);
  useEffect(load, [load]);

  const sheet = got?.id === id ? got.sheet : undefined;
  if (!sheet) {
    return (
      <div className={styles.waiting}>
        {got?.id === id && got.error
          ? <EmptyState title="That lesson did not open" body={got.error} action={<div className="row gap-3 wrap" style={{ justifyContent: 'center' }}><Button onClick={load}>Try again</Button><ButtonLink href={HOME} variant="secondary">Back to your path</ButtonLink></div>} />
          : <div className="skeleton" style={{ height: 380 }} />}
      </div>
    );
  }
  if (sheet.items.length === 0) return <div className={styles.waiting}><EmptyState title="Nothing to put right" body="What you get wrong in a lesson waits here for another go." action={<ButtonLink href={HOME}>Back to your path</ButtonLink>} /></div>;
  return <Play key={id} sheet={sheet} />;
}

function Play({ sheet }: { sheet: LessonSheet }) {
  const router = useRouter();
  const { me } = useMe();
  const [run, setRun] = useState<Run | null>(null);
  const [outcome, setOutcome] = useState<{ result: Finished & { xp: number }; course: Course | null } | null>(null);
  const [problem, setProblem] = useState('');

  const keep = async (finished: Run) => {
    setRun(finished);
    setProblem('');
    try {
      const result = await api.post<Finished & { xp: number }>(`/api/lessons/${encodeURIComponent(sheet.id)}`, { answers: [...finished.firsts].map(([ref, answer]) => ({ ref, answer })) });
      // Only decides which button comes first, so the result does not wait for it if it fails.
      const course = await api.get<Course>('/api/lessons').catch(() => null);
      setOutcome({ result, course });
    } catch (caught) {
      setProblem(errorMessage(caught));
    }
  };

  if (!run) return <LessonPlayer items={sheet.items} leaveTo={HOME} onDone={(finished) => void keep(finished)} />;
  if (!outcome) {
    return (
      <div className={styles.waiting} role="status">
        {problem ? <EmptyState title="Not saved yet" body={`${problem} Your answers are still here.`} action={<Button onClick={() => void keep(run)}>Try again</Button>} /> : <><div className="skeleton" style={{ height: 380 }} /><span className="sr-only">Saving</span></>}
      </div>
    );
  }

  const { result, course } = outcome;
  const next = course?.next;
  // One of ours, which anyone can play. A college’s own lessons stay at the college.
  const isOurs = course?.units.some((unit) => !unit.own && unit.stops.some((stop) => stop.id === sheet.id && !stop.review));
  const missed = result.asked - result.right;
  return (
    <LessonDone
      {...result} stars={sheet.id === MISTAKES ? 0 : result.stars} bestRow={run.bestRow}
      note={result.xp === 0 ? 'You have had the XP for this one today. The practice still counts.' : missed > 0 && sheet.id !== MISTAKES ? `${pluralise(missed, 'question')} will wait under Mistakes, for another go.` : undefined}
    >
      <RemindMe />
      {next && <Button size="lg" fullWidth onClick={() => router.push(`/learn/${next.id}`)}>Next: {next.title}</Button>}
      <ButtonLink href={HOME} size="lg" fullWidth variant={next ? 'secondary' : 'primary'}>Back to your path</ButtonLink>
      {me && isOurs && <ShareButton fullWidth title={sheet.title} text={`I got ${result.right} of ${result.asked} in “${sheet.title}”. Can you beat that?`} path={`/try/${me.portal}/${sheet.id}`}>Challenge a friend</ShareButton>}
    </LessonDone>
  );
}
