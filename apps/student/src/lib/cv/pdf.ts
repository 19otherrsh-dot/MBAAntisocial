import { readFile } from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import * as fontkit from 'fontkit';
import { SECTION_META, type CvContent, type CvEntry, type SectionMeta } from '@campus/core/cv/content';
import { labelOf, type CvFormat } from '@campus/core/cv/format';
import { shadesOf, HEX_COLOUR } from '@campus/core/branding/palette';
import { isOwnCloudinaryUrl } from '@campus/core/cloudinary';

/**
 * Prints a CV in the college's format: A4, one column, real text that both a
 * person and screening software can read. If it does not fit the pages the
 * college allows, the type gets a little smaller, and never too small to read.
 */
interface Fonts {
  regular: Buffer;
  bold: Buffer;
}
const DIR = path.join(process.cwd(), 'src/lib/cv/fonts');
let fonts: Promise<Fonts> | null = null;
const loadFonts = () => (fonts ??= Promise.all([readFile(path.join(DIR, 'SourceSans3-Regular.ttf')), readFile(path.join(DIR, 'SourceSans3-SemiBold.ttf'))]).then(([regular, bold]) => ({ regular, bold })));

const INK = '#1c1b22';
const MUTED = '#55535f';
const MARGIN = 38;
const SIZES = [10, 9.5, 9, 8.5] as const;
const DEFAULT_COLOUR = '#26326b';

export interface PrintJob {
  content: CvContent;
  headline: string;
  format: CvFormat;
  college: { name: string; colour: string; logoUrl: string };
}
export interface PrintedCv {
  data: Buffer;
  pages: number;
  unprintable: string[];
}

const logos = new Map<string, Promise<Buffer | null>>();
/** The college's logo, if it is one uploaded here: this server fetches no other address. A missing logo never stops a CV. */
function logoOf(url: string): Promise<Buffer | null> {
  if (!url || !isOwnCloudinaryUrl(url)) return Promise.resolve(null);
  let logo = logos.get(url);
  if (!logo) {
    // The file store turns whatever was uploaded into a picture a PDF can hold.
    logo = fetch(url.replace('/upload/', '/upload/f_png,h_160,c_limit/'), { signal: AbortSignal.timeout(3000), redirect: 'error' })
      .then(async (response) => (response.ok ? Buffer.from(await response.arrayBuffer()) : null))
      .then((data) => (data && data.length < 1_000_000 && data.subarray(1, 4).toString('latin1') === 'PNG' ? data : null))
      .catch(() => null);
    logos.set(url, logo);
    void logo.then((data) => { if (!data) logos.delete(url); });
  }
  return logo;
}

class Page {
  readonly width: number;
  constructor(readonly doc: PDFKit.PDFDocument, readonly size: number, readonly colour: string) {
    this.width = doc.page.width - MARGIN * 2;
  }
  text(value: string, x: number, y: number, options: PDFKit.Mixins.TextOptions & { bold?: boolean; colour?: string; size?: number } = {}) {
    const { bold, colour = INK, size = this.size, ...rest } = options;
    this.doc.font(bold ? 'bold' : 'regular').fontSize(size).fillColor(colour).text(value, x, y, { lineGap: size * 0.12, ...rest });
  }
  heightOf(value: string, width: number, bold = false) {
    return this.doc.font(bold ? 'bold' : 'regular').fontSize(this.size).heightOfString(value || ' ', { width, lineGap: this.size * 0.12 });
  }
  /** Starts a new page when there is not room for this much more. */
  room(height: number) {
    if (this.doc.y + height > this.doc.page.height - MARGIN) this.doc.addPage();
  }
}

function header(page: Page, { content: { contact }, headline, college }: PrintJob, logo: Buffer | null) {
  const { doc, size } = page;
  const side = logo ? 120 : 0;
  if (logo) doc.image(logo, MARGIN + page.width - side, MARGIN, { fit: [side, 40], align: 'right' });
  const width = page.width - side - (side ? 12 : 0);
  page.text(contact.name, MARGIN, MARGIN, { bold: true, size: size * 2, width, lineGap: 0 });
  const under = [contact.programme, college.name].filter(Boolean).join(', ');
  if (under) page.text(under, MARGIN, doc.y + 1, { size: size * 1.1, colour: MUTED, width });
  if (headline) page.text(headline, MARGIN, doc.y + 2, { width });
  const reach = [contact.phone, contact.email, contact.place].filter(Boolean).join('  |  ');
  if (reach) page.text(reach, MARGIN, doc.y + 2, { colour: MUTED, width });
  if (contact.link) page.text(contact.link.replace(/^https:\/\//, ''), MARGIN, doc.y + 1, { colour: page.colour, width, link: contact.link });
  doc.y = Math.max(doc.y, logo ? MARGIN + 42 : 0) + 4;
}

function heading(page: Page, label: string) {
  const { doc, size } = page;
  page.room(size * 5);
  const y = doc.y + size * 0.55;
  page.text(label, MARGIN, y, { bold: true, colour: page.colour, size: size * 1.12, width: page.width, lineGap: 0 });
  doc.moveTo(MARGIN, doc.y + 1.5).lineTo(MARGIN + page.width, doc.y + 1.5).lineWidth(0.8).strokeColor(page.colour).stroke();
  doc.y += size * 0.5;
}

const LAYOUTS: Record<SectionMeta['layout'], (page: Page, entries: CvEntry[]) => void> = {
  table(page, entries) {
    const { doc, width } = page;
    const columns = [0.36, 0.36, 0.14, 0.14].map((share) => width * share);
    for (const entry of entries) {
      const cells = [entry.title, entry.org, entry.result, entry.when];
      const height = Math.max(...cells.map((cell, i) => page.heightOf(cell, columns[i] - 8, i === 0)));
      page.room(height + 2);
      const y = doc.y;
      let x = MARGIN;
      cells.forEach((cell, i) => {
        if (cell) page.text(cell, x, y, { bold: i === 0, width: columns[i] - (i === 3 ? 0 : 8), align: i === 3 ? 'right' : 'left' });
        x += columns[i];
      });
      doc.y = y + height + 2;
    }
  },
  entries(page, entries) {
    const { doc, size, width } = page;
    for (const entry of entries) {
      const dates = entry.when ? doc.font('regular').fontSize(size).widthOfString(entry.when) + 10 : 0;
      page.room(size * (entry.bullets.length ? 3.2 : 1.6));
      const y = doc.y;
      if (entry.when) page.text(entry.when, MARGIN + width - dates, y, { width: dates, align: 'right', colour: MUTED });
      page.text(entry.title, MARGIN, y, { bold: true, width: width - dates, continued: Boolean(entry.org) });
      if (entry.org) page.text(`, ${entry.org}`, MARGIN, y, { width: width - dates });
      doc.y = Math.max(doc.y, y + size * 1.3) + 0.5;
      for (const { text } of entry.bullets) {
        page.room(page.heightOf(text, width - 12));
        const top = doc.y;
        page.text('•', MARGIN + 2, top, { width: 8, lineBreak: false });
        page.text(text, MARGIN + 12, top, { width: width - 12 });
        doc.y += 0.6;
      }
      doc.y += size * 0.3;
    }
  },
  lines(page, entries) {
    const { doc, size, width } = page;
    for (const entry of entries) {
      const dates = entry.when ? doc.font('regular').fontSize(size).widthOfString(entry.when) + 10 : 0;
      page.room(page.heightOf([entry.title, entry.org].join(': '), width - dates - 12));
      const y = doc.y;
      page.text('•', MARGIN + 2, y, { width: 8, lineBreak: false });
      if (entry.when) page.text(entry.when, MARGIN + width - dates, y, { width: dates, align: 'right', colour: MUTED });
      const separator = entry.section === 'skills' ? ': ' : ', ';
      page.text(entry.title, MARGIN + 12, y, { bold: Boolean(entry.org), width: width - dates - 12, continued: Boolean(entry.org) });
      if (entry.org) page.text(`${separator}${entry.org}`, MARGIN + 12, y, { width: width - dates - 12 });
      doc.y += 0.6;
    }
  },
};

async function draw(job: PrintJob, size: number, { regular, bold }: Fonts, logo: Buffer | null): Promise<{ data: Buffer; pages: number }> {
  const { contact, entries } = job.content;
  // `font` keeps pdfkit from reaching for its own, which this app does not ship.
  const doc = new PDFDocument({ size: 'A4', margin: MARGIN, bufferPages: true, font: regular as unknown as string, lang: 'en-IN', displayTitle: true, info: { Title: `${contact.name}, CV`, Author: contact.name } });
  doc.registerFont('regular', regular);
  doc.registerFont('bold', bold);
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const colour = shadesOf(HEX_COLOUR.test(job.college.colour) ? job.college.colour : DEFAULT_COLOUR).light.accent;
  const page = new Page(doc, size, colour);
  header(page, job, logo);
  for (const section of job.format.sections) {
    const own = entries.filter((entry) => entry.section === section.id);
    if (own.length === 0) continue;
    heading(page, labelOf(section));
    LAYOUTS[SECTION_META[section.id].layout](page, own);
  }
  const pages = doc.bufferedPageRange().count;
  doc.end();
  return { data: await done, pages };
}

function lettersMissing(job: PrintJob, regular: Buffer): string[] {
  const font = fontkit.create(regular) as fontkit.Font;
  const { contact, entries } = job.content;
  const all = [job.headline, ...Object.values(contact), ...entries.flatMap((entry) => [entry.title, entry.org, entry.when, entry.result, ...entry.bullets.map(({ text }) => text)])].join('');
  return [...new Set(all)].filter((letter) => !/\s/.test(letter) && !font.hasGlyphForCodePoint(letter.codePointAt(0)!)).slice(0, 10);
}

export async function printCv(job: PrintJob): Promise<PrintedCv> {
  const [loaded, logo] = await Promise.all([loadFonts(), job.format.logo ? logoOf(job.college.logoUrl) : null]);
  let printed = await draw(job, SIZES[0], loaded, logo);
  for (const size of SIZES.slice(1)) {
    if (printed.pages <= job.format.pages) break;
    printed = await draw(job, size, loaded, logo);
  }
  return { ...printed, unprintable: lettersMissing(job, loaded.regular) };
}
