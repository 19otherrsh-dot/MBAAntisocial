'use client';

import { useEffect, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { keepPage } from '@/lib/client/offline';
import styles from '@/app/(app)/app.module.css';

/** Saves the page it is on, and says so only once that is true. */
export default function KeepOffline({ ready }: { ready: string }) {
  const [kept, setKept] = useState(false);
  useEffect(() => {
    let here = true;
    // With no signal the page came out of the store, so it is already there.
    (navigator.onLine ? keepPage(window.location.pathname) : Promise.resolve(true)).then((done) => here && setKept(done), () => undefined);
    return () => { here = false; };
  }, []);
  return <p role="status" className={`${styles.hint} row gap-2`}>{kept && <><CloudOff size={15} aria-hidden /> {ready}</>}</p>;
}
