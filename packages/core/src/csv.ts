/** Reading and writing CSV. Pure, and used in the browser too. */

function cell(value: unknown): string {
  const text = value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  // Quote everything, and defuse anything a spreadsheet would run as a formula. A phone number is not one.
  const safe = /^[=+\-@\t\r]/.test(text) && !/^\+?[\d\s()-]+$/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const toCsv = (rows: readonly (readonly unknown[])[]): string => rows.map((row) => row.map(cell).join(',')).join('\n');

/** Whichever separator the first line uses most, outside quotes. Excel writes `;` in some countries. */
function separatorOf(text: string): string {
  const firstLine = text.slice(0, 5_000).replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n/)[0];
  const count = (mark: string) => firstLine.split(mark).length;
  return [',', ';', '\t'].reduce((best, mark) => (count(mark) > count(best) ? mark : best));
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const separator = separatorOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  const endCell = () => { row.push(value); value = ''; };
  const endRow = () => { endCell(); rows.push(row); row = []; };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') { value += '"'; i += 1; }
      else quoted = false;
    } else if (char === '"' && value === '') quoted = true;
    else if (char === separator) endCell();
    else if (char === '\n') endRow();
    else if (char === '\r') { if (text[i + 1] !== '\n') endRow(); }
    else value += char;
  }
  if (value !== '' || row.length > 0) endRow();
  return rows;
}
