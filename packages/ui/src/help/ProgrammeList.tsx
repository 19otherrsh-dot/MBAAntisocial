'use client';

import Link from 'next/link';
import { PROGRAMME_STATUS_META } from '@campus/core/mentoring/states';
import type { ProgrammeView } from '@campus/core/mentoring/programmes';
import { formatDate, pluralise } from '@campus/core/utils';
import { Avatar, Chip } from '../Display';
import styles from './help.module.css';

/** What a programme is up to, in a line. */
function news({ status, goals, checkIns, months, dueAt }: ProgrammeView): string {
  if (status === 'requested') return `Asked for ${pluralise(months, 'month')}`;
  const done = goals.filter((goal) => goal.doneAt).length;
  const parts = [`${done} of ${pluralise(goals.length, 'goal')} done`, pluralise(checkIns.length, 'check-in')];
  if (status === 'active' && dueAt) parts.push(`until ${formatDate(dueAt)}`);
  return parts.join(' · ');
}

export default function ProgrammeList({ programmes, base }: { programmes: ProgrammeView[]; base: string }) {
  return (
    <div className={styles.stack} style={{ gap: 'var(--s-3)' }}>
      {programmes.map((programme) => {
        const status = PROGRAMME_STATUS_META[programme.status];
        // Whoever has to act next is told so.
        const yours = programme.side === 'mentor' && (programme.status === 'requested' || (programme.status === 'active' && programme.checkIns.some((entry) => !entry.reply)));
        return (
          <Link key={programme._id} href={`${base}/${programme._id}`} className={styles.row}>
            <Avatar name={programme.with.name} image={programme.with.image} seed={programme.with._id} size={40} />
            <span className={styles.bylineText}>
              <span className={styles.name} style={{ display: 'block' }}>{programme.with.name}</span>
              {news(programme)}
            </span>
            {yours ? <Chip tone="amber">Needs you</Chip> : <Chip tone={status.tone}>{status.label}</Chip>}
          </Link>
        );
      })}
    </div>
  );
}
