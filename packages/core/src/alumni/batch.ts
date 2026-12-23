/** A graduating year as the batch label used across the platform: 2021, two years long, is `2019-21`. Pure. */
export function batchOf(gradYear: number, durationYears = 2): string {
  return `${gradYear - durationYears}-${String(gradYear % 100).padStart(2, '0')}`;
}

const LONGEST_COURSE = 6;

/** The year someone graduated, from `2021`, `2019-21`, `2019-2021`, `Batch of 2021`, or an Excel date. Null when unclear. */
export function gradYearOf(text: string): number | null {
  const value = text.trim();
  // Excel stores a date as days since 1900.
  if (/^\d{5}(\.\d+)?$/.test(value)) return new Date(Date.UTC(1899, 11, 30) + Number(value) * 86_400_000).getUTCFullYear();
  // A whole date, e.g. 2009-12-31. Read as a batch it would come out as 2012.
  const date = value.match(/^((?:19|20)\d{2})-\d{2}-\d{2}/);
  if (date) return Number(date[1]);
  const range = value.match(/((?:19|20)\d{2})\s*(?:[-–—/]|to)\s*((?:19|20)?\d{2})(?!\d)/);
  if (range) {
    const from = Number(range[1]);
    const end = range[2].length === 4 ? Number(range[2]) : from - (from % 100) + Number(range[2]);
    if (end >= from) return end;
    // 1999-01 is a batch that crossed the century. 2021-04 is a month.
    if (end + 100 - from <= LONGEST_COURSE) return end + 100;
    return Number(range[2]) <= 12 ? from : null;
  }
  const years = value.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/g);
  return years?.length === 1 ? Number(years[0]) : null;
}
