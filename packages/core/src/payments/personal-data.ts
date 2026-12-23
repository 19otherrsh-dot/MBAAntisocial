import type { PersonalData } from '../account/personal-data';
import { Invoice, Payment } from '../models/Payment';

/** Payments and invoices are the college's accounts, which the law has it keep. They stay as they were issued, and stop leading to an account. */
export const PAYMENT_DATA: PersonalData = {
  async collect({ id }) {
    const payments = await Payment.find({ payer: id }).select('-orderId -fee').lean();
    return { payments, invoices: await Invoice.find({ payment: { $in: payments.map((payment) => payment._id) } }).lean() };
  },
  async erase({ id }) {
    await Payment.updateMany({ payer: id }, { $unset: { payer: 1 } });
  },
};
