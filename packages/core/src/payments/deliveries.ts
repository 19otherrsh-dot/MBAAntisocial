import type { IPayment, PaymentPurpose } from '../models/Payment';
import { deliverPlan, takeBackPlan } from '../billing/deliver';
import { deliverDues, takeBackDues } from '../dues/deliver';
import { deliverTickets, takeBackTickets } from '../events/deliver';
import { deliverGift, giftStanding, takeBackGift } from '../giving/deliver';
import type { Mandate } from './provider';

/** What a payment is for, and what happens once it has arrived. Something else to sell is a new entry. */
export interface Delivery {
  /** Hands over what was paid for. Called again whenever there is doubt, so it must be safe to repeat. False when it can no longer be had: the money then goes straight back. */
  deliver(payment: IPayment): Promise<boolean>;
  /** Takes it back, when the office refunds it. */
  takeBack(payment: IPayment): Promise<void>;
  /** Can only be refunded whole, and goes back with its money. */
  wholeOnly?: boolean;
  /** Told how a standing instruction to the bank is doing. */
  standing?(mandate: string, status: Mandate['status']): Promise<void>;
}

export const DELIVERIES: Record<PaymentPurpose, Delivery> = {
  event: { deliver: deliverTickets, takeBack: takeBackTickets },
  dues: { deliver: deliverDues, takeBack: takeBackDues },
  gift: { deliver: deliverGift, takeBack: takeBackGift, standing: giftStanding, wholeOnly: true },
  plan: { deliver: deliverPlan, takeBack: takeBackPlan },
};
