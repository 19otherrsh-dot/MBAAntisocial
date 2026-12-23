import { parseCsv } from '@campus/core/csv';
import { MAX_CELL, MAX_COLUMNS, MAX_ROWS } from './limits';

/**
 * Turns a chosen file into rows of text, in the browser, so a large
 * spreadsheet never has to fit through one request. A new kind of file is a
 * new reader.
 */
interface SheetReader {
  extensions: readonly string[];
  read(file: File): Promise<string[][]>;
}

const csv: SheetReader = {
  extensions: ['csv', 'tsv', 'txt'],
  async read(file) {
    const bytes = await file.arrayBuffer();
    try {
      return parseCsv(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      // Excel on Windows saves plain CSV in its own alphabet.
      return parseCsv(new TextDecoder('windows-1252').decode(bytes));
    }
  },
};

const excel: SheetReader = {
  extensions: ['xlsx'],
  async read(file) {
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    // Numbers stay as written, so roll numbers and phones keep every digit.
    const rows = await readSheet(file, { parseNumber: (text: string) => text } as Parameters<typeof readSheet>[1]);
    return rows.map((row) => row.map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : cell === null || cell === undefined ? '' : String(cell))));
  },
};

const READERS: readonly SheetReader[] = [csv, excel];
export const ACCEPTED = READERS.flatMap((reader) => reader.extensions.map((extension) => `.${extension}`)).join(',');

export interface Sheet {
  headers: string[];
  rows: string[][];
}

export async function readFile(file: File): Promise<Sheet> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const reader = READERS.find((entry) => entry.extensions.includes(extension));
  if (!reader) throw new Error(extension === 'xls' ? 'That is the old Excel format. In Excel, save it as .xlsx and try again.' : 'Choose an Excel (.xlsx) or CSV file.');
  const all = await reader.read(file).catch(() => {
    throw new Error('That file could not be read. Open it, save it again as .xlsx or CSV, and try once more.');
  });
  const filled = all.map((row) => row.slice(0, MAX_COLUMNS).map((cell) => cell.trim().slice(0, MAX_CELL)));
  // Some lists have a title above the headings. The first row with two or more cells is taken as the headings.
  const top = filled.findIndex((row) => row.filter(Boolean).length >= 2);
  if (top < 0) throw new Error('There are no columns in that file.');
  const rows = filled.slice(top + 1).filter((row) => row.some(Boolean));
  if (rows.length === 0) throw new Error('There is nobody in that file, only headings.');
  if (rows.length > MAX_ROWS) throw new Error(`That file has ${rows.length.toLocaleString('en-IN')} rows. Split it into files of up to ${MAX_ROWS.toLocaleString('en-IN')}.`);
  return { headers: filled[top].map((heading) => heading.slice(0, 200)), rows };
}
