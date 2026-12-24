import { donationPapers } from '../giving/papers';
import type { IInvoice, IPayment, PaymentPurpose } from '../models/Payment';

/** Purposes whose receipt says more than an ordinary one. Whatever is given here goes over what the receipt would have said. */
export const PAPERS: Partial<Record<PaymentPurpose, (payment: IPayment) => Promise<Partial<IInvoice>>>> = {
  gift: donationPapers,
};
