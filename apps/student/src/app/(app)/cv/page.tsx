'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Banner, Segmented } from '@campus/ui/Display';
import styles from '../app.module.css';
import Editor from './Editor';
import FormatDialog from './FormatDialog';
import Versions from './Versions';
import { useCv } from './useCv';

const VIEWS = [{ value: 'write', label: 'Your CV' }, { value: 'versions', label: 'Versions' }] as const;
type View = (typeof VIEWS)[number]['value'];

export default function CvPage() {
  return <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}><Studio /></Suspense>;
}

function Studio() {
  const router = useRouter();
  const view: View = useSearchParams().get('view') === 'versions' ? 'versions' : 'write';
  const { data, error, mutate, refetch } = useCv();
  const [formatting, setFormatting] = useState(false);
  const show = (next: View) => router.replace(next === 'write' ? '/cv' : '/cv?view=versions', { scroll: false });
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>CV studio</h2>
          <p className={styles.pageSubtitle}>Write everything once. Then make a version for each kind of job, in your college’s format.</p>
        </div>
        {data?.canSetFormat && <Button variant="secondary" icon={<SlidersHorizontal size={15} />} onClick={() => setFormatting(true)}>College format</Button>}
      </div>
      <Segmented ariaLabel="CV studio" options={VIEWS} value={view} onChange={show} />
      {error && <Banner variant="danger">{error}</Banner>}
      {!data && !error && <div className="skeleton" style={{ height: 420 }} />}
      {data && view === 'write' && <Editor data={data} onSaved={(saved) => mutate((current) => ({ ...current, ...saved }))} onVersions={() => show('versions')} />}
      {data && view === 'versions' && <Versions data={data} onChanged={(saved) => mutate((current) => ({ ...current, ...saved }))} onWrite={() => show('write')} />}
      {formatting && data && <FormatDialog format={data.format} onClose={() => setFormatting(false)} onSaved={() => { setFormatting(false); refetch(); }} />}
    </>
  );
}
