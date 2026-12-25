'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, FileText, Plus } from 'lucide-react';
import { ROLE_TRACK_META } from '@campus/core/constants';
import { CV_LIMITS, tailor } from '@campus/core/cv/content';
import { pluralise, timeAgo } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Chip, EmptyState } from '@campus/ui/Display';
import styles from '../app.module.css';
import VersionDialog from './VersionDialog';
import type { CvData } from './useCv';

type Saved = Pick<CvData, 'content' | 'revision' | 'versions'>;

export default function Versions({ data, onChanged, onWrite }: { data: CvData; onChanged: (saved: Saved) => void; onWrite: () => void }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  if (data.versions.length === 0) {
    return <EmptyState art={<FileText size={40} strokeWidth={1.4} />} title="Write your CV first" body="Put in what you have done. You can then make a version for consulting, another for product, and so on." action={<Button onClick={onWrite}>Start writing</Button>} />;
  }
  return (
    <>
      <div className={styles.cardGrid}>
        {data.versions.map((version) => {
          const shown = tailor(data.content, version).entries.length;
          return (
            <article key={version._id} className={styles.resourceCard} aria-label={version.name}>
              <div className="row between gap-3">
                <h3 className={styles.resourceTitle}><Link href={`/cv/${version._id}`}>{version.name}</Link></h3>
                {version.track && <Chip tone={ROLE_TRACK_META[version.track].tone}>{ROLE_TRACK_META[version.track].label}</Chip>}
              </div>
              <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>{version.headline || `${shown} of ${pluralise(data.content.entries.length, 'entry', 'entries')}`}</p>
              <p className="dim" style={{ fontSize: 'var(--t-xs)' }}>Changed {timeAgo(version.updatedAt)}</p>
              <div className="row gap-2 wrap">
                <ButtonLink href={`/cv/${version._id}`} size="sm">Open</ButtonLink>
                <ButtonLink plain href={`/api/cv/versions/${version._id}/pdf`} aria-label={`PDF of ${version.name}`} size="sm" variant="secondary" icon={<Download size={14} />}>PDF</ButtonLink>
              </div>
            </article>
          );
        })}
      </div>
      {data.versions.length < CV_LIMITS.versions && <div><Button variant="secondary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>New version</Button></div>}
      {adding && <VersionDialog versions={data.versions} onClose={() => setAdding(false)} onAdded={(saved) => { onChanged(saved); router.push(`/cv/${saved.versions.at(-1)!._id}`); }} />}
    </>
  );
}
