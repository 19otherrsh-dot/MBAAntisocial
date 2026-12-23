'use client';

import { useState } from 'react';
import type { PaymentRow } from '@campus/core/payments/office';
import { inRupees, toPaise } from '@campus/core/payments/paise';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Checkbox, Input } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';

const TAKES_BACK = { event: 'Cancel their booking too', dues: 'End this membership too' } as const;

export default function Refund({ payment, onClose, onDone }: { payment: PaymentRow; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  // One per opening of this form, so a second press is not a second refund.
  const [once] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(String(payment.refundable / 100));
  const [reason, setReason] = useState('');
  const [takeBack, setTakeBack] = useState(false);
  const paise = toPaise(amount);
  const valid = paise !== null && paise >= 100 && paise <= payment.refundable;
  const refund = useAction(async () => {
    await api.post(`/api/office/payments/${payment.id}/refund`, { amount: paise, reason, takeBack, once });
    toast.success('Refund on its way', 'Banks usually take five to seven working days.');
    onDone();
  });
  return (
    <Dialog
      open onClose={onClose} title={`Refund ${payment.name}`} description={`${payment.description}, ${inRupees(payment.amount)} paid.`}
      footer={<><Button variant="ghost" onClick={onClose}>Never mind</Button><Button variant="danger" loading={refund.pending} disabled={!valid || reason.trim().length < 3} onClick={() => refund.run()}>Refund {valid ? inRupees(paise) : ''}</Button></>}
    >
      {refund.error && <Banner variant="danger">{refund.error}</Banner>}
      <Input label="Amount, ₹" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} hint={`Up to ${inRupees(payment.refundable)}. It goes back to however they paid.`} error={valid ? undefined : `Between ₹1 and ${inRupees(payment.refundable)}.`} />
      <Input label="Why" maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} hint="They see this, and it goes on the credit note." error={refund.fieldErrors.reason} />
      <Checkbox label={TAKES_BACK[payment.purpose]} checked={takeBack} onChange={setTakeBack} />
    </Dialog>
  );
}
