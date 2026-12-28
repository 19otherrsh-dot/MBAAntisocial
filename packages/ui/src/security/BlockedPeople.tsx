'use client';

import type { Blocked } from '@campus/core/safety/blocks';
import { formatDate } from '@campus/core/utils';
import Button from '../Button';
import { Banner } from '../Display';
import { api } from '../client/api';
import LoadProblem from '../LoadProblem';
import { useAction, useApiQuery } from '../client/hooks';
import styles from './security.module.css';

/** Whom you have blocked, and the way back. Nothing at all for the many who never have. */
export default function BlockedPeople() {
  const { data, error, refetch } = useApiQuery<{ people: Blocked[] }>('/api/blocks');
  const unblock = useAction(async (id: string) => {
    await api.delete('/api/blocks', undefined, { person: id });
    refetch();
  });
  // Whoever came to unblock someone should not think that there is nobody.
  if (!data) return <LoadProblem error={error} />;
  if (data.people.length === 0) return null;
  return (
    <section className={styles.settingsSection} aria-labelledby="blocked">
      <div>
        <h3 className={styles.settingsTitle} id="blocked">People you blocked</h3>
        <p className={styles.settingsHint}>You do not see each other here, and cannot write to or book each other. They have not been told.</p>
      </div>
      {unblock.error && <Banner variant="danger">{unblock.error}</Banner>}
      <ul className={styles.people}>
        {data.people.map((person) => (
          <li key={person.id}>
            <span>{person.name} <span className="dim">since {formatDate(person.since)}</span></span>
            <Button size="sm" variant="secondary" disabled={unblock.pending} aria-label={`Unblock ${person.name}`} onClick={() => unblock.run(person.id)}>Unblock</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
