'use client';

import { useState } from 'react';
import type { PaymentSetup } from '@campus/core/payments/account';
import { GST_STATES } from '@campus/core/payments/gst';
import { formatDate, formatDateTime } from '@campus/core/utils';
import Button from '../Button';
import { Banner, Chip } from '../Display';
import { Input, Select, Textarea } from '../Field';
import { useToast } from '../Toast';
import { api } from '../client/api';
import { useAction } from '../client/hooks';
import { useConfirm } from '../useConfirm';
import styles from './payments.module.css';

type Sac = keyof PaymentSetup['billing']['sac'];
interface SetupProps {
  path: string;
  setup: PaymentSetup;
  /** The service codes this account sells under. */
  sells: ReadonlyArray<[Sac, string]>;
  onChanged: () => Promise<void>;
}
export default function Setup({ path, setup, sells, onChanged }: SetupProps) {
  return <div className={styles.narrow}><Account path={path} account={setup.account} onChanged={onChanged} /><Billing path={path} billing={setup.billing} sells={sells} onChanged={onChanged} /></div>;
}

/** One Razorpay account: connecting it, changing its keys, and letting it go. */
export function Account({ path, account, title = 'Razorpay account', about, onChanged }: { path: string; account: PaymentSetup['account']; title?: string; about?: string; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [form, setForm] = useState({ keyId: '', keySecret: '' });
  const [changing, setChanging] = useState(false);
  // Shown once, and gone when they leave: only a sealed copy is kept.
  const [hook, setHook] = useState<{ url: string; secret: string } | null>(null);
  const connect = useAction(async () => {
    setHook(await api.post<{ url: string; secret: string }>(path, form));
    setForm({ keyId: '', keySecret: '' });
    setChanging(false);
    await onChanged();
  });
  const disconnect = useAction(async () => {
    if (!(await confirm({ title: 'Disconnect Razorpay?', body: 'Nobody can pay, and refunds cannot be sent from here, until you connect again. What has been paid stays on record.', confirmLabel: 'Disconnect', destructive: true }))) return;
    await api.delete(path);
    toast.success('Disconnected');
    await onChanged();
  });
  return (
    <section className={styles.card} aria-label={title}>
      <div className={styles.cardHead}>
        <h2 className={styles.section}>{title}</h2>
        {account && <Chip tone={account.live ? 'teal' : 'amber'}>{account.live ? 'Live' : 'Test'}</Chip>}
      </div>
      {about && <p className={styles.hint}>{about}</p>}
      {account && !changing && (
        <>
          <dl className={styles.facts}>
            <dt>Key</dt><dd>{account.keyId}</dd>
            <dt>Connected</dt><dd>{formatDate(account.connectedAt)}</dd>
            <dt>Last heard from Razorpay</dt><dd>{account.heardAt ? formatDateTime(account.heardAt) : 'Not yet'}</dd>
          </dl>
          {!account.heardAt && !hook && <Banner variant="warning">Razorpay has not reported anything yet. Payments still go through, but slower to show. Check that you added the webhook; if you did not keep its secret, put your keys in again to get a new one.</Banner>}
        </>
      )}
      {hook && <Hook hook={hook} events={account?.events ?? []} />}
      {disconnect.error && <Banner variant="danger">{disconnect.error}</Banner>}
      {(!account || changing) && (
        <form className={styles.stack} onSubmit={(event) => { event.preventDefault(); void connect.run(); }}>
          <p className={styles.hint}>In your Razorpay dashboard, open Account and Settings, then API Keys, and generate a key. Money goes straight into that account. We keep the secret sealed, and nobody can read it back, you included.</p>
          {connect.error && !Object.keys(connect.fieldErrors).length && <Banner variant="danger">{connect.error}</Banner>}
          <Input label="Key ID" autoComplete="off" spellCheck={false} placeholder="rzp_live_…" value={form.keyId} onChange={(event) => setForm({ ...form, keyId: event.target.value })} error={connect.fieldErrors.keyId} />
          <Input label="Key secret" type="password" autoComplete="new-password" value={form.keySecret} onChange={(event) => setForm({ ...form, keySecret: event.target.value })} error={connect.fieldErrors.keySecret} />
          <div className="row gap-2 wrap"><Button type="submit" loading={connect.pending}>Connect</Button>{changing && <Button variant="ghost" onClick={() => setChanging(false)}>Never mind</Button>}</div>
        </form>
      )}
      {account && !changing && <div className="row gap-2 wrap"><Button variant="secondary" onClick={() => setChanging(true)}>Change keys</Button><Button variant="ghost" loading={disconnect.pending} onClick={() => disconnect.run()}>Disconnect</Button></div>}
      {dialog}
    </section>
  );
}

function Hook({ hook, events }: { hook: { url: string; secret: string }; events: readonly string[] }) {
  return (
    <Banner variant="info" title="One more step, in Razorpay">
      <p>Under Webhooks, add a new one with this address and secret, and tick {events.join(', ')}. The secret is shown only now.</p>
      <dl className={styles.facts} style={{ marginTop: 'var(--s-3)' }}>
        <dt>Address</dt><dd><Copyable text={hook.url} what="address" /></dd>
        <dt>Secret</dt><dd><Copyable text={hook.secret} what="secret" /></dd>
      </dl>
    </Banner>
  );
}

function Copyable({ text, what }: { text: string; what: string }) {
  const toast = useToast();
  const copy = () => navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Could not copy', 'Select it and copy it by hand.'));
  return <span className="row gap-2 wrap"><code style={{ overflowWrap: 'anywhere' }}>{text}</code><Button size="sm" variant="ghost" aria-label={`Copy the ${what}`} onClick={copy}>Copy</Button></span>;
}

function Billing({ path, billing, sells, onChanged }: Pick<SetupProps, 'path' | 'sells' | 'onChanged'> & { billing: PaymentSetup['billing'] }) {
  const toast = useToast();
  const [form, setForm] = useState(billing);
  const save = useAction(async () => {
    await api.patch(path, form);
    toast.success('Saved', 'New receipts use this. Ones already issued stay as they are.');
    await onChanged();
  });
  const bind = (field: 'legalName' | 'address' | 'gstin' | 'state' | 'prefix') => ({ value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: save.fieldErrors[field] });
  const bindCode = (field: Sac) => ({ value: form.sac[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, sac: { ...form.sac, [field]: event.target.value } }), error: save.fieldErrors[`sac.${field}`] });
  return (
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      <div>
        <h2 className={styles.section}>What receipts say</h2>
        <p className={styles.hint}>With a GSTIN, people get tax invoices. Without one, plain receipts with no GST.</p>
      </div>
      {save.error && !Object.keys(save.fieldErrors).length && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Registered name" maxLength={160} {...bind('legalName')} />
      <Textarea label="Address" rows={3} maxLength={400} {...bind('address')} />
      <div className={styles.two}>
        <Select label="State" options={[{ value: '', label: 'Choose' }, ...Object.entries(GST_STATES).map(([value, label]) => ({ value, label }))]} {...bind('state')} />
        <Input label="Invoice numbers start with" maxLength={3} hint="Up to three letters, such as ALM." {...bind('prefix')} />
      </div>
      <Input label="GSTIN" optional maxLength={15} spellCheck={false} {...bind('gstin')} />
      {form.gstin.trim() && (
        <div className={styles.two}>
          {sells.map(([code, what], index) => <Input key={code} label={`SAC code for ${what}`} inputMode="numeric" maxLength={8} hint={index === 0 ? 'Ask your accountant.' : undefined} {...bindCode(code)} />)}
        </div>
      )}
      <div><Button type="submit" loading={save.pending}>Save</Button></div>
    </form>
  );
}
