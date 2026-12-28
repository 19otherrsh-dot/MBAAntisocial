'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { FIRST_DAY, LAW, taxYearLabel, taxYearOf } from '@campus/core/giving/law';
import type { StatementSummary } from '@campus/core/giving/statement';
import { inRupees } from '@campus/core/payments/paise';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Stat } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { useApiQuery } from '@campus/ui/client/hooks';
import styles from '@/app/(app)/app.module.css';

const PATH = '/api/office/giving/statement';

export default function Statement() {
  const now = taxYearOf(new Date());
  const [year, setYear] = useState(String(now));
  const { data, error } = useApiQuery<StatementSummary>(PATH, { year });
  const years = Array.from({ length: now - taxYearOf(FIRST_DAY) + 1 }, (_, i) => String(now - i));
  return (
    <div className={styles.narrow}>
      <section className={styles.card} aria-labelledby="statement">
        <div>
          <h2 id="statement" className={styles.section}>What the tax department needs</h2>
          <p className={styles.hint}>Once a year your college sends it a statement of donations, {LAW.statement}. That is what gives each donor their certificate, {LAW.certificate}, to claim a deduction with. Both are due by 31 May.</p>
        </div>
        <Select label="Tax year" value={year} onChange={(event) => setYear(event.target.value)} options={years.map((each) => ({ value: each, label: taxYearLabel(Number(each)) }))} />
        <LoadProblem error={error} />
        {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
        {data && (
          <>
            <div className={styles.stats}>
              <Stat value={data.ready.gifts} label="Ready to report" meta={inRupees(data.ready.amount)} />
              <Stat value={data.short.gifts} label="Missing tax details" meta={inRupees(data.short.amount)} tone={data.short.gifts > 0 ? 'amber' : undefined} />
            </div>
            {data.short.gifts > 0 && <Banner variant="warning">The form asks for a number and address for every donor, so these are left off it. Under Gifts, show the ones without a tax number, and ask those people. They can also add it themselves, under You, Giving.</Banner>}
            {data.bigCash > 0 && <Banner variant="warning">{pluralise(data.bigCash, 'cash gift')} of more than ₹2,000. The donor gets no deduction for those. Ask your accountant how to report them.</Banner>}
            {data.test > 0 && <p className={styles.hint}>{pluralise(data.test, 'gift')} made with practice keys left out.</p>}
            <div className="row gap-2 wrap">
              <ButtonLink plain href={`${PATH}/file?year=${year}&what=form`} download disabled={data.ready.gifts === 0} icon={<Download size={15} />}>Rows for {data.form}</ButtonLink>
              <ButtonLink plain href={`${PATH}/file?year=${year}&what=gifts`} download variant="secondary" icon={<Download size={15} />}>Every gift, with receipts</ButtonLink>
            </div>
          </>
        )}
      </section>
      <section className={styles.card} aria-labelledby="how">
        <h2 id="how" className={styles.section}>What to do with them</h2>
        <ol className={styles.hint} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s-2)', margin: 0, paddingLeft: 'var(--s-5)', listStyle: 'decimal' }}>
          <li>Give both files to your accountant, who checks one against the other.</li>
          <li>On the income tax portal, open {LAW.statement} and download its template.</li>
          <li>Copy the rows into the template. The columns are in the same order as in the form; use the choices in the template’s own lists where it has them.</li>
          <li>File it by 31 May. The portal then makes the certificates, and you send each donor theirs.</li>
        </ol>
        <p className={styles.hint}>The rows have people’s tax numbers in full. Keep the file somewhere safe, and delete it when it has been filed. Every download is in your activity log.</p>
      </section>
    </div>
  );
}
