'use client';

import { useState } from 'react';
import { isRight, starsFor } from '@campus/core/lessons/mark';
import type { Item } from '@campus/core/lessons/types';
import type { PortalId } from '@campus/core/portals';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import Mascot from '@/components/game/Mascot';
import LessonDone from '@/components/learn/LessonDone';
import LessonPlayer from '@/components/learn/LessonPlayer';
import type { Run } from '@/components/learn/run';
import styles from '@/components/learn/learn.module.css';

export default function TryLesson({ portal, field, title, items }: { portal: PortalId; field: string; title: string; items: readonly Item[] }) {
  const [stage, setStage] = useState<'hello' | 'playing' | Run>('hello');
  const back = `/for/${portal}`;

  if (stage === 'playing') return <main id="content" className={styles.alone}><h1 className="sr-only">{title}</h1><LessonPlayer items={items} leaveTo={back} onDone={setStage} /></main>;
  if (stage === 'hello') {
    return (
      <main id="content" className={styles.alone}>
        <div className={styles.done}>
          <Mascot mood="happy" size={140} />
          <h1 className={styles.doneTitle}>{title}</h1>
          <p className={styles.doneNote}>{field}. {items.length} quick questions, about two minutes. No account needed.</p>
          <div className={styles.doneActions}>
            <Button size="lg" fullWidth onClick={() => setStage('playing')}>Start</Button>
            <ButtonLink href={back} size="lg" fullWidth variant="secondary">Back</ButtonLink>
          </div>
        </div>
      </main>
    );
  }
  const right = items.filter((item) => isRight(item, stage.firsts.get(item.ref)!)).length;
  return (
    <main id="content" className={styles.alone}>
      <h1 className="sr-only">{title}</h1>
      <LessonDone stars={starsFor(items.length - right)} right={right} asked={items.length} bestRow={stage.bestRow} xp={null} note="With an account, this would be day one of your streak.">
        <ButtonLink href={`/register?field=${portal}`} size="lg" fullWidth>Create a free account</ButtonLink>
        <ButtonLink href="/#fields" size="lg" fullWidth variant="secondary">Try another field</ButtonLink>
      </LessonDone>
    </main>
  );
}
