import type { Actor } from '../api/handler';
import { PlatformBilling, type IPlatformBilling } from '../models/Billing';

/**
 * The platform is paid through the same machinery as a college, under a name
 * no college can have: college names may not contain an @.
 */
export const PLATFORM = '@platform';

/** Someone who runs the platform, dealing with its own money. */
export const asPlatform = (by: Actor): Actor => ({ ...by, campus: PLATFORM, campusName: 'The platform', role: 'operator' as Actor['role'] });

export type BillingRules = Omit<IPlatformBilling, 'key'>;
export async function billingRules(): Promise<BillingRules> {
  const saved = await PlatformBilling.findOne({ key: 'platform' }).select('-_id -__v -key').lean<BillingRules>();
  return { gstRate: 18, graceDays: 15, payWithinDays: 30, contact: '', ...saved, bank: { name: '', account: '', ifsc: '', bank: '', ...saved?.bank } };
}
