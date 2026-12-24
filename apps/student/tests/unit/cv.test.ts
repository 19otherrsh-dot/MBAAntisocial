/** The CV studio's rules: versions, the college's format, checks, matching, and the printed page. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFParse } from 'pdf-parse';
import { contentSchema, tailor, wordsOf, type CvContent, type CvEntry } from '@campus/core/cv/content';
import { DEFAULT_FORMAT, formatSchema } from '@campus/core/cv/format';
import { reviewCv } from '@campus/core/cv/checks';
import { matchJob } from '@campus/core/cv/match';
import { printCv } from '@/lib/cv/pdf';

let n = 0;
const id = () => `item${String((n += 1)).padStart(4, '0')}`;
const entry = (section: CvEntry['section'], title: string, over: Partial<CvEntry> & { points?: string[] } = {}): CvEntry => {
  const { points = [], ...rest } = over;
  return { id: id(), section, title, org: '', when: '', result: '', bullets: points.map((text) => ({ id: id(), text })), ...rest };
};
const contact = { name: 'Asha Rao', programme: 'MBA, 2025-27', phone: '+91 90000 00000', email: 'asha@x.edu', place: 'Pune', link: '' };
const job = entry('experience', 'Analyst', { org: 'Tata Steel', when: '2022 to 2025', points: ['Cut stock by ₹4.2 crore across 3 plants', 'Built a Power BI view for 11 furnaces', 'Ran 40 supplier reviews a year'] });
const cv: CvContent = { contact, entries: [entry('education', 'B.Tech', { org: 'NIT Trichy', result: '8.4 / 10', when: '2022' }), job, entry('interests', 'Running')] };
const facts = (content: CvContent, over = {}) => ({ content, format: DEFAULT_FORMAT, pages: 1, unprintable: [], ...over });

test('a version is the same facts with some left out, and nothing is copied', () => {
  const shorter = tailor(cv, { leftOut: [cv.entries[2].id, job.bullets[1].id, 'gone00'] });
  assert.deepEqual(shorter.entries.map(({ title }) => title), ['B.Tech', 'Analyst']);
  assert.deepEqual(shorter.entries[1].bullets.map(({ text }) => text), ['Cut stock by ₹4.2 crore across 3 plants', 'Ran 40 supplier reviews a year']);
  assert.equal(cv.entries.length, 3);
});

test('what goes to the AI has no name, phone, email or address in it', () => {
  const words = wordsOf(cv);
  for (const value of [contact.name, contact.phone, contact.email, contact.place]) assert.ok(!words.includes(value), value);
  assert.match(words, /WORK EXPERIENCE\nAnalyst \| Tata Steel/);
});

test('two parts of a CV cannot share an id, and links must be https', () => {
  assert.equal(contentSchema.safeParse(cv).success, true);
  assert.equal(contentSchema.safeParse({ ...cv, entries: [cv.entries[0], { ...cv.entries[1], id: cv.entries[0].id }] }).success, false);
  for (const link of ['javascript:alert(1)', 'http://x.com', 'x.com']) assert.equal(contentSchema.safeParse({ ...cv, contact: { ...contact, link } }).success, false, link);
  assert.equal(formatSchema.safeParse({ ...DEFAULT_FORMAT, sections: [DEFAULT_FORMAT.sections[0], DEFAULT_FORMAT.sections[0]] }).success, false);
});

test('the checks find what a careful reader would, and stay quiet about a good CV', () => {
  assert.deepEqual(reviewCv(facts(cv)), []);
  const weak: CvContent = { contact: { ...contact, phone: '' }, entries: [entry('experience', 'Intern', { points: ['Responsible for my team’s reports', 'Leveraged synergies', 'x '.repeat(100), '[add numbers]'] }), entry('experience', 'Clerk')] };
  const notes = reviewCv(facts(weak, { pages: 2, unprintable: ['न'] }));
  const said = notes.map(({ text }) => text).join('\n');
  for (const expected of [/runs to 2 pages/, /phone number/, /no education/, /Shorten this point/, /unfinished/, /cannot be printed: न/, /A job with no points/, /have no number/, /Start with what you did/, /Leveraged/, /Leave out “I”/]) assert.match(said, expected);
  // What has to change comes before what could be better.
  assert.ok(notes.findLastIndex(({ level }) => level === 'fix') < notes.findIndex(({ level }) => level === 'tip'));
});

test('an advert is compared on its skills and the words it repeats, however they are written', () => {
  const advert = 'We are hiring for our supply chain practice. You will build financial models in MS Excel and Power BI, and manage inventory. 2-4 years of experience. Warehousing exposure helps; warehousing networks are growing across India.';
  const match = matchJob(advert, `${wordsOf(cv)}\nExcel`);
  const found = Object.fromEntries(match.terms.map(({ term, found }) => [term, found]));
  assert.deepEqual(found, { Excel: true, 'Power BI': true, 'Financial modelling': false, 'Supply chain': false, Inventory: false, warehousing: false });
  assert.equal(match.years, '2-4 years');
  assert.equal(matchJob('Come and join a great company with great people. '.repeat(4), 'x').terms.length, 0);
});

test('it prints as text a machine can read, in the college’s order, and shrinks a little to fit', async () => {
  const college = { name: 'Northfield', colour: '#7a1f3d', logoUrl: 'https://169.254.169.254/latest' };
  const format = { ...DEFAULT_FORMAT, sections: [{ id: 'experience' as const, label: 'Industry experience' }, { id: 'education' as const, label: '' }] };
  const printed = await printCv({ content: cv, headline: 'Into consulting', format, college });
  assert.equal(printed.pages, 1);
  assert.deepEqual(printed.unprintable, []);
  const parser = new PDFParse({ data: printed.data });
  const { text } = await parser.getText().finally(() => parser.destroy());
  assert.match(text, /₹4\.2 crore/);
  assert.ok(text.indexOf('Industry experience') < text.indexOf('Education'));
  // A section the college leaves out is not printed.
  assert.ok(!text.includes('Running'));

  const long = { ...cv, entries: [...cv.entries, ...Array.from({ length: 11 }, (_, i) => entry('projects', `Project ${i}`, { points: ['Did a thing for 3 people', 'Did another for 4'] }))] };
  assert.equal((await printCv({ content: long, headline: '', format: DEFAULT_FORMAT, college })).pages, 1);
  const longer = { ...long, entries: [...long.entries, ...Array.from({ length: 20 }, (_, i) => entry('projects', `More ${i}`, { points: ['नमस्ते'] }))] };
  const over = await printCv({ content: longer, headline: '', format: DEFAULT_FORMAT, college });
  assert.ok(over.pages > 1);
  assert.ok(over.unprintable.includes('न'));
});
