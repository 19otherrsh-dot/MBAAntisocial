'use client';

import { useState } from 'react';
import type { PaymentRow } from '@campus/core/payments/office';
import { inRupees, toPaise } from '@campus/core/payments/paise';
import Button from '../Button';
import Dialog from '../Dialog';
import { Banner } from '../Display';
import { Checkbox, Input } from '../Field';
import { useToast } from '../Toast';
import { api } from '../client/api';
import { useAction } from '../client/hooks';
import { TAKES_BACK } from './labels';


export default function Refund({ path, payment, onClose, onDone }: { path: string; payment: PaymentRow; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  // One per opening of this form, so a second press is not a second refund.
  const [once] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(String(payment.refundable / 100));
  const [reason, setReason] = useState('');
  const [takeBack, setTakeBack] = useState(false);
  const paise = toPaise(amount);
  const valid = paise !== null && paise >= 100 && paise <= payment.refundable;
  const { byHand, wholeOnly } = payment;
  const refund = useAction(async () => {
    await api.post(`${path}/${payment.id}/refund`, { amount: paise, reason, takeBack, once });
    if (byHand) toast.success('Recorded', 'Send the money back yourself, if you have not already.');
    else toast.success('Refund on its way', 'Banks usually take five to seven working days.');
    onDone();
  });
  return (
    <Dialog
      open onClose={onClose} title={`Refund ${payment.name}`} description={`${payment.description}, ${inRupees(payment.amount)} paid.`}
      footer={<><Button variant="ghost" onClick={onClose}>Never mind</Button><Button variant="danger" loading={refund.pending} disabled={!valid || reason.trim().length < 3} onClick={() => refund.run()}>Refund {valid ? inRupees(paise) : ''}</Button></>}
    >
      {byHand && <Banner variant="warning">This did not come through Razorpay, so it cannot go back that way. Send the money yourself, then record it here.</Banner>}
      {refund.error && <Banner variant="danger">{refund.error}</Banner>}
      <Input label="Amount, ₹" inputMode="decimal" readOnly={wholeOnly} value={amount} onChange={(event) => setAmount(event.target.value)} hint={wholeOnly ? 'All of it, because the receipt is cancelled with it.' : `Up to ${inRupees(payment.refundable)}.${byHand ? '' : ' It goes back to however they paid.'}`} error={valid ? undefined : `Between ₹1 and ${inRupees(payment.refundable)}.`} />
      <Input label="Why" maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} hint="They see this, and it goes on the credit note." error={refund.fieldErrors.reason} />
      {wholeOnly ? <p>{TAKES_BACK[payment.purpose]}.</p> : <Checkbox label={TAKES_BACK[payment.purpose]} checked={takeBack} onChange={setTakeBack} />}
    </Dialog>
  );
}
