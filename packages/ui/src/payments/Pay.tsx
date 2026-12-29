'use client';

import { useState, useSyncExternalStore } from 'react';
import { ShieldCheck } from 'lucide-react';
import { inRupees } from '@campus/core/payments/paise';
import type { Checkout } from '@campus/core/payments/start';
import Button from '../Button';
import { Banner } from '../Display';
import { api, errorMessage } from '../client/api';
import styles from './payments.module.css';

const FORM = 'https://checkout.razorpay.com/v1/checkout.js';
interface RazorpayForm {
  open(): void;
  on(event: 'payment.failed', then: (failure: { error?: { description?: string } }) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayForm;
  }
}

function loadForm(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = FORM;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error('The payment form did not load. Check your connection, or an ad blocker, and try again.'));
    };
    document.head.append(script);
  });
}

type Stage = 'ready' | 'opening' | 'checking' | 'slow';
const never = () => () => {};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `to` is whose account the money goes into. */
export default function Pay({ checkout, back, to }: { checkout: Checkout; back: string; to: string }) {
  const [stage, setStage] = useState<Stage>('ready');
  const [problem, setProblem] = useState('');
  // The page can be read before it can be used. On a slow phone, a press in between would do nothing and say nothing.
  const awake = useSyncExternalStore(never, () => true, () => false);
  // A full load, so the page after this has the ordinary, stricter rules.
  const leave = () => window.location.assign(back);

  /** What the form says is not proof of anything. Our server asks Razorpay, and that is what counts. */
  const check = async () => {
    setStage('checking');
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const answer = await api.post<{ status: Checkout['status'] }>(`/api/payments/${checkout.id}`).catch(() => null);
      if (answer?.status === 'paid') return leave();
      await pause(1_000 + attempt * 300);
    }
    setStage('slow');
  };

  const pay = async () => {
    setProblem('');
    setStage('opening');
    try {
      await loadForm();
      const form = new window.Razorpay!({
        // A standing instruction brings its own amount with it.
        ...(checkout.mandate ? { subscription_id: checkout.mandate } : { order_id: checkout.orderId, amount: checkout.amount, currency: 'INR' }),
        key: checkout.keyId, name: to, description: checkout.description,
        prefill: { name: checkout.name, email: checkout.email }, theme: { color: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() },
        handler: () => void check(), modal: { ondismiss: () => setStage((now) => (now === 'opening' ? 'ready' : now)) },
      });
      form.on('payment.failed', ({ error }) => setProblem(error?.description ?? 'The bank did not accept that.'));
      form.open();
    } catch (caught) {
      setStage('ready');
      setProblem(errorMessage(caught));
    }
  };

  const waiting = checkout.status === 'waiting';
  return (
    <main className={styles.pay}>
      <section className={styles.card} aria-labelledby="pay">
        <div>
          <p className={styles.hint}>{to}</p>
          <h1 id="pay" className={styles.section}>{checkout.description}</h1>
        </div>
        {!checkout.live && <Banner variant="warning" title="Test payment">No real money moves. Use one of Razorpay’s test cards.</Banner>}
        <ul className={styles.lines}>
          {checkout.lines.map((line) => <li key={`${line.label}${line.price}`} className={styles.line}><span>{line.label}{line.quantity > 1 ? ` × ${line.quantity}` : ''}</span><span>{inRupees(line.price * line.quantity)}</span></li>)}
        </ul>
        <p className={`${styles.line} ${styles.total}`}><span>To pay</span><span>{inRupees(checkout.amount)}</span></p>
        {checkout.mandate && <Banner variant="info">Your bank will ask you to agree to the same amount again each time. You can stop it here whenever you like.</Banner>}
        {problem && <Banner variant="danger">{problem}</Banner>}
        <div role="status">
          {stage === 'checking' && <p className={styles.hint}>Checking with the bank. This can take a few seconds.</p>}
          {stage === 'slow' && <Banner variant="info" title="Still waiting to hear">Your bank has not confirmed it yet. You do not need to pay again. We will tell you as soon as it comes through, and if it does not, nothing is taken.</Banner>}
        </div>
        {waiting && stage !== 'slow' && <Button size="lg" disabled={!awake} loading={stage === 'opening' || stage === 'checking'} onClick={() => void pay()}>Pay {inRupees(checkout.amount)}</Button>}
        {!waiting && <Banner variant="warning">This was not paid in time, so it has been let go. Start again if you still want to.</Banner>}
        <Button variant="ghost" onClick={leave}>{stage === 'slow' ? 'Go back' : 'Not now'}</Button>
        <p className={`${styles.hint} row gap-2`}><ShieldCheck size={15} aria-hidden /> Taken by Razorpay, straight into the account of {to}. We never see your card.</p>
      </section>
    </main>
  );
}
