import type { LearningReport } from '@campus/core/lessons/report';
import { ENOUGH_PEOPLE } from '@campus/core/lessons/limits';
import { pluralise } from '@campus/core/utils';
import { Explain } from '@campus/ui/Display';
import { Figure, Row, Rows } from '@/components/rows/Rows';
import styles from '../app.module.css';
import { sayShare } from './shares';

/** What a batch finds hard, and what it has done. Groups only. */
export default function HowItGoes({ report }: { report: LearningReport }) {
  if (report.lessons.length === 0) return <p className="muted">Figures come once at least {ENOUGH_PEOPLE} students have finished the same lesson.</p>;
  return (
    <>
      {report.hardest.length > 0 && (
        <section className={styles.section} aria-label="What they find hard">
          <h3 className={styles.sectionHead}>What your students find hard</h3>
          <Rows>
            {report.hardest.map(({ ref, question, answer, lesson, share }) => (
              <Row key={ref} title={question} meta={`${answer} · from ${lesson}`} aside={<Figure value={sayShare(share)} note="right first time" />} />
            ))}
          </Rows>
        </section>
      )}
      <section className={styles.section} aria-label="Lessons done">
        <h3 className={styles.sectionHead}>Lessons they have done</h3>
        <Rows>
          {report.lessons.map(({ id, title, unit, people }) => <Row key={id} title={title} meta={unit} aside={<Figure value={people} note="students" />} />)}
        </Rows>
      </section>
      <Explain title="Who these figures are about">
        Nobody in particular. Each is a count for the whole college, nothing is shown until {pluralise(ENOUGH_PEOPLE, 'student')} have done a lesson, and shares are rounded. No page shows how one student did.
      </Explain>
    </>
  );
}
