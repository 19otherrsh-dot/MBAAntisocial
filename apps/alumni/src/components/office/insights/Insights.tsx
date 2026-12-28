'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { inRupees } from '@campus/core/payments/paise';
import { percentOf, type Share } from '@campus/core/reporting/span';
import type { OfficeReport, Period } from '@campus/core/reporting/report';
import { formatDate, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Stat } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';
import Head from '../Head';
import { Bars, Months } from './Charts';

/** As it arrives: dates are text. */
type Report = Omit<OfficeReport, 'freshness'> & { freshness: Omit<OfficeReport['freshness'], 'lastImportAt'> & { lastImportAt: string | null } };

const PERIODS: ReadonlyArray<{ value: `${Period}`; label: string; within: string }> = [
  { value: '30', label: 'Last 30 days', within: 'in the last 30 days' },
  { value: '90', label: 'Last 3 months', within: 'in the last 3 months' },
  { value: '365', label: 'Last 12 months', within: 'in the last 12 months' },
];
const shareText = (share: Share, none = 'Too early to say') => (share.of === 0 ? none : `${percentOf(share)}%`);
const outOf = (share: Share) => (share.of === 0 ? undefined : `${share.count.toLocaleString('en-IN')} of ${share.of.toLocaleString('en-IN')}`);

export default function Insights() {
  const [days, setDays] = useState<`${Period}`>('90');
  const { data, error } = useApiQuery<Report>(`/api/office/insights?days=${days}`);
  const within = PERIODS.find((period) => period.value === days)!.within;
  return (
    <>
      <Head title="Insights" body="How your alumni network is doing. These are counts, without names.">
        <Select aria-label="Period" value={days} onChange={(event) => setDays(event.target.value as `${Period}`)} options={PERIODS} />
        <ButtonLink plain href={`/api/office/insights/csv?days=${days}`} download="alumni-report.csv" variant="secondary" icon={<Download size={16} />}>Download</ButtonLink>
      </Head>
      <LoadProblem error={error} />
      {data ? <Sections report={data} within={within} /> : !error && <div className="skeleton" style={{ height: 620 }} />}
    </>
  );
}

function Sections({ report, within }: { report: Report; within: string }) {
  const { reach, members, help, events, giving, freshness } = report;
  if (reach.listed === 0 && members.all === 0) {
    return <Banner variant="info" title="Nothing to count yet" action={<ButtonLink href="/office/import" size="sm">Import a list</ButtonLink>}>Bring in your list of alumni, and this page fills up as they join.</Banner>;
  }
  const ofList = (value: number) => (reach.listed ? `${percentOf({ count: value, of: reach.listed })}%` : undefined);
  return (
    <div className={styles.stack}>
      <Section id="reach" title="Reach" hint={`Of the people on your list. ${pluralise(reach.joinedInPeriod, 'person', 'people')} joined ${within}.`}>
        <Bars
          max={reach.listed}
          bars={[
            { label: 'On your list', value: reach.listed },
            { label: 'Working email', value: reach.reachable, note: ofList(reach.reachable) },
            { label: 'Invited', value: reach.invited, note: ofList(reach.invited) },
            { label: 'Joined', value: reach.joined, note: ofList(reach.joined) },
          ]}
        />
        <h3>Joined each month</h3>
        <Months months={reach.months} label="Members who joined in each of the last twelve months" />
      </Section>

      <Section id="returning" title="Coming back">
        <div className={styles.stats}>
          <Stat value={members.all} label="Members" />
          <Stat value={members.active} label="Here in the last 30 days" meta={outOf({ count: members.active, of: members.all })} />
          <Stat value={shareText(members.returned)} label="Came back within 30 days of joining" meta={outOf(members.returned) ?? 'Needs people who joined a month ago'} />
        </div>
      </Section>

      <Section id="helping" title="Help for students">
        {help.overdue > 0 && <Banner variant="warning">{pluralise(help.overdue, 'request')} waiting more than a week for an answer. The alumni are reminded; a word from you may help.</Banner>}
        <div className={styles.stats}>
          <Stat value={help.asked} label="Requests" meta={within} />
          <Stat value={shareText(help.replied)} label="Answered within 7 days" meta={outOf(help.replied) ?? 'Needs requests a week old'} />
          <Stat value={help.sessions} label="Sessions held" meta={within} />
          <Stat value={help.referred} label="Referrals made" meta={within} />
        </div>
      </Section>

      <Section id="gatherings" title="Events">
        <div className={styles.stats}>
          <Stat value={events.held} label="Held" meta={events.ahead ? `${events.ahead} coming up` : within} />
          <Stat value={events.booked} label="Places booked" meta="guests included" />
          <Stat value={events.came} label="Checked in at the door" />
          <Stat value={events.alumni} label="Different alumni" />
        </div>
      </Section>

      {(giving.gifts > 0 || giving.open > 0) && (
        <Section id="giving" title="Giving">
          <div className={styles.stats}>
            <Stat value={inRupees(giving.raised)} label="Raised" meta={within} />
            <Stat value={giving.givers} label="Different people" />
            <Stat value={giving.gifts} label="Gifts" />
            <Stat value={giving.promised} label="Promises going on" />
          </div>
        </Section>
      )}

      <Section id="list" title="How good your list is" hint={freshness.lastImportAt ? `Last import: ${formatDate(freshness.lastImportAt)}.` : 'Nothing has been imported yet.'}>
        <Bars
          max={100}
          bars={([['Has an email', freshness.email], ['Has an employer', freshness.employer], ['Has a city', freshness.city], ['Members who checked their details this year', freshness.membersChecked]] as const)
            .filter(([, share]) => share.of > 0)
            .map(([label, share]) => ({ label, value: percentOf(share)!, unit: '%' }))}
        />
      </Section>

      {reach.batches.length > 0 && (
        <Section id="batches" title="By batch" hint="Where there are people still to reach.">
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.cards}`}>
              <thead><tr><th scope="col">Graduated</th><th scope="col">On your list</th><th scope="col">Working email</th><th scope="col">Invited</th><th scope="col">Joined</th></tr></thead>
              <tbody>
                {reach.batches.map((batch) => (
                  <tr key={batch.from}>
                    <td><Link href={`/office/records?state=not_joined&gradFrom=${batch.from}&gradTo=${batch.to}`} style={{ textDecoration: 'underline' }}>{batch.from} to {batch.to}</Link></td>
                    <td data-label="On your list">{batch.listed.toLocaleString('en-IN')}</td>
                    <td data-label="Working email">{batch.reachable.toLocaleString('en-IN')}</td>
                    <td data-label="Invited">{batch.invited.toLocaleString('en-IN')}</td>
                    <td data-label="Joined">{batch.joined.toLocaleString('en-IN')}{batch.listed > 0 && ` (${percentOf({ count: batch.joined, of: batch.listed })}%)`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={styles.card} aria-labelledby={id}>
      <div>
        <h2 id={id} className={styles.section}>{title}</h2>
        {hint && <p className={styles.hint}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}
