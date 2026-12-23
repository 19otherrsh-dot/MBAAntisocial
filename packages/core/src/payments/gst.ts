import type { InvoiceLine, PaymentLine } from '../models/Payment';

/** GST arithmetic and identifiers. Pure. An accountant decides the rates; this only applies them. */
export const GST_STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};
export const GST_RATES = [0, 5, 18, 40] as const;

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Checks the shape, the state, and the last character, which is worked out from the rest and so catches most typing mistakes. */
export function isGstin(value: string): boolean {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value) || !(value.slice(0, 2) in GST_STATES)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const product = DIGITS.indexOf(value[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return DIGITS[(36 - (sum % 36)) % 36] === value[14];
}

/**
 * Splits a price that already includes tax. Within the college's own state the
 * tax is half central and half state, in equal amounts, so an odd paisa goes to
 * the price rather than to one of the halves.
 */
export function taxLine(line: PaymentLine, { registered, sameState, sac = '' }: { registered: boolean; sameState: boolean; sac?: string }): InvoiceLine {
  const total = line.price * line.quantity;
  const rate = registered ? line.gstRate : 0;
  let tax = total - Math.round((total * 100) / (100 + rate));
  if (sameState && tax % 2) tax -= 1;
  const half = sameState ? tax / 2 : 0;
  return { ...line, gstRate: rate, sac: registered ? sac : '', taxable: total - tax, cgst: half, sgst: half, igst: sameState ? 0 : tax, total };
}

/** Shares a refund across the lines it was for, to the paisa. */
export function shareOut(lines: readonly PaymentLine[], amount: number): PaymentLine[] {
  const whole = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  let left = amount;
  return lines
    .filter((line) => line.price > 0)
    .map((line, index, paid) => {
      const total = line.price * line.quantity;
      const share = index === paid.length - 1 ? left : Math.round((amount * total) / whole);
      left -= share;
      return share === total ? line : { ...line, quantity: 1, price: share };
    })
    .filter((line) => line.price > 0);
}

/** The Indian financial year a moment falls in, April to March: `2627` for one starting April 2026. */
export function financialYear(date: Date, timeZone = 'Asia/Kolkata'): string {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).format(date).split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  return `${String(start % 100).padStart(2, '0')}${String((start + 1) % 100).padStart(2, '0')}`;
}
