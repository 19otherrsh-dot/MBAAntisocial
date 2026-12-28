'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import BrandingFields, { type Branding } from '@/components/college/BrandingFields';
import UsageBars, { type UsageLine } from '@/components/college/UsageBars';
import styles from './engagement.module.css';

interface OwnCollege {
  name: string;
  branding: Branding;
  emailDomains: string[];
  hosts: string[];
  plan: string;
  usage: UsageLine[];
}

/** A college's own page: how it looks, and what it uses. */
export default function College() {
  const { data, error } = useApiQuery<OwnCollege>('/api/admin/college');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 420 }} />;

  return (
    <div className="stack gap-5">
      <section className={styles.panel} aria-labelledby="college-look">
        <h3 className={styles.panelTitle} id="college-look">
          {data.name}
        </h3>
        <Look college={data.name} saved={data.branding} />
      </section>

      <section className={styles.panel} aria-labelledby="college-usage">
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle} id="college-usage">
            Usage
          </h3>
          <span className={styles.panelNote}>{data.plan} plan</span>
        </div>
        <UsageBars usage={data.usage} />
        <p className={styles.panelNote}>
          {data.emailDomains.length > 0 ? `Email domains: ${data.emailDomains.join(', ')}. ` : 'No email domain set. '}
          {data.hosts.length > 0 ? `Web address: ${data.hosts.join(', ')}. ` : ''}
          The platform team sets these and the limits.
        </p>
      </section>
    </div>
  );
}

function Look({ college, saved }: { college: string; saved: Branding }) {
  const [branding, setBranding] = useState(saved);
  const router = useRouter();
  const toast = useToast();
  const save = useAction(async () => {
    await api.patch('/api/admin/college', branding);
    toast.success('Saved', 'Everyone sees it within a few seconds.');
    // The colours come from the server with the page.
    router.refresh();
  });

  return (
    <form
      className="stack gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save.run();
      }}
    >
      {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
      <BrandingFields college={college} value={branding} errors={save.fieldErrors} onChange={setBranding} />
      <div>
        <Button type="submit" loading={save.pending}>
          Save
        </Button>
      </div>
    </form>
  );
}
