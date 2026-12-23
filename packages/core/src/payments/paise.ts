/** Showing and reading amounts kept in paise. For the browser too. */
export const inRupees = (paise: number): string =>
  `₹${(paise / 100).toLocaleString('en-IN', paise % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;

/** As a price: nothing to pay is "Free". */
export const rupees = (paise: number): string => (paise === 0 ? 'Free' : inRupees(paise));

/** What someone typed, as paise. Null when it is not an amount. */
export function toPaise(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, '');
  return /^\d{1,7}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}
