'use client';

import Link from 'next/link';
import { MIN_REPORTABLE_COHORT } from '@campus/core/constants';
import type { AppealPage } from '@campus/core/giving/read';
import { inRupees } from '@campus/core/payments/paise';
import { cn, formatDate } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import { Banner, Chip } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import appStyles from '@/app/(app)/app.module.css';
import GiveForm from './GiveForm';
import { Raised } from './Giving';
import styles from './giving.module.css';

export default function Appeal({ id }: { id: string }) {
  const { data: appeal, error, refetch } = useApiQuery<AppealPage>(`/api/giving/${id}`);
  if (error) return <LoadProblem error={error} />;
  if (!appeal) return <div className="skeleton" style={{ height: 420 }} />;
  return (
    <>
      <div className={appStyles.head}>
        <div>
          <Link href="/giving" className={appStyles.postLink}>All appeals</Link>
          <h1>{appeal.title}</h1>
          {appeal.taking && appeal.endsAt && <p>Until {formatDate(appeal.endsAt)}</p>}
        </div>
      </div>
      <div className={styles.detail}>
        <div className={appStyles.stack}>
          {appeal.state === 'draft' && <Banner variant="info" title="Not open yet">Only the alumni office can see this. Open it from Office, Giving.</Banner>}
          <section className={appStyles.card} aria-label="How it is going"><Raised appeal={appeal} />{appeal.mine && <div><Chip tone="teal">You have given</Chip></div>}</section>
          {appeal.about && <section className={appStyles.card} aria-label="About"><p className={styles.about}>{appeal.about}</p></section>}
        </div>
        <div>
          {appeal.taking && <GiveForm appeal={appeal} onPromised={refetch} />}
          {appeal.state === 'closed' && <section className={appStyles.card}><h2 className={appStyles.section}>This appeal has closed</h2><p>Thank you to everyone who gave.</p></section>}
        </div>
        <div className={appStyles.stack}>
          {appeal.contest && <Batches appeal={appeal} />}
          {appeal.wall && appeal.wall.length > 0 && (
            <section className={appStyles.card} aria-labelledby="wall">
              <div><h2 id="wall" className={appStyles.section}>With thanks to</h2><p className={appStyles.hint}>People who gave and were happy to be named, newest first.</p></div>
              <ul className={styles.wall}>{appeal.wall.map((giver, i) => <li key={`${giver.name}${i}`}>{giver.name} {giver.gradYear && <span className={styles.year}>{giver.gradYear}</span>}</li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

/** Batch against batch, by the share of each that has given: money alone would always favour the oldest. */
function Batches({ appeal: { batches, batch: ours } }: { appeal: AppealPage }) {
  const shown = batches.filter(({ share }) => share !== null);
  const quiet = batches.length - shown.length;
  return (
    <section className={appStyles.card} aria-labelledby="batches">
      <div><h2 id="batches" className={appStyles.section}>Batch against batch</h2><p className={appStyles.hint}>By the share of each batch that has given, so a small batch can win.</p></div>
      {shown.length > 0 && (
        <ol className={styles.batches}>
          {shown.map(({ gradYear, share, givers, raised }) => (
            <li key={gradYear} className={cn(styles.batch, gradYear === ours && styles.ours)}>
              <span>{gradYear}{gradYear === ours && <span className="sr-only"> (your batch)</span>}</span>
              <span className={styles.bar} aria-hidden><span style={{ width: `${share}%` }} /></span>
              <span>{share}% <span className={styles.year}>{givers} gave {inRupees(raised!)}</span></span>
            </li>
          ))}
        </ol>
      )}
      <p className={appStyles.hint}>
        {shown.length === 0 ? `A batch appears here once ${MIN_REPORTABLE_COHORT} of its people have given.` : quiet > 0 ? `${quiet === 1 ? 'One more batch has' : `${quiet} more batches have`} started. Each appears once ${MIN_REPORTABLE_COHORT} of its people have given.` : ''}
      </p>
    </section>
  );
}
