import type { Fund } from '../models/Payment';

/**
 * The tax and foreign-money rules a donation is reported under. The wording
 * and codes are the government's, as they stood in December 2026, and an
 * accountant should confirm them each April. When a rule changes, it changes
 * here. Pure, and used in the browser too.
 *
 * The Income-tax Act 2025 took over on 1 April 2026: section 133 for what was
 * section 80G, Form 113 for the yearly statement that was Form 10BD, and Form
 * 114 for the donor's certificate that was Form 10BE. Rule 190 has them due by
 * 31 May.
 */
export const LAW = { act: 'Income-tax Act, 2025', section: '133', was: 'section 80G until March 2026', statement: 'Form 113', certificate: 'Form 114' } as const;
/** Gifts before this day belong to the old Act and its forms. */
export const FIRST_DAY = new Date('2026-04-01T00:00:00+05:30');
/** The most someone can give in cash and still deduct. */
export const CASH_MOST = 200_000;

export const DONOR_IDS = ['pan', 'passport', 'voter', 'foreign_tax'] as const;
export type DonorIdType = (typeof DONOR_IDS)[number];
/** The four the statement accepts. Aadhaar is not one of them, so it is never asked for. */
export const DONOR_ID_META: Record<DonorIdType, { label: string; code: string; shape: RegExp; hint: string }> = {
  pan: { label: 'PAN', code: '1-Permanent Account Number', shape: /^[A-Z]{5}\d{4}[A-Z]$/, hint: 'Ten characters, such as ABCDE1234F.' },
  passport: { label: 'Passport number', code: '2-Passport number', shape: /^[A-Z0-9]{6,12}$/, hint: 'Letters and numbers, no spaces.' },
  voter: { label: 'Voter ID number', code: '3-Elector’s photo identity number', shape: /^[A-Z]{3}\d{7}$/, hint: 'Three letters and seven numbers.' },
  foreign_tax: { label: 'Tax number in your country', code: '4-Tax Identification Number of the country where the person resides', shape: /^[A-Z0-9/-]{5,30}$/, hint: 'Such as a US Social Security number or a UK UTR.' },
};
export const cleanId = (value: string): string => value.toUpperCase().replace(/\s/g, '');
/** Enough to recognise your own, and no more. */
export const maskId = (tail: string): string => (tail ? `••••••${tail}` : '');

export const GIFT_TYPES = ['general', 'corpus', 'specific', 'csr'] as const;
export type GiftType = (typeof GIFT_TYPES)[number];
export const GIFT_TYPE_META: Record<GiftType, { label: string; hint: string; form: string }> = {
  general: { label: 'General', hint: 'The college may spend it on whatever it does.', form: 'Voluntary contribution other than corpus donation' },
  corpus: { label: 'Endowment (corpus)', hint: 'Kept and invested. Only what it earns is spent.', form: 'Corpus donation' },
  specific: { label: 'For one purpose', hint: 'Can only be spent on what this appeal says.', form: 'Specific grant' },
  csr: { label: 'Company CSR money', hint: 'From a company’s social responsibility budget.', form: 'Donation from Corporate Social Responsibility funds' },
};

export const GIFT_MODES = ['electronic', 'cash', 'other'] as const;
export type GiftMode = (typeof GIFT_MODES)[number];
export const GIFT_MODE_FORM: Record<GiftMode, string> = { electronic: 'Electronic modes including account payee cheque/draft', cash: 'Cash', other: 'Others' };

/** The tax year a day falls in, named by the year it starts in. */
export function taxYearOf(date: Date): number {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(date).split('-').map(Number);
  return month >= 4 ? year : year - 1;
}
export const taxYearLabel = (year: number): string => `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
export const taxYearSpan = (year: number): { from: Date; to: Date } => ({ from: new Date(`${year}-04-01T00:00:00+05:30`), to: new Date(`${year + 1}-04-01T00:00:00+05:30`) });
/** The last day for the statement and the certificates. */
export const statementDue = (year: number): string => `31 May ${year + 1}`;

interface Case {
  fund: Fund;
  at: Date;
  amount: number;
  mode: GiftMode;
  hasId: boolean;
  approval: string;
  approvedUntil?: Date;
  fcra: string;
}
export const isApproved = (approval: string, until: Date | undefined, at: Date): boolean => Boolean(approval) && (!until || until >= at);

/** What the receipt says about tax. Promises nothing the college is not approved for. */
export function taxNote({ fund, at, amount, mode, hasId, approval, approvedUntil, fcra }: Case): string {
  const foreign = fund === 'foreign' ? `Received as a foreign contribution, under FCRA registration ${fcra}. ` : '';
  if (!isApproved(approval, approvedUntil, at)) return `${foreign}This receipt does not give you a tax deduction.`;
  if (mode === 'cash' && amount > CASH_MOST) return `${foreign}A gift of more than ₹2,000 in cash does not give you a tax deduction.`;
  const year = taxYearOf(at);
  return `${foreign}${hasId
    ? `You can claim a deduction under section ${LAW.section} of the ${LAW.act} (${LAW.was}). Use the certificate in ${LAW.certificate} for that, not this receipt. It follows the college’s yearly statement, due by ${statementDue(year)}.`
    : `To claim a tax deduction, add your PAN by 30 April ${year + 1}. Without it, the college cannot give you the certificate in ${LAW.certificate}.`}`;
}
