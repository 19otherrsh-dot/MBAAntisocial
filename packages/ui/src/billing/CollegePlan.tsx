'use client';

import LoadProblem from '../LoadProblem';
import { useState } from 'react';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import type { MyPlan, OfferingView } from '@campus/core/billing/buy';
import { METRIC_META, METRICS, PLANS, type PlanId } from '@campus/core/plans/registry';
import { GST_STATES } from '@campus/core/payments/gst';
import { inRupees } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import Button from '../Button';
import ButtonLink from '../ButtonLink';
import Dialog from '../Dialog';
import { Banner, Chip } from '../Display';
import { Input, Select, Textarea } from '../Field';
import { api } from '../client/api';
import { useAction, useApiQuery } from '../client/hooks';
import { invoiceTitle } from '../payments/labels';
import styles from '../payments/payments.module.css';
import { useToast } from '../Toast';

const PATH = '/api/college-plan';
/** A full page load on purpose: only the payment page may load the payment form, and that rule takes effect as a page loads. */
// eslint-disable-next-line @next/next/no-location-assign-relative-destination -- as above
const goPay = (payment: string) => window.location.assign(`/pay/${payment}`);

/** A college's own plan, for its admins. The same in both apps. */
export default function CollegePlan() {
  const { data, error, refetch } = useApiQuery<MyPlan>(PATH);
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 320 }} />;
  return (
    <div className={styles.stack}>
      <Standing plan={data} />
      {data.asked.length > 0 && <Waiting plan={data} onChanged={refetch} />}
      {data.open && data.canBuy && data.asked.length === 0 && <Choose plan={data} onChanged={refetch} />}
      {data.paid.length > 0 && <Paid plan={data} />}
      {data.contact && <p className={styles.hint}>Questions about your plan or a bill: <a className={styles.link} href={`mailto:${data.contact}`}>{data.contact}</a></p>}
    </div>
  );
}

const day = (date: Date | null) => (date ? formatDate(date) : '');
/** What each standing means, in a sentence. */
const SAYS: Record<MyPlan['standing']['state'], (plan: MyPlan) => { title: string; body: string; tone: 'teal' | 'amber' | 'rose'; chip: string }> = {
  free: () => ({ title: 'Free for now', body: 'You have not been asked to pay for anything. If that changes, you will hear well before it does.', tone: 'teal', chip: 'Free' }),
  trial: ({ standing }) => ({ title: `Your trial runs until ${day(standing.endsAt)}`, body: 'Everything is switched on. Choose a plan at any time: a year starts on the day you pay.', tone: 'teal', chip: 'Trial' }),
  paid: ({ standing, current }) => ({ title: `${current?.name} until ${day(standing.endsAt)}`, body: 'The next year can be bought in the last three months, and starts when this one ends.', tone: 'teal', chip: 'Paid' }),
  grace: ({ standing }) => ({ title: `Your ${standing.trial ? 'trial' : 'plan'} ended on ${day(standing.endsAt)}`, body: `Nothing changes until ${day(standing.limitedAt)}. After that nobody new can join, and bulk email, uploads and AI stop, until you choose a plan.`, tone: 'amber', chip: 'Ended' }),
  limited: ({ standing }) => ({ title: `Your ${standing.trial ? 'trial' : 'plan'} ended on ${day(standing.endsAt)}`, body: 'Everything is still here, and everyone can still sign in and take their data. Nobody new can join, and bulk email, uploads and AI are off, until you choose a plan.', tone: 'rose', chip: 'On hold' }),
};

function Standing({ plan }: { plan: MyPlan }) {
  const { title, body, tone, chip } = SAYS[plan.standing.state](plan);
  return (
    <section className={`${styles.card} ${styles.narrow}`} aria-labelledby="standing">
      <div className={styles.cardHead}><h2 id="standing" className={styles.section}>{title}</h2><Chip tone={tone}>{chip}</Chip></div>
      <p className={styles.hint}>{body}</p>
    </section>
  );
}

function Waiting({ plan, onChanged }: { plan: MyPlan; onChanged: () => void }) {
  const withdraw = useAction(async (id: string) => { await api.delete(PATH, { id }); onChanged(); });
  return (
    <section className={`${styles.card} ${styles.narrow}`} aria-labelledby="waiting">
      <div>
        <h2 id="waiting" className={styles.section}>Waiting for your transfer</h2>
        <p className={styles.hint}>Your plan starts as soon as the money arrives and we have matched it. Transfers can take a working day or two.</p>
      </div>
      {withdraw.error && <Banner variant="danger">{withdraw.error}</Banner>}
      {plan.asked.map((bill) => (
        <div key={bill.id} className={styles.stack}>
          <dl className={styles.facts}>
            <dt>For</dt><dd>{bill.description}</dd>
            <dt>Amount</dt><dd><strong>{inRupees(bill.amount)}</strong></dd>
            <dt>Pay to</dt><dd>{plan.bank.name}</dd>
            <dt>Account</dt><dd>{plan.bank.account}</dd>
            <dt>IFSC</dt><dd>{plan.bank.ifsc}{plan.bank.bank && `, ${plan.bank.bank}`}</dd>
            <dt>Pay by</dt><dd>{formatDate(new Date(new Date(bill.at).getTime() + plan.payWithinDays * 86_400_000))}</dd>
          </dl>
          <div className="row gap-2 wrap">
            {bill.invoices.length > 0
              ? bill.invoices.map((invoice) => <ButtonLink key={invoice.id} href={`/invoices/${invoice.id}`} variant="secondary" icon={<FileText size={15} />}>{invoiceTitle(invoice.kind)} {invoice.number}</ButtonLink>)
              : <><ButtonLink href={`/bills/${bill.id}`} variant="secondary" icon={<FileText size={15} />}>Proforma invoice</ButtonLink><Button variant="ghost" loading={withdraw.pending} onClick={() => withdraw.run(bill.id)}>Choose again</Button></>}
          </div>
          {bill.invoices.length === 0 && plan.contact && <p className={styles.hint}>If your accounts office needs a tax invoice before it can pay, write to us and we will send one.</p>}
        </div>
      ))}
    </section>
  );
}

const APP = { student: 'Student app', alumni: 'Alumni app' } as const;

function Choose({ plan, onChanged }: { plan: MyPlan; onChanged: () => void }) {
  const [buying, setBuying] = useState<OfferingView | null>(null);
  if (plan.offerings.length === 0) return null;
  return (
    <section className={styles.stack} aria-labelledby="choose">
      <h2 id="choose" className={styles.section}>{plan.standing.state === 'paid' ? 'Renew for another year' : 'Choose a plan'}</h2>
      <div className={styles.plans}>
        {plan.offerings.map((offering) => (
          <article key={offering.id} className={styles.card} aria-label={offering.name}>
            <div>
              <div className={styles.cardHead}><h3 className={styles.section}>{offering.name}</h3>{offering.agreed && <Chip tone="teal">Agreed with you</Chip>}</div>
              <p><span className={styles.price}>{inRupees(offering.price)}</span> <span className={styles.hint}>a year{plan.rate > 0 && `, plus ${plan.rate}% GST`}</span></p>
            </div>
            {offering.about && <p>{offering.about}</p>}
            <ul className={`${styles.hint} ${styles.plain}`}>
              <li>{(Object.keys(APP) as Array<keyof typeof APP>).filter((app) => offering.apps[app]).map((app) => APP[app]).join(' and ')}</li>
              {METRICS.flatMap((metric) => {
                const limit = (PLANS[offering.plan as PlanId]?.limits as Partial<Record<typeof metric, number>>)[metric];
                return limit === undefined ? [] : [<li key={metric}>{METRIC_META[metric].label}: up to {limit.toLocaleString('en-IN')} {METRIC_META[metric].period.replace('this month', 'a month')}</li>];
              })}
            </ul>
            <div style={{ marginTop: 'auto' }}><Button aria-label={`Choose ${offering.name}`} onClick={() => setBuying(offering)}>Choose</Button></div>
          </article>
        ))}
      </div>
      {buying && <Buy plan={plan} offering={buying} onClose={() => setBuying(null)} onDone={() => { setBuying(null); onChanged(); }} />}
    </section>
  );
}

function Buy({ plan, offering, onClose, onDone }: { plan: MyPlan; offering: OfferingView; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ ...plan.billTo, name: plan.billTo.name || plan.college });
  const [how, setHow] = useState<'online' | 'bank'>(plan.ways.bank ? 'bank' : 'online');
  const buy = useAction(async () => {
    const { payment } = await api.post<{ payment?: string }>(PATH, { offering: offering.id, how, billTo: form });
    if (payment) return goPay(payment);
    toast.success('Your proforma invoice is ready');
    onDone();
  });
  const bind = (field: keyof typeof form) => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: buy.fieldErrors[`billTo.${field}`] });
  const left = (Object.keys(APP) as Array<keyof typeof APP>).filter((app) => plan.apps[app] && !offering.apps[app]);
  const ways = [...(plan.ways.bank ? [{ value: 'bank', label: 'Bank transfer, from an invoice' }] : []), ...(plan.ways.online ? [{ value: 'online', label: 'Online now, by card, UPI or net banking' }] : [])];
  return (
    <Dialog
      open onClose={onClose} title={`${offering.name}, one year`} description={`${inRupees(offering.total)} in all${plan.rate > 0 ? `, with ${plan.rate}% GST` : ''}.`}
      footer={<><Button variant="ghost" onClick={onClose}>Not now</Button><Button loading={buy.pending} onClick={() => buy.run()}>{how === 'online' ? `Pay ${inRupees(offering.total)}` : 'Get the invoice'}</Button></>}
    >
      {buy.error && !Object.keys(buy.fieldErrors).length && <Banner variant="danger">{buy.error}</Banner>}
      {left.length > 0 && <Banner variant="warning">This does not include the {left.map((app) => APP[app].toLowerCase()).join(' or the ')}, which your college uses now. We will write to you before closing it.</Banner>}
      <Select label="How will you pay?" value={how} onChange={(event) => setHow(event.target.value as typeof how)} options={ways} />
      <Input label="Invoice made out to" maxLength={160} {...bind('name')} />
      <Textarea label="Address" rows={2} maxLength={400} {...bind('address')} />
      <Select label="State" options={[{ value: '', label: 'Choose' }, ...Object.entries(GST_STATES).map(([value, label]) => ({ value, label }))]} {...bind('state')} />
      <Input label="Your college’s GSTIN" optional maxLength={15} spellCheck={false} {...bind('gstin')} />
    </Dialog>
  );
}

function Paid({ plan }: { plan: MyPlan }) {
  return (
    <section className={`${styles.card} ${styles.narrow}`} aria-labelledby="paid">
      <h2 id="paid" className={styles.section}>What you have paid</h2>
      {plan.paid.map((payment) => (
        <div key={payment.id} className={styles.cardHead}>
          <div><p>{payment.description}</p><p className={styles.hint}>{formatDate(payment.at)}</p>{payment.invoices.map((invoice) => <Link key={invoice.id} href={`/invoices/${invoice.id}`} className={styles.link}>{invoiceTitle(invoice.kind)} {invoice.number}</Link>)}</div>
          <strong>{inRupees(payment.amount)}</strong>
        </div>
      ))}
    </section>
  );
}
