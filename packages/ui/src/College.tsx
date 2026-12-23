'use client';

import { useState } from 'react';
import { api } from './client/api';
import { Select } from './Field';
import { useToast } from './Toast';
import styles from './college.module.css';

export interface CollegeChoice {
  id: string;
  name: string;
  active: boolean;
}

/** A logo an admin linked to, so it can be any size and can stop loading. */
export function CollegeLogo({ src, name }: { src: string; name: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  // eslint-disable-next-line @next/next/no-img-element -- any https host, chosen by the college
  return <img className={styles.logo} src={src} alt={`${name} logo`} onError={() => setBroken(true)} />;
}

interface CollegeProps {
  brand: { name: string; logoUrl: string } | null;
  colleges: CollegeChoice[];
  className?: string;
}

/** Whose college this is and, for someone at more than one, the way to the others. */
export default function College({ brand, colleges, className }: CollegeProps) {
  const toast = useToast();
  const [switching, setSwitching] = useState(false);
  const active = colleges.find((college) => college.active);

  if (colleges.length < 2 && !brand?.logoUrl) return null;

  const switchTo = async (membershipId: string) => {
    setSwitching(true);
    try {
      await api.post('/api/me/college', { membershipId });
      // A full load, so nothing from the other college is left on screen.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a soft navigation would keep it
      window.location.assign('/home');
    } catch (caught) {
      setSwitching(false);
      toast.error('Could not switch college', caught instanceof Error ? caught.message : undefined);
    }
  };

  return (
    <div className={`${styles.college} ${className ?? ''}`}>
      {brand && <CollegeLogo src={brand.logoUrl} name={brand.name} />}
      {colleges.length > 1 ? (
        <div className={styles.picker}>
          <Select
            aria-label="College"
            value={active?.id}
            disabled={switching}
            onChange={(event) => switchTo(event.target.value)}
            options={colleges.map((college) => ({ value: college.id, label: college.name }))}
          />
        </div>
      ) : (
        <span className={styles.name}>{brand?.name}</span>
      )}
    </div>
  );
}
