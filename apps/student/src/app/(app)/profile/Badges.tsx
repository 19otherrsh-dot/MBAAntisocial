import { Award, Lock } from 'lucide-react';
import { BADGES } from '@campus/core/constants';
import { cn } from '@campus/core/utils';
import styles from '../app.module.css';

export default function Badges({ earned }: { earned: readonly string[] }) {
  return (
    <section className={styles.settingsGroup}>
      <div>
        <h3 className={styles.settingsTitle}>Badges</h3>
        <p className={styles.settingsHint}>Mostly earned by doing things for other people. That is deliberate.</p>
      </div>
      <div className={styles.badgeGrid}>
        {BADGES.map(({ id, label, description }) => {
          const has = earned.includes(id);
          return (
            <div key={id} className={cn(styles.badgeCard, !has && styles.badgeCardLocked)}>
              <span className={styles.badgeIcon}>{has ? <Award size={16} /> : <Lock size={14} />}</span>
              <div>
                <div className={styles.badgeName}>{label}{!has && <span className="sr-only"> (not earned yet)</span>}</div>
                <p className={styles.badgeDesc}>{description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
