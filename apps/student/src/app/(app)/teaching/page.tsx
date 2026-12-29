'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap, Plus } from 'lucide-react';
import type { LearningReport } from '@campus/core/lessons/report';
import type { WrittenUnit } from '@campus/core/lessons/college';
import { LIMITS } from '@campus/core/lessons/write';
import { PORTALS } from '@campus/core/portals';
import { formatDate, pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Chip, EmptyState } from '@campus/ui/Display';
import LoadProblem from '@campus/ui/LoadProblem';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { Row, Rows } from '@/components/rows/Rows';
import { useViewer } from '@/components/layout/viewer';
import styles from '../app.module.css';
import HowItGoes from './HowItGoes';
import UnitDialog from './UnitDialog';

const forWhom = (portals: WrittenUnit['portals']) => (portals.length ? portals.map((id) => PORTALS[id].short).join(', ') : 'everyone');

/** The lessons a college wrote itself, and how its students do in all of them. */
export default function TeachingPage() {
  const router = useRouter();
  const { isStaff } = useViewer();
  const { data, error } = useApiQuery<{ units: WrittenUnit[] }>(isStaff ? '/api/teaching' : null);
  const report = useApiQuery<LearningReport>(isStaff ? '/api/teaching/report' : null);
  const [adding, setAdding] = useState(false);
  if (!isStaff) return <EmptyState art={<GraduationCap size={40} strokeWidth={1.4} />} title="Institute staff only" body="This is where your college writes its own lessons." action={<ButtonLink href="/home">Back to your path</ButtonLink>} />;
  const units = data?.units ?? [];
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Lessons</h2>
          <p className={styles.pageSubtitle}>Write your own, and see what your students find hard.</p>
        </div>
        {units.length > 0 && units.length < LIMITS.units && <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>New unit</Button>}
      </div>
      <LoadProblem error={error} />
      {!data ? !error && <div className="skeleton" style={{ height: 200 }} /> : units.length === 0 ? (
        <EmptyState
          art={<GraduationCap size={40} strokeWidth={1.4} />} title="Teach what only you can"
          body="How placements work here, the questions your recruiters ask, the week before the exam. Your lessons come first on every student’s path, ahead of ours."
          action={<Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>Write your first unit</Button>}
        />
      ) : (
        <section className={styles.section} aria-label="Your units">
          <h3 className={styles.sectionHead}>Written by your college</h3>
          <Rows>
            {units.map((unit) => (
              <Row
                key={unit._id} name={unit.title} title={<>{unit.title} <Chip tone={unit.live ? 'teal' : 'slate'}>{unit.live ? 'On the path' : 'Draft'}</Chip></>}
                meta={[pluralise(unit.lessons.length, 'lesson'), pluralise(unit.lessons.reduce((sum, { questions }) => sum + questions, 0), 'question'), `for ${forWhom(unit.portals)}`, `changed ${formatDate(unit.updatedAt)}`].join(' · ')}
                aside={<ButtonLink size="sm" variant="secondary" href={`/teaching/${unit._id}`} aria-label={`Open ${unit.title}`}>Open</ButtonLink>}
              />
            ))}
          </Rows>
        </section>
      )}
      <LoadProblem error={report.error} />
      {report.data ? <HowItGoes report={report.data} /> : !report.error && <div className="skeleton" style={{ height: 180 }} />}
      {adding && <UnitDialog onClose={() => setAdding(false)} onSave={async (unit) => { const { id } = await api.post<{ id: string }>('/api/teaching', unit); router.push(`/teaching/${id}`); }} />}
    </>
  );
}
