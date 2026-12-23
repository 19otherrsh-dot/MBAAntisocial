import styles from '@/app/alumni.module.css';
import { UPCOMING } from './upcoming';

export default function Points() {
  return (
    <ul className={styles.points}>
      {UPCOMING.map((point) => (
        <li key={point.title} className={styles.point}>
          <span className={styles.pointIcon}>{point.icon}</span>
          <h2>{point.title}</h2>
          <p>{point.body}</p>
        </li>
      ))}
    </ul>
  );
}
