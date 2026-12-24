'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { AppealPage } from '@campus/core/giving/read';
import { RHYTHM_META } from '@campus/core/giving/rhythm';
import type { ShownAs } from '@campus/core/models/Giving';
import { RHYTHMS, type Rhythm } from '@campus/core/payments/provider';
import { inRupees, toPaise } from '@campus/core/payments/paise';
import { formatDate } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Switch } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import appStyles from '@/app/(app)/app.module.css';
import { goPay } from '@/lib/client/pay';
import { useViewer } from '@/lib/client/viewer';
import Choice from './Choice';
import DonorFields, { startDonor } from './DonorFields';

type How = 'now' | 'again' | 'later';
const HOW = [{ value: 'now', label: 'Once, now' }, { value: 'again', label: 'Regularly' }, { value: 'later', label: 'Promise for later' }] as const;
const SHOWN = [{ value: 'named', label: 'Show my name' }, { value: 'hidden', label: 'Keep it private' }] as const;
const EVERY = RHYTHMS.map((every) => ({ value: every, label: RHYTHM_META[every].label }));
const day = (from: number) => new Date(Date.now() + from * 86_400_000).toLocaleDateString('en-CA');

export default function GiveForm({ appeal, onPromised }: { appeal: AppealPage; onPromised: () => void }) {
  const toast = useToast();
  const viewer = useViewer();
  const { can, suggested } = appeal;
  const [amount, setAmount] = useState('');
  const [how, setHow] = useState<How>('now');
  const [every, setEvery] = useState<Rhythm>('month');
  const [times, setTimes] = useState('');
  const [auto, setAuto] = useState(can.auto);
  const [on, setOn] = useState('');
  const [shown, setShown] = useState<ShownAs | null>(appeal.wall ? appeal.shown : 'hidden');
  const [donor, setDonor] = useState(() => startDonor(viewer.name, appeal.donor));
  const [asked, setAsked] = useState(false);

  const paise = toPaise(amount);
  const foreign = donor.citizen === false;
  const canAuto = can.auto && !foreign;
  const parts = Number(times) || 0;
  const again = how === 'now' ? undefined : { every, times: how === 'later' ? Math.max(1, parts) : parts || null, auto: how === 'again' && auto && canAuto };
  const give = useAction(async () => {
    const { payment } = await api.post<{ payment?: string }>('/api/giving', {
      appeal: appeal.id, amount: paise, shown: shown ?? undefined, again, ...(how === 'later' ? { startsOn: new Date(`${on}T12:00:00`).toISOString() } : {}), donor: { ...donor, citizen: donor.citizen ?? undefined },
    });
    if (payment) return goPay(payment);
    toast.success('Thank you', 'We will remind you when it is due.');
    onPromised();
    setHow('now');
    setAmount('');
    setAsked(false);
  });
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setAsked(true);
    if (paise && shown && donor.citizen !== null && (how !== 'later' || on)) void give.run();
  };
  const errors = give.fieldErrors;
  const missing = (is: boolean, message: string) => (asked && is ? message : undefined);
  const stuck = foreign && !can.foreign;
  return (
    <form className={appStyles.card} onSubmit={submit} noValidate aria-labelledby="give">
      <h2 id="give" className={appStyles.section}>Give</h2>
      {suggested.length > 0 && <Choice label="How much" value={suggested.map(String).includes(String(paise)) ? String(paise) : null} onChange={(value) => setAmount(String(Number(value) / 100))} options={suggested.map((each) => ({ value: String(each), label: inRupees(each) }))} />}
      <Input label={suggested.length > 0 ? 'Or another amount, ₹' : 'Amount, ₹'} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} error={errors.amount ?? missing(!paise, 'Enter an amount.')} />
      <Choice<How> label="When" value={how} onChange={setHow} options={HOW} />
      {how === 'again' && (
        <>
          <div className={appStyles.two}>
            <Select label="How often" value={every} onChange={(event) => setEvery(event.target.value as Rhythm)} options={EVERY} />
            <Input label="How many times" optional inputMode="numeric" value={times} onChange={(event) => setTimes(event.target.value.replace(/\D/g, ''))} hint="Leave empty to go on until you stop it." error={errors['again.times'] ?? errors.again} />
          </div>
          {canAuto && <Switch checked={auto} onChange={setAuto} label="Let my bank send it by itself" hint="You agree to it once, on the next page, and can stop it here at any time. Otherwise we remind you each time." />}
        </>
      )}
      {how === 'later' && (
        <>
          <div className={appStyles.two}>
            <Input label="First gift on" type="date" min={day(0)} max={day(365)} value={on} onChange={(event) => setOn(event.target.value)} error={errors.startsOn ?? missing(!on, 'Choose a day.')} />
            <Input label="In how many parts" inputMode="numeric" placeholder="1" value={times} onChange={(event) => setTimes(event.target.value.replace(/\D/g, ''))} hint="Of the amount above, each." error={errors['again.times'] ?? errors.again} />
          </div>
          {parts > 1 && <Select label="How often" value={every} onChange={(event) => setEvery(event.target.value as Rhythm)} options={EVERY} />}
        </>
      )}
      {appeal.wall && <Choice<ShownAs> label="On the list of people who gave" hint="Never what you gave, and you can change this later. The alumni office always knows." value={shown} onChange={setShown} options={SHOWN} error={errors.shown ?? missing(!shown, 'Choose one.')} />}
      <DonorFields value={donor} onChange={setDonor} errors={{ ...errors, ...(asked && donor.citizen === null ? { 'donor.citizen': 'Choose one.' } : {}) }} last={appeal.donor} deduct={can.deduct} />
      {stuck && <Banner variant="warning" title="Not from here, we are sorry">The law asks a college to take gifts from foreign citizens in a separate, registered account, and this appeal does not have one. Please write to the alumni office.</Banner>}
      {give.error && !Object.keys(errors).length && <Banner variant="danger">{give.error}</Banner>}
      {paise && how !== 'now' && <p className={appStyles.hint}>{summary({ paise, how, every, parts, on })}</p>}
      <Button type="submit" size="lg" loading={give.pending} disabled={stuck}>{how === 'later' ? 'Promise it' : paise ? `Give ${inRupees(paise)}` : 'Give'}</Button>
      <p className={`${appStyles.hint} row gap-2`}><ShieldCheck size={15} aria-hidden /> Paid straight to your college. You get a receipt at once.</p>
    </form>
  );
}

function summary({ paise, how, every, parts, on }: { paise: number; how: How; every: Rhythm; parts: number; on: string }): string {
  const each = `${inRupees(paise)} ${RHYTHM_META[every].each}`;
  if (how === 'again') return parts ? `${each}, ${parts} times: ${inRupees(paise * parts)} in all.` : `${each}, until you stop it.`;
  const from = on ? ` from ${formatDate(new Date(`${on}T12:00:00`))}` : '';
  return parts > 1 ? `${each}${from}, ${parts} times: ${inRupees(paise * parts)} in all.` : `${inRupees(paise)}${on ? ` on ${formatDate(new Date(`${on}T12:00:00`))}` : ''}. Nothing is taken now.`;
}
