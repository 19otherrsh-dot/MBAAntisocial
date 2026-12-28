'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { GST_RATES, GST_STATES } from '@campus/core/payments/gst';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import appStyles from '@/app/(app)/app.module.css';
import styles from '../events/events.module.css';
import { costsMoney, newTicket, toRequest, type EventDraft, type TicketDraft } from './form';

interface Options {
  chapters: Array<{ id: string; name: string }>;
  wholeCollege: boolean;
  canSell: boolean;
  taxed: boolean;
}
const KINDS = [['reunion', 'Reunion'], ['meetup', 'Meetup'], ['talk', 'Talk'], ['other', 'Something else']].map(([value, label]) => ({ value, label }));

export default function EventForm({ initial, label, save }: { initial: EventDraft; label: string; save: (event: ReturnType<typeof toRequest>) => Promise<unknown> }) {
  const { data: options, error } = useApiQuery<Options>('/api/organise/options');
  if (error) return <LoadProblem error={error} />;
  if (!options) return <div className="skeleton" style={{ height: 520 }} />;
  // A lead has nothing to choose when there is one chapter.
  const start = options.wholeCollege || initial.chapter ? initial : { ...initial, chapter: options.chapters[0].id, audience: 'chapter' as const };
  return <Form initial={start} options={options} label={label} save={save} />;
}

function Form({ initial, options, label, save }: { initial: EventDraft; options: Options; label: string; save: (event: ReturnType<typeof toRequest>) => Promise<unknown> }) {
  const [draft, setDraft] = useState(initial);
  const submit = useAction(async () => save(toRequest(draft)));
  const set = <K extends keyof EventDraft>(field: K, value: EventDraft[K]) => setDraft((current) => ({ ...current, [field]: value }));
  const bind = (field: Exclude<keyof EventDraft, 'tickets' | 'audience'>) => ({ value: draft[field], onChange: (event: { target: { value: string } }) => set(field, event.target.value), error: submit.fieldErrors[field] });
  const paid = costsMoney(draft.tickets);
  const audiences = [...(options.wholeCollege ? [{ value: 'college', label: 'Everyone' }, { value: 'batches', label: 'Some batches' }] : []), ...(draft.chapter ? [{ value: 'chapter', label: 'Its chapter' }] : [])];
  const chooseChapter = (chapter: string) => setDraft((current) => ({ ...current, chapter, audience: chapter ? 'chapter' : current.audience === 'chapter' ? 'college' : current.audience }));

  return (
    <form className={appStyles.stack} style={{ maxWidth: 760 }} noValidate onSubmit={(event) => { event.preventDefault(); void submit.run(); }}>
      <section className={appStyles.card} aria-labelledby="what">
        <h2 id="what" className={appStyles.section}>What and when</h2>
        <Input label="Name" maxLength={120} placeholder="Class of 2015, ten years on" {...bind('title')} />
        <div className={appStyles.two}>
          <Input label="Starts" type="datetime-local" {...bind('startsAt')} />
          <Input label="Ends" type="datetime-local" {...bind('endsAt')} />
          <Select label="Kind" options={KINDS} {...bind('kind')} />
        </div>
        <div className={appStyles.two}>
          <Input label="Place" optional maxLength={200} placeholder="Main lawn, north gate" {...bind('venue')} />
          <Input label="City" optional maxLength={80} {...bind('city')} />
        </div>
        <Input label="Link to join online" optional type="url" placeholder="https://" hint="Only people with a ticket see it." {...bind('link')} />
        <Textarea label="About" optional rows={5} maxLength={4000} showCount {...bind('about')} />
      </section>

      <section className={appStyles.card} aria-labelledby="who">
        <h2 id="who" className={appStyles.section}>Who it is for</h2>
        <div className={appStyles.two}>
          {options.chapters.length > 0 && <Select label="Run by" value={draft.chapter} onChange={(event) => chooseChapter(event.target.value)} options={[...(options.wholeCollege ? [{ value: '', label: 'The college' }] : []), ...options.chapters.map(({ id, name }) => ({ value: id, label: `${name} chapter` }))]} />}
          {audiences.length > 1 && <Select label="Who can see it and book" value={draft.audience} onChange={(event) => set('audience', event.target.value as EventDraft['audience'])} options={audiences} />}
          {draft.audience === 'batches' && <Input label="Which batches" placeholder="2015, 2016" inputMode="numeric" value={draft.batches} onChange={(event) => set('batches', event.target.value)} error={Object.entries(submit.fieldErrors).find(([field]) => field.startsWith('audiences'))?.[1]} />}
        </div>
        <div className={appStyles.two}>
          <Input label="Places in all" type="number" min={1} inputMode="numeric" hint="Counting guests." {...bind('capacity')} />
          <Input label="Guests each person may bring" type="number" min={0} max={10} inputMode="numeric" {...bind('maxGuests')} />
          <Input label="Booking closes" optional type="datetime-local" hint="When it starts, if you leave this empty." {...bind('closesAt')} />
        </div>
      </section>

      <Tickets tickets={draft.tickets} onChange={(tickets) => set('tickets', tickets)} options={options} errors={submit.fieldErrors} />

      {paid && (
        <section className={appStyles.card} aria-labelledby="refunds">
          <h2 id="refunds" className={appStyles.section}>Refunds</h2>
          <div className={appStyles.two}>
            <Input label="Full refund if they cancel by" optional type="datetime-local" hint="Leave it empty for no refunds. If you cancel the event, everyone always gets everything back." {...bind('refundUntil')} />
            {options.taxed && <Select label="State it happens in" options={[{ value: '', label: 'Same as the college' }, ...Object.entries(GST_STATES).map(([value, name]) => ({ value, label: name }))]} hint="Decides which GST applies." {...bind('state')} />}
          </div>
        </section>
      )}
      {submit.error && <Banner variant="danger">{Object.keys(submit.fieldErrors).length ? 'Some of this needs another look. See the notes above.' : submit.error}</Banner>}
      <div><Button type="submit" loading={submit.pending}>{label}</Button></div>
    </form>
  );
}

function Tickets({ tickets, onChange, options, errors }: { tickets: TicketDraft[]; onChange: (tickets: TicketDraft[]) => void; options: Options; errors: Record<string, string> }) {
  const set = (key: string, change: Partial<TicketDraft>) => onChange(tickets.map((ticket) => (ticket.key === key ? { ...ticket, ...change } : ticket)));
  const add = (who: TicketDraft['who']) => onChange([...tickets, newTicket(who, String(Date.now()))]);
  return (
    <fieldset className={`${appStyles.card} ${styles.types}`} style={{ border: '1px solid var(--line)', padding: 'var(--s-5)' }}>
      <legend className="sr-only">Tickets</legend>
      <div>
        <h2 className={appStyles.section}>Tickets</h2>
        <p className={appStyles.hint}>{options.canSell ? 'Prices include GST. Put 0 for free.' : options.wholeCollege ? 'Free, until you connect Razorpay under Payments.' : 'Your events are free to come to. The alumni office can set up one that costs money.'}</p>
      </div>
      {errors.ticketTypes && <Banner variant="danger">{errors.ticketTypes}</Banner>}
      {tickets.map((ticket, index) => {
        const wrong = (field: string) => errors[`ticketTypes.${index}.${field}`];
        return (
          <div key={ticket.key} className={styles.type} role="group" aria-label={`Ticket ${index + 1}`}>
            <Input label="Name" maxLength={60} value={ticket.name} onChange={(event) => set(ticket.key, { name: event.target.value })} error={wrong('name')} />
            <Select label="For" value={ticket.who} disabled={ticket.taken > 0} onChange={(event) => set(ticket.key, { who: event.target.value as TicketDraft['who'] })} options={[{ value: 'alum', label: 'Alumni' }, { value: 'guest', label: 'Their guests' }]} />
            {options.canSell && <Input label="Price, ₹" inputMode="decimal" value={ticket.price} onChange={(event) => set(ticket.key, { price: event.target.value })} error={wrong('price')} />}
            <Input label="Most" optional inputMode="numeric" type="number" min={0} value={ticket.limit} onChange={(event) => set(ticket.key, { limit: event.target.value })} error={wrong('limit')} />
            {options.canSell && ticket.who === 'alum' && <Input label="Members, ₹" optional inputMode="decimal" value={ticket.memberPrice} onChange={(event) => set(ticket.key, { memberPrice: event.target.value })} error={wrong('memberPrice')} />}
            {options.canSell && options.taxed && <Select label="GST" value={ticket.gstRate} onChange={(event) => set(ticket.key, { gstRate: event.target.value })} options={GST_RATES.map((rate) => ({ value: String(rate), label: `${rate}%` }))} />}
            {ticket.taken > 0 ? <p className={appStyles.hint}>{ticket.taken} gone. A new price is for people who book from now on.</p> : tickets.length > 1 ? <Button size="sm" variant="ghost" aria-label={`Remove ${ticket.name || 'ticket'}`} onClick={() => onChange(tickets.filter((each) => each.key !== ticket.key))}>Remove</Button> : <span />}
          </div>
        );
      })}
      {tickets.length < 10 && (
        <div className="row gap-2 wrap">
          <Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => add('alum')}>Ticket for alumni</Button>
          <Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => add('guest')}>Ticket for guests</Button>
        </div>
      )}
    </fieldset>
  );
}
