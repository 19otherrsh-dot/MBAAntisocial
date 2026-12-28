'use client';

import { useState } from 'react';
import type { GivingDesk } from '@campus/core/giving/office';
import LoadProblem from '@campus/ui/LoadProblem';
import { Segmented } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';
import Head from '../Head';
import Appeals from './Appeals';
import Gifts from './Gifts';
import GivingSetup from './GivingSetup';
import Pledges from './Pledges';
import Statement from './Statement';

const SECTIONS = [{ value: 'appeals', label: 'Appeals' }, { value: 'gifts', label: 'Gifts' }, { value: 'pledges', label: 'Promises' }, { value: 'statement', label: 'Tax statement' }, { value: 'setup', label: 'Set-up' }] as const;
type Section = (typeof SECTIONS)[number]['value'];

export default function GivingOffice() {
  const { data, error, refetch } = useApiQuery<GivingDesk>('/api/office/giving');
  const [chosen, setChosen] = useState<Section | null>(null);
  const section = chosen ?? (data && !data.setup.pan ? 'setup' : 'appeals');
  return (
    <>
      <Head title="Giving" body="Raise money for your college, give receipts, and have the year ready for the tax department." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 420 }} />}
      {data && (
        <div className={styles.stack}>
          <Segmented<Section> ariaLabel="Section" value={section} onChange={setChosen} options={[...SECTIONS]} />
          {section === 'appeals' && <Appeals desk={data} onChanged={refetch} onSetUp={() => setChosen('setup')} />}
          {section === 'gifts' && <Gifts desk={data} onChanged={refetch} />}
          {section === 'pledges' && <Pledges />}
          {section === 'statement' && <Statement />}
          {section === 'setup' && <GivingSetup setup={data.setup} onChanged={refetch} />}
        </div>
      )}
    </>
  );
}
