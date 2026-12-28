'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Building, CalendarDays, Search } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Input } from '@campus/ui/Field';
import { Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { companyKeyOf } from '@campus/core/company';
import { formatDayInline, pluralise } from '@campus/core/utils';
import styles from '../app.module.css';
import hub from './companies.module.css';
import { usePortal } from '@/lib/client/portal';

interface CompanyEntry {
  key: string;
  name: string;
  questions: number;
  offers: number;
  contacts: number;
  tracking: boolean;
  nextVisit: string | null;
}

type Filter = 'all' | 'tracking' | 'visiting';

export default function CompaniesPage() {
  const portal = usePortal();
  const { data, loading, error } = useApiQuery<{ companies: CompanyEntry[] }>('/api/companies');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const companies = useMemo(() => data?.companies ?? [], [data]);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    // Match the name as typed, or the employer it stands for ("Boston Consulting" finds BCG).
    const key = companyKeyOf(search);
    return companies.filter(
      (company) =>
        (!words || company.name.toLowerCase().includes(words) || (key !== '' && company.key === key)) &&
        (filter === 'all' || (filter === 'tracking' ? company.tracking : company.nextVisit !== null))
    );
  }, [companies, search, filter]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>{portal.words.employers}</h2>
          <p className={styles.pageSubtitle}>
            Everything your campus knows about each one, on a page: questions, offers, seniors, visits.
          </p>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.searchBox}>
          <Input
            aria-label={`Search ${portal.words.employers.toLowerCase()}`}
            placeholder={`Search ${portal.words.employers.toLowerCase()}`}
            icon={<Search size={15} />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Segmented
          ariaLabel="Filter companies"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'tracking', label: 'On my list', count: companies.filter((c) => c.tracking).length },
            { value: 'visiting', label: 'Visiting', count: companies.filter((c) => c.nextVisit).length },
          ]}
        />
      </div>

      <LoadProblem error={error} />

      {loading ? (
        <div className={styles.cardGrid}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton" style={{ height: 112 }} />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          art={<Building size={40} strokeWidth={1.4} />}
          title={companies.length === 0 ? 'Nothing here yet' : 'No match'}
          body={
            companies.length === 0
              ? 'A place appears here once anyone on campus logs a question or an offer, or you track it.'
              : 'Nobody has added anything about that one. Track it to start its page.'
          }
          action={
            <ButtonLink href={`/pipeline?add=${encodeURIComponent(search.trim())}`}>Track {search.trim() || 'a company'}</ButtonLink>
          }
        />
      ) : (
        <div className={styles.cardGrid}>
          {shown.map((company) => (
            <Link key={company.key} href={`/companies/${company.key}`} className={hub.card}>
              <div className="row between gap-2">
                <span className={hub.cardName}>{company.name}</span>
                {company.tracking && <Chip tone="violet">On your list</Chip>}
              </div>
              <span className={hub.cardFacts}>
                {[
                  company.questions > 0 && pluralise(company.questions, 'question'),
                  company.offers > 0 && pluralise(company.offers, 'offer report'),
                  company.contacts > 0 && `${pluralise(company.contacts, 'contact')} of yours`,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Nothing logged yet'}
              </span>
              {company.nextVisit && (
                <span className={hub.cardVisit}>
                  <CalendarDays size={13} /> On campus {formatDayInline(company.nextVisit)}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
