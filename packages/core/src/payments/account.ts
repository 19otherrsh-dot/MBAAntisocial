import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { ApiError } from '../api/errors';
import type { Actor } from '../api/handler';
import { appUrl } from '../app-url';
import { recordAudit } from '../audit';
import { env } from '../env';
import { BillingProfile, Payment, PaymentAccount, type BillingDetails, type Fund, type IPaymentAccount } from '../models/Payment';
import { open, seal } from '../security/secret-box';
import { GST_STATES, isGstin } from './gst';
import { ProviderError, type PaymentProvider, type RecurringProvider } from './provider';
import { Razorpay } from './razorpay';

/** A college's own payment account: connecting it, and the only place its keys are opened. */
export const keysSchema = z.object({
  keyId: z.string().trim().regex(/^rzp_(test|live)_[A-Za-z0-9]{6,40}$/, 'It starts with rzp_test_ or rzp_live_.'),
  keySecret: z.string().trim().min(10, 'That looks too short.').max(100),
});

type Provider = PaymentProvider & RecurringProvider;
type Build = (account: Pick<IPaymentAccount, 'campus' | 'keyId'>, secret: string) => Provider;
const razorpay: Build = ({ keyId }, secret) => new Razorpay({ id: keyId, secret }, env.PAYMENTS_STAND_IN);
let build: Build = razorpay;
/** For tests. */
export function usePaymentProvider(next: Build | null): void {
  build = next ?? razorpay;
}

export const accountOf = (campus: string, fund: Fund = 'main') => PaymentAccount.findOne({ campus, fund }).lean<Omit<IPaymentAccount, 'keySecret' | 'webhookSecret'>>();

export async function providerFor(campus: string, fund: Fund = 'main'): Promise<{ provider: Provider; keyId: string; live: boolean }> {
  const account = await PaymentAccount.findOne({ campus, fund }).select('+keySecret').lean<IPaymentAccount>();
  if (!account) throw new ApiError(409, 'payments_off', 'Your college has not set up payments yet.');
  const secret = open(account.keySecret);
  if (secret === null) throw new ApiError(503, 'payments_locked', 'The payment keys cannot be read. The alumni office needs to connect the account again.');
  return { provider: build(account, secret), keyId: account.keyId, live: account.live };
}

export const hookUrl = (hook: string) => appUrl('alumni', `/api/webhooks/payments/${hook}`);
/** What to tick when adding the address at the provider. */
export const REPORTED = ['payment.captured', 'order.paid', 'refund.processed', 'refund.failed'] as const;

/** Connects an account, or changes its keys. The webhook secret is ours to make, and is shown this once. */
export async function connectAccount(by: Actor, { keyId, keySecret }: z.infer<typeof keysSchema>, fund: Fund = 'main') {
  const live = keyId.startsWith('rzp_live_');
  if (live && env.isStaging) throw ApiError.unprocessable('Some fields need fixing.', { keyId: 'This is a rehearsal copy. Use test keys here.' });
  try {
    await build({ campus: by.campus, keyId }, keySecret).check();
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    if (error.temporary) throw new ApiError(503, 'provider_away', 'Razorpay is not answering. Try again in a minute.');
    throw ApiError.unprocessable('Some fields need fixing.', { keySecret: 'Razorpay does not accept this key and secret together.' });
  }
  // One Razorpay account for both would mix what the law says to keep apart.
  if (await PaymentAccount.exists({ campus: by.campus, fund: { $ne: fund }, keyId })) throw ApiError.unprocessable('Some fields need fixing.', { keyId: 'Those keys are already used for your other account.' });
  const held = await accountOf(by.campus, fund);
  const webhookSecret = randomBytes(24).toString('base64url');
  const hook = held?.hook ?? randomBytes(18).toString('base64url');
  await PaymentAccount.updateOne(
    { campus: by.campus, fund },
    { $set: { keyId, keySecret: seal(keySecret), webhookSecret: seal(webhookSecret), live, hook, connectedBy: by.id, connectedAt: new Date() }, $unset: { heardAt: 1 } },
    { upsert: true, runValidators: true }
  );
  await recordAudit({ actor: by, action: 'payments.connected', target: { type: 'college', label: by.campusName }, detail: { keyId, live, fund } });
  return { url: hookUrl(hook), secret: webhookSecret, events: REPORTED };
}

export async function disconnectAccount(by: Actor, fund: Fund = 'main'): Promise<void> {
  const gone = await PaymentAccount.findOneAndDelete({ campus: by.campus, fund }).lean();
  if (!gone) throw ApiError.notFound('There is no account to disconnect.');
  await recordAudit({ actor: by, action: 'payments.disconnected', target: { type: 'college', label: by.campusName }, detail: { keyId: gone.keyId, fund } });
}

/** For a report that has just arrived. Null for an address we never gave out. */
export async function accountForHook(hook: string): Promise<{ hook: string; campus: string; secret: string } | null> {
  const account = await PaymentAccount.findOne({ hook }).select('+webhookSecret').lean<IPaymentAccount>();
  return account && { hook, campus: account.campus, secret: open(account.webhookSecret) ?? '' };
}
export const heardFrom = (hook: string) => PaymentAccount.updateOne({ hook }, { $set: { heardAt: new Date() } });

/* ───────────────── What goes on invoices ───────────────── */

const code = z.string().trim().regex(/^(\d{4,8})?$/, 'Four to eight digits.').default('');
export const billingSchema = z
  .object({
    legalName: z.string().trim().min(2, 'Enter the name on your registration.').max(160),
    address: z.string().trim().min(5, 'Enter an address.').max(400),
    gstin: z.string().trim().toUpperCase().refine((value) => value === '' || isGstin(value), 'That is not a valid GSTIN. Check it for a typing mistake.').default(''),
    state: z.string().refine((value) => value in GST_STATES, 'Choose a state.'),
    prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,3}$/, 'One to three letters or numbers.'),
    sac: z.object({ event: code, dues: code, plan: code }).default({ event: '', dues: '', plan: '' }),
  })
  .refine(({ gstin, state }) => !gstin || gstin.startsWith(state), { path: ['state'], message: 'Your GSTIN is for a different state.' });

export async function billingOf(campus: string): Promise<BillingDetails> {
  const saved = await BillingProfile.findOne({ campus }).select('-_id -__v -campus').lean<BillingDetails>();
  const { event = '', dues = '', plan = '' } = saved?.sac ?? {};
  return { legalName: '', address: '', gstin: '', state: '', prefix: '', ...saved, sac: { event, dues, plan } };
}

export async function saveBilling(by: Actor, billing: BillingDetails): Promise<void> {
  await BillingProfile.updateOne({ campus: by.campus }, { $set: billing }, { upsert: true, runValidators: true });
  await recordAudit({ actor: by, action: 'payments.billing', target: { type: 'college', label: by.campusName }, detail: { gstin: billing.gstin, state: billing.state } });
}

/** Whether something with a price can go on sale: somewhere for the money to go, and a name for the receipt. */
export async function assertCanSell(campus: string): Promise<void> {
  const [account, billing] = await Promise.all([accountOf(campus), billingOf(campus)]);
  if (!account) throw new ApiError(409, 'payments_off', 'Connect your college’s Razorpay account first, under Office, Payments.');
  if (!billing.legalName) throw new ApiError(409, 'billing_missing', 'Add the name and address for receipts first, under Office, Payments.');
}

const shown = (account: Awaited<ReturnType<typeof accountOf>>) => account && { keyId: account.keyId, live: account.live, connectedAt: account.connectedAt, heardAt: account.heardAt ?? null, url: hookUrl(account.hook), events: REPORTED };
export type ConnectedAccount = ReturnType<typeof shown>;

export async function paymentSetup(campus: string) {
  const [account, foreign, billing, unfinished] = await Promise.all([accountOf(campus), accountOf(campus, 'foreign'), billingOf(campus), Payment.countDocuments({ campus, status: 'paid', settledAt: { $exists: false } })]);
  return { account: shown(account), foreign: shown(foreign), billing, unfinished };
}
export type PaymentSetup = Awaited<ReturnType<typeof paymentSetup>>;
