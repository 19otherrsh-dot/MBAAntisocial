import { Newspaper, ShieldCheck, UsersRound } from 'lucide-react';
import styles from '@/app/alumni.module.css';

/** What the platform is for, shown on the way in. */
export const POINTS = [
  { icon: <UsersRound size={16} />, title: 'Find your people', body: 'Search by batch, city, company, or what someone is happy to help with.' },
  { icon: <Newspaper size={16} />, title: 'Hear from your batch', body: 'News from your college, your batch and the chapter in your city.' },
  { icon: <ShieldCheck size={16} />, title: 'Share only what you want', body: 'You decide who sees your email, phone and employer, one by one.' },
];

export default function Points() {
  return (
    <ul className={styles.points}>
      {POINTS.map((point) => (
        <li key={point.title} className={styles.point}>
          <span className={styles.pointIcon}>{point.icon}</span>
          <h2>{point.title}</h2>
          <p>{point.body}</p>
        </li>
      ))}
    </ul>
  );
}
