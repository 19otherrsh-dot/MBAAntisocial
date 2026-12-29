'use client';

import type { Course } from '@campus/core/lessons/service';
import LoadProblem from '@campus/ui/LoadProblem';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useViewer } from '@/components/layout/viewer';
import { LeagueLine } from '@/components/game/League';
import CoursePath from '@/components/learn/CoursePath';
import PractiseMore from '@/components/learn/PractiseMore';
import GameCard from '@/components/today/GameCard';
import SoonStrip from '@/components/today/SoonStrip';
import StaffToday from '@/components/today/StaffToday';
import styles from '@/components/learn/learn.module.css';

export default function HomePage() {
  const { isStaff } = useViewer();
  return isStaff ? <StaffToday /> : <StudentHome />;
}

/** The path, with the day's quests beside it. What cannot wait is one line at the top. */
function StudentHome() {
  const { data, error } = useApiQuery<Course>('/api/lessons');
  return (
    <div className={styles.home}>
      <div className={styles.homeMain}>
        <SoonStrip />
        <LoadProblem error={error} />
        {data ? <CoursePath course={data} /> : <div className="skeleton" style={{ height: 620 }} />}
      </div>
      <aside className={styles.homeSide} aria-label="Quests and practice">
        <GameCard />
        <LeagueLine />
        <PractiseMore mistakes={data?.mistakes ?? 0} />
      </aside>
    </div>
  );
}
