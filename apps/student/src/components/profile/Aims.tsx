'use client';

import { ROLE_TRACK_META } from '@campus/core/constants';
import type { Portal } from '@campus/core/portals';
import { cn } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';

/** As many as a profile keeps. */
const MOST = 8;

/** The kinds of work someone is aiming for, from what their field leads to. Anything else already on their profile stays, and can be taken off. */
export default function Aims({ portal, value, onChange }: { portal: Portal; value: string[]; onChange: (value: string[]) => void }) {
  const offered = portal.tracks.map((track) => ROLE_TRACK_META[track].label);
  return (
    <div className={styles.checkGrid} role="group" aria-label="What are you aiming at?">
      {[...new Set([...offered, ...value])].map((aim) => {
        const chosen = value.includes(aim);
        return (
          <button
            key={aim}
            type="button"
            aria-pressed={chosen}
            disabled={!chosen && value.length >= MOST}
            className={cn(styles.checkTile, chosen && styles.checkTileActive)}
            onClick={() => onChange(chosen ? value.filter((other) => other !== aim) : [...value, aim])}
          >
            {aim}
          </button>
        );
      })}
    </div>
  );
}
