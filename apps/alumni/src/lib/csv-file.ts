import { toCsv } from '@campus/core/csv';

/** A spreadsheet to download. The mark at the front is what makes Excel read names and ₹ properly. */
export const csvFile = (name: string, rows: readonly (readonly unknown[])[]): Response =>
  new Response(`\uFEFF${toCsv(rows)}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } });
