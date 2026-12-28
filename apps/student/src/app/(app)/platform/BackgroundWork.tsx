'use client';

import { CircleCheck, RotateCw, TriangleAlert } from 'lucide-react';
import Button from '@campus/ui/Button';
import { pluralise, timeAgo } from '@campus/core/utils';
import { Row, Rows } from '@/components/rows/Rows';
import styles from '../app.module.css';

export interface Jobs {
  counts: Partial<Record<'queued' | 'running' | 'done' | 'failed', number>>;
  failed: Array<{ _id: string; type: string; campus: string; error: string; finishedAt: string | null }>;
}

/** What the service does by itself: imports, emails, reminders. One line while all is well, since then there is nothing to do about it. */
export default function BackgroundWork({ jobs: { counts, failed }, onRetry }: { jobs: Jobs; onRetry: (id: string) => void }) {
  const gaveUp = counts.failed ?? 0;
  const busy = (counts.queued ?? 0) + (counts.running ?? 0);
  return (
    <section className={styles.section} aria-labelledby="background-work">
      <h3 id="background-work" className={styles.sectionHead}>Background work</h3>
      <Rows>
        <Row
          lead={gaveUp > 0 ? <TriangleAlert size={18} style={{ color: 'var(--amber-text)' }} /> : <CircleCheck size={18} style={{ color: 'var(--teal-text)' }} />}
          title={gaveUp > 0 ? `${pluralise(gaveUp, 'job')} stopped after repeated errors` : 'All is well'}
          meta={[busy > 0 ? `${busy} under way or waiting` : 'Nothing waiting', `${(counts.done ?? 0).toLocaleString('en-IN')} finished in the last 30 days`].join(' · ')}
        />
        {failed.map((job) => (
          <Row
            key={job._id}
            title={<>{job.type}{job.campus && <span className="dim"> · {job.campus}</span>}</>}
            meta={<>{job.error} {job.finishedAt && `· ${timeAgo(job.finishedAt)}`}</>}
            aside={<Button size="sm" variant="secondary" icon={<RotateCw size={14} />} onClick={() => onRetry(job._id)}>Try again</Button>}
          />
        ))}
      </Rows>
      {failed.length > 0 && <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>Trying again carries on from where it stopped.</p>}
    </section>
  );
}
