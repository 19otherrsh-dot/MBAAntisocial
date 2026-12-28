'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, UsersRound } from 'lucide-react';
import { HELP_TOPICS } from '@campus/core/alumni/topics';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Avatar, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import type { Person } from '@/lib/people/directory';
import styles from '@/app/(app)/app.module.css';

interface Results {
  people: Person[];
  pagination: { page: number; total: number; hasMore: boolean };
}
interface Options {
  years: number[];
  programmes: string[];
  cities: string[];
}

const any = (label: string, values: ReadonlyArray<string | number>) => [{ value: '', label }, ...values.map((value) => ({ value: String(value), label: String(value) }))];

export default function Directory() {
  const [q, setQ] = useState('');
  // Arrived from a chapter's page: only its members.
  const chapter = useSearchParams().get('chapter') ?? '';
  const [filters, setFilters] = useState({ year: '', city: '', helpWith: '' });
  const typed = useDebounced(q.trim());
  const query = { q: typed, gradFrom: filters.year, gradTo: filters.year, city: filters.city, helpWith: filters.helpWith, chapter, limit: 24 };
  const { data, error, mutate } = useApiQuery<Results>('/api/directory', query);
  const { data: options } = useApiQuery<Options>('/api/directory/options');
  const more = useButtonAction(async () => {
    const next = await api.get<Results>('/api/directory', { ...query, page: data!.pagination.page + 1 });
    mutate((current) => ({ people: [...current.people, ...next.people], pagination: next.pagination }));
  });
  const set = (field: keyof typeof filters) => (event: { target: { value: string } }) => setFilters({ ...filters, [field]: event.target.value });
  const filtered = Boolean(typed || filters.year || filters.city || filters.helpWith || chapter);

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>Directory</h1>
          <p>People who chose to be found. Each decides who sees their email, phone and employer.</p>
        </div>
      </div>
      <div className={styles.filters} role="search">
        <Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name, city, skill, company" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select label="Batch" value={filters.year} onChange={set('year')} options={any('Any year', options?.years ?? [])} />
        <Select label="City" value={filters.city} onChange={set('city')} options={any('Any city', options?.cities ?? [])} />
        <Select label="Happy to help with" value={filters.helpWith} onChange={set('helpWith')} options={[{ value: '', label: 'Anything' }, ...Object.entries(HELP_TOPICS).map(([value, label]) => ({ value, label }))]} />
      </div>
      <p className={styles.hint} role="status" style={{ marginBottom: 'var(--s-3)', minHeight: '1.5em' }}>
        {data ? pluralise(data.pagination.total, 'person', 'people') : ''}{chapter && data && <> in this chapter. <Link href="/directory" className={styles.postLink}>Show everyone</Link></>}
      </p>
      <LoadProblem error={error} />
      {!data && !error && <div className={styles.people}>{[0, 1, 2].map((row) => <div key={row} className="skeleton" style={{ height: 96 }} />)}</div>}
      {data?.people.length === 0 && (
        <EmptyState art={<UsersRound size={28} />} title={filtered ? 'Nobody matches that' : 'Nobody is listed yet'} body={filtered ? 'Try fewer words, or another year.' : 'People appear here once they join and choose to be found.'} />
      )}
      {data && data.people.length > 0 && (
        <div className={styles.people}>
          {data.people.map((person) => (
            <Link key={person.id} href={`/people/${person.id}`} className={styles.person}>
              <Avatar name={person.name} image={person.image} seed={person.id} size={44} />
              <span className={styles.personText}>
                <span className={styles.personName}>{person.name}</span>
                <span>{[person.programme, person.gradYear].filter(Boolean).join(', ')}</span>
                {(person.jobTitle || person.employer) && <span>{[person.jobTitle, person.employer].filter(Boolean).join(', ')}</span>}
                {person.city && <span>{person.city}</span>}
                {Boolean(person.helpWith?.length) && <span style={{ marginTop: 'var(--s-1)' }}><Chip tone="teal">Happy to help</Chip></span>}
              </span>
            </Link>
          ))}
        </div>
      )}
      {data?.pagination.hasMore && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 'var(--s-5)' }}>
          <Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button>
        </div>
      )}
    </>
  );
}
