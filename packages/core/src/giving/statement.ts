import { z } from 'zod';
import type { Actor } from '../api/handler';
import { recordAudit } from '../audit';
import { Appeal, Gift, type IGift } from '../models/Giving';
import { Invoice, Payment, type IInvoice } from '../models/Payment';
import { formatDate } from '../utils';
import { openId } from './donor';
import { CASH_MOST, DONOR_ID_META, GIFT_MODE_FORM, GIFT_TYPE_META, LAW, statementDue, taxYearLabel, taxYearSpan } from './law';
import { oneLine } from './papers';

/**
 * What the college tells the tax department once a year, on Form 113, so that
 * its donors can have their certificates. The columns are those of Part B of
 * the form; the department's own template is what gets uploaded.
 */
export const yearQuery = z.object({ year: z.coerce.number().int().min(2026).max(2100) });
const rupees = (paise: number) => (paise / 100).toFixed(2);
/** Practice money is not money. */
const real = async (gifts: IGift[]) => {
  const live = new Set((await Payment.find({ _id: { $in: gifts.flatMap(({ payment }) => payment ?? []) }, live: true }).select('_id').lean()).map(({ _id }) => String(_id)));
  return gifts.filter(({ payment }) => live.has(String(payment)));
};
const inYear = (campus: string, year: number) => {
  const { from, to } = taxYearSpan(year);
  return Gift.find({ campus, status: 'given', givenAt: { $gte: from, $lt: to } }).select('+donor.idSealed').sort({ givenAt: 1 });
};
const isComplete = ({ donor }: IGift) => Boolean(donor.idType && donor.address && donor.city && donor.country);

export interface StatementRow {
  code: string;
  id: string;
  name: string;
  address: string;
  type: string;
  mode: string;
  note: string;
  amount: number;
}
/** One line for each donor, kind of gift and way it came, added up over the year. Pure. */
export function statementRows(gifts: ReadonlyArray<Pick<IGift, 'donor' | 'giftType' | 'mode' | 'amount'> & { id: string }>): StatementRow[] {
  const rows = new Map<string, StatementRow>();
  for (const { donor, giftType, mode, amount, id } of gifts) {
    const key = [donor.idType, id, giftType, mode].join('|');
    const row = rows.get(key);
    if (row) row.amount += amount;
    else rows.set(key, { code: DONOR_ID_META[donor.idType!].code, id, name: donor.name, address: oneLine(donor), type: GIFT_TYPE_META[giftType].form, mode: GIFT_MODE_FORM[mode], note: mode === 'other' ? 'Other than cash, kind or electronic' : '', amount });
  }
  return [...rows.values()];
}

/** What there is to report, and what is still missing, without anyone's number. */
export async function statementSummary(campus: string, year: number) {
  const all = await inYear(campus, year).lean<IGift[]>();
  const gifts = await real(all);
  const [ready, short] = [gifts.filter(isComplete), gifts.filter((gift) => !isComplete(gift))];
  const sum = (some: IGift[]) => some.reduce((total, gift) => total + gift.amount, 0);
  return {
    year, label: taxYearLabel(year), due: statementDue(year), form: LAW.statement, certificate: LAW.certificate,
    ready: { gifts: ready.length, lines: statementRows(ready.map((gift) => ({ ...gift, id: openId(gift.donor) }))).length, amount: sum(ready) },
    short: { gifts: short.length, amount: sum(short) },
    bigCash: gifts.filter((gift) => gift.mode === 'cash' && gift.amount > CASH_MOST).length, test: all.length - gifts.length,
  };
}
export type StatementSummary = Awaited<ReturnType<typeof statementSummary>>;

/** The rows for the department's template. Has people's tax numbers in full, so every download is written down. */
export async function statementFile(by: Actor, year: number): Promise<unknown[][]> {
  const gifts = (await real(await inYear(by.campus, year).lean<IGift[]>())).filter(isComplete);
  const rows = statementRows(gifts.map((gift) => ({ ...gift, id: openId(gift.donor) })));
  await recordAudit({ actor: by, action: 'giving.statement', target: { type: 'college', label: by.campusName }, detail: { year: taxYearLabel(year), lines: rows.length } });
  return [
    ['Sl. No.', 'Pre-Acknowledgement Number', 'ID Code', 'Unique Identification Number of the donor', 'Name of donor', 'Address of donor', 'Donation Type', 'Mode of receipt', 'Description (if others)', 'Amount of donation (Indian rupees)'],
    ...rows.map((row, index) => [index + 1, '', row.code, row.id, row.name, row.address, row.type, row.mode, row.note, rupees(row.amount)]),
  ];
}

/** Every gift by itself, with its receipt, for the accountant to check the statement against. Numbers are masked here: this one gets passed around. */
export async function giftRows(campus: string, year: number): Promise<unknown[][]> {
  const gifts = await inYear(campus, year).lean<IGift[]>();
  const payments = gifts.flatMap(({ payment }) => payment ?? []);
  const [appeals, receipts, paid] = await Promise.all([
    Appeal.find({ campus }).select('title').lean(), Invoice.find({ payment: { $in: payments }, kind: 'donation' }).select('payment number').lean<Pick<IInvoice, 'payment' | 'number'>[]>(), Payment.find({ _id: { $in: payments } }).select('live method offline providerPaymentId').lean(),
  ]);
  const title = new Map(appeals.map((appeal) => [String(appeal._id), appeal.title]));
  const number = new Map(receipts.map((receipt) => [String(receipt.payment), receipt.number]));
  const how = new Map(paid.map((payment) => [String(payment._id), payment]));
  return [
    ['Date', 'Receipt', 'Donor', 'Email', 'ID', 'On the statement', 'Appeal', 'Donation Type', 'Mode', 'Reference', 'Account', 'Amount (₹)', 'Test'],
    ...gifts.map((gift) => {
      const payment = how.get(String(gift.payment));
      return [
        formatDate(gift.givenAt!), number.get(String(gift.payment)) ?? '', gift.donor.name, gift.donor.email, gift.donor.idType ? `${DONOR_ID_META[gift.donor.idType].label} ending ${gift.donor.idTail}` : 'Missing', isComplete(gift) && payment?.live ? 'Yes' : 'No',
        title.get(String(gift.appeal)) ?? '', GIFT_TYPE_META[gift.giftType].form, GIFT_MODE_FORM[gift.mode], payment?.providerPaymentId ?? payment?.offline?.reference ?? '', gift.fund === 'foreign' ? 'FCRA' : 'Main', rupees(gift.amount), payment?.live ? '' : 'Yes',
      ];
    }),
  ];
}
