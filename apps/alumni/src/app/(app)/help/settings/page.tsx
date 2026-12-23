import { Suspense } from 'react';
import CalendarCard from '@campus/ui/help/CalendarCard';
import Offer from '@/components/help/Offer';
import styles from '@/app/(app)/app.module.css';

export default function Page() {
  return (
    <div className={styles.narrow}>
      <Offer />
      <Suspense><CalendarCard /></Suspense>
    </div>
  );
}
