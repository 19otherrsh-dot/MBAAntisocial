'use client';

import { Flag, GraduationCap, Undo2 } from 'lucide-react';
import ButtonLink from '@campus/ui/ButtonLink';
import LoadProblem from '@campus/ui/LoadProblem';
import { useApiQuery } from '@campus/ui/client/hooks';
import { pluralise } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';
import { Row, Rows } from '@/components/rows/Rows';

/** What nobody else can do for them. Nothing waiting, and it is not there. */
export default function Waiting() {
  const { data, error } = useApiQuery<{ reports: number; looks: number; alumni: number }>('/api/campus/waiting');
  if (!data) return <LoadProblem error={error} />;
  if (data.reports + data.looks + data.alumni === 0) return null;
  return (
    <section className={styles.section} aria-label="Waiting for you">
      <h3 className={styles.sectionHead}>Waiting for you</h3>
      <Rows>
        {data.looks > 0 && (
          <Row lead={<Undo2 size={18} />} title={`${pluralise(data.looks, 'person', 'people')} asked for a second look`} meta="Something of theirs was hidden, and they think that is wrong" aside={<ButtonLink size="sm" href="/moderation">Look</ButtonLink>} />
        )}
        {data.reports > 0 && (
          <Row lead={<Flag size={18} />} title={`${pluralise(data.reports, 'thing')} people reported`} meta="Hide it, or leave it as it is" aside={<ButtonLink size="sm" href="/moderation">Decide</ButtonLink>} />
        )}
        {data.alumni > 0 && (
          <Row lead={<GraduationCap size={18} />} title={`${pluralise(data.alumni, 'person says', 'people say')} they graduated from here`} meta="Until you confirm it, they cannot post referrals" aside={<ButtonLink size="sm" variant="secondary" href="/admin?who=unconfirmed">Check</ButtonLink>} />
        )}
      </Rows>
    </section>
  );
}
