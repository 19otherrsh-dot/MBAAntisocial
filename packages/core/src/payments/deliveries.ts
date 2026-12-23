import type { IPayment, PaymentPurpose } from '../models/Payment';
import { deliverDues, takeBackDues } from '../dues/deliver';
import { deliverTickets, takeBackTickets } from '../events/deliver';

/** What a payment is for, and what happens once it has arrived. Something else to sell is a new entry. */
export interface Delivery {
  /** Hands over what was paid for. Called again whenever there is doubt, so it must be safe to repeat. False when it can no longer be had: the money then goes straight back. */
  deliver(payment: IPayment): Promise<boolean>;
  /** Takes it back, when the office refunds it. */
  takeBack(payment: IPayment): Promise<void>;
}

export const DELIVERIES: Record<PaymentPurpose, Delivery> = {
  event: { deliver: deliverTickets, takeBack: takeBackTickets },
  dues: { deliver: deliverDues, takeBack: takeBackDues },
};
