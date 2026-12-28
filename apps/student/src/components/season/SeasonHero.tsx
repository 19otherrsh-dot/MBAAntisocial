import type { SeasonPhase } from '@/lib/season/phase';
import { formatDate, pluralise } from '@campus/core/utils';
import type { Season } from './types';
import styles from './season.module.css';

/** The countdown, or the day count once the season is under way. */
export default function SeasonHero({ season, phase, advice }: { season: Season; phase: Exclude<SeasonPhase, { state: 'off' }>; /** For whoever is preparing. */ advice: boolean }) {
  const counting = phase.state === 'countdown';
  return (
    <section className={styles.hero} aria-label={season.name}>
      <span className={styles.heroNumber} aria-hidden>
        {counting ? phase.days : phase.day}
      </span>
      <div>
        <p className={styles.heroTitle}>
          {counting ? `${pluralise(phase.days, 'day')} to ${season.name}` : `Day ${phase.day} of ${season.name}`}
        </p>
        <p className={styles.heroNote}>
          {counting
            ? `Starts ${formatDate(season.startsAt)}.${advice ? ' A little every day beats a lot in the last week.' : ''}`
            : phase.daysLeft === 0
              ? 'Last day.'
              : `Runs to ${formatDate(season.endsAt)}.`}
        </p>
      </div>
    </section>
  );
}
