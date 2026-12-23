'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Bot, Building, Plus } from 'lucide-react';
import Button from '@campus/ui/Button';
import { EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { pluralise } from '@campus/core/utils';
import { Contacts, Mentors, Offers, Opportunities, Process, Questions, Visits } from '../sections';
import type { CompanyHub } from '../types';
import styles from '../../app.module.css';

export default function CompanyPage() {
  const { key } = useParams<{ key: string }>();
  // Already URL-encoded by the router, so it goes back into a path unchanged.
  const { data, loading, error } = useApiQuery<CompanyHub>(`/api/companies/${key}`);

  if (loading) return <div className="skeleton" style={{ height: 480 }} />;
  if (error || !data) {
    return (
      <EmptyState
        art={<Building size={40} strokeWidth={1.4} />}
        title="Nothing here yet"
        body={error ?? undefined}
        action={
          <Link href="/companies">
            <Button variant="secondary">All companies</Button>
          </Link>
        }
      />
    );
  }

  const known = [
    data.questions.total > 0 && pluralise(data.questions.total, 'question'),
    data.offers.total > 0 && pluralise(data.offers.total, 'offer report'),
    data.mentors.length > 0 && `${pluralise(data.mentors.length, 'host')} who know it`,
  ].filter(Boolean);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/companies" className={styles.panelLink} style={{ marginBottom: 'var(--s-2)' }}>
            <ArrowLeft size={12} /> Companies
          </Link>
          <h2 className={styles.pageTitle}>{data.name}</h2>
          <p className={styles.pageSubtitle}>
            {known.length > 0 ? `From your campus: ${known.join(', ')}.` : 'Your campus has not logged anything here yet.'}
          </p>
        </div>
        <div className="row gap-2 wrap">
          <Link href={`/ai-interview?company=${encodeURIComponent(data.name)}${data.pipeline[0] ? `&track=${data.pipeline[0].track}` : ''}`}>
            <Button variant="secondary" icon={<Bot size={16} />}>
              Practise
            </Button>
          </Link>
          {data.pipeline.length === 0 && (
            <Link href={`/pipeline?add=${encodeURIComponent(data.name)}`}>
              <Button icon={<Plus size={16} />}>Track</Button>
            </Link>
          )}
        </div>
      </div>

      <div className={styles.homeColumns}>
        <div className="stack gap-5">
          <Questions company={data.name} questions={data.questions} />
          <Offers offers={data.offers} />
        </div>
        <div className="stack gap-5">
          <Visits visits={data.visits} />
          <Process company={data.name} pipeline={data.pipeline} />
          <Mentors company={data.name} mentors={data.mentors} />
          <Contacts contacts={data.contacts} />
          <Opportunities opportunities={data.opportunities} />
        </div>
      </div>
    </>
  );
}
