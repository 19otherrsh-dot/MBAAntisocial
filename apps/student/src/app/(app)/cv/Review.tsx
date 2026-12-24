'use client';

import { CircleAlert, CircleCheck, Lightbulb } from 'lucide-react';
import type { CvNote } from '@campus/core/cv/checks';
import { pluralise } from '@campus/core/utils';
import { Banner } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from './cv.module.css';

/** What a careful reader would say. No AI, and nothing leaves the app. */
export default function Review({ id, stale }: { id: string; stale: boolean }) {
  const { data, error } = useApiQuery<{ pages: number; allowed: number; notes: CvNote[] }>(`/api/cv/versions/${id}/review`);
  const fixes = data?.notes.filter((note) => note.level === 'fix').length ?? 0;
  return (
    <section className={styles.section} aria-labelledby="review">
      <div className={styles.sectionHead}>
        <h3 className={styles.title} id="review">Before you send it</h3>
        {data && <span className={styles.note}>{pluralise(data.pages, 'page')}</span>}
      </div>
      {stale && <p className={styles.note}>Save to check your changes.</p>}
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 120 }} />}
      {data && (
        <>
          <p className={styles.note} role="status">{fixes > 0 ? `${pluralise(fixes, 'thing')} to fix.` : 'Nothing that has to change.'}</p>
          <ul className={styles.notes}>
            {fixes === 0 && <li><CircleCheck size={16} style={{ color: 'var(--teal-text)' }} aria-hidden /><span>It fits your college’s format.</span></li>}
            {data.notes.map((note, i) => (
              <li key={i}>
                {note.level === 'fix' ? <CircleAlert size={16} style={{ color: 'var(--rose-text)' }} aria-label="Fix" /> : <Lightbulb size={16} style={{ color: 'var(--amber-text)' }} aria-label="Tip" />}
                <span>{note.text}{note.about && <span className={styles.about}>{note.about}</span>}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
