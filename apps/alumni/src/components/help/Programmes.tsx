'use client';

import { Sprout } from 'lucide-react';
import type { ProgrammeView } from '@campus/core/mentoring/programmes';
import LoadProblem from '@campus/ui/LoadProblem';
import { EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import ProgrammeList from '@campus/ui/help/ProgrammeList';
import Head from '../office/Head';

export default function Programmes() {
  const { data, error } = useApiQuery<{ programmes: ProgrammeView[] }>('/api/programmes');
  return (
    <>
      <Head title="Programmes" body="One student, a few months, goals you both can see. Nothing starts until you say yes." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
      {data?.programmes.length === 0 && <EmptyState art={<Sprout size={32} strokeWidth={1.4} />} title="No requests yet" body="They appear here when a student asks. You can turn programmes on or off under Your offer." />}
      {data && data.programmes.length > 0 && <ProgrammeList programmes={data.programmes} base="/help/programmes" />}
    </>
  );
}
