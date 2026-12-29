'use client';

import { use, useState } from 'react';
import type { UnitPage } from '@campus/core/lessons/college';
import { isRight, starsFor } from '@campus/core/lessons/mark';
import type { Item } from '@campus/core/lessons/types';
import ButtonLink from '@campus/ui/ButtonLink';
import { EmptyState } from '@campus/ui/Display';
import LoadProblem from '@campus/ui/LoadProblem';
import { useApiQuery } from '@campus/ui/client/hooks';
import LessonDone from '@/components/learn/LessonDone';
import LessonPlayer from '@/components/learn/LessonPlayer';
import type { Run } from '@/components/learn/run';
import styles from '@/components/learn/learn.module.css';

/** For whoever wrote a lesson: plays it the way a student will. Nothing is kept, and nothing is counted. */
export default function TryLessonPage({ params }: { params: Promise<{ id: string; lesson: string }> }) {
  const { id, lesson: key } = use(params);
  const back = `/teaching/${id}/${key}`;
  const { data, error } = useApiQuery<UnitPage>(`/api/teaching/${id}`);
  const exercises = data?.lessons.find((lesson) => lesson.key === key)?.exercises ?? [];
  if (data && exercises.length > 0) return <Try items={exercises.map((exercise, index) => ({ ...exercise, ref: `try.${exercise.key ?? index}` }))} back={back} />;
  return (
    <div className={styles.waiting}>
      {data ? <EmptyState title="Nothing to try yet" body="Write a question first." action={<ButtonLink href={back}>Back to the lesson</ButtonLink>} />
        : error ? <><LoadProblem error={error} /><ButtonLink href={back} variant="secondary">Back to the lesson</ButtonLink></>
          : <div className="skeleton" style={{ height: 380 }} />}
    </div>
  );
}

function Try({ items, back }: { items: Item[]; back: string }) {
  // What it was when it was opened, even if someone else saves meanwhile.
  const [opened] = useState(items);
  const [run, setRun] = useState<Run | null>(null);
  if (!run) return <LessonPlayer items={opened} leaveTo={back} onDone={setRun} />;
  const right = opened.filter((item) => isRight(item, run.firsts.get(item.ref)!)).length;
  return <LessonDone stars={starsFor(opened.length - right)} right={right} asked={opened.length} bestRow={run.bestRow} xp={null} note="That is how your students see it."><ButtonLink href={back} size="lg" fullWidth>Back to the lesson</ButtonLink></LessonDone>;
}
