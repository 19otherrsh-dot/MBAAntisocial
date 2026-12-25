/** Demo data for the CV studio, group practice, flashcards and the readiness figures. */
import type { Types } from 'mongoose';
import { addCards, addStarter, answer, createDeck } from '@campus/core/cards/service';
import type { CvEntry, CvSection } from '@campus/core/cv/content';
import Cv from '@campus/core/models/Cv';
import { Card, CardMemory, Deck, DeckStudy } from '@campus/core/models/Flashcard';
import { PracticeGroup, PracticeRating } from '@campus/core/models/Practice';
import ReadinessSnapshot from '@campus/core/models/ReadinessSnapshot';
import User from '@campus/core/models/User';
import { KIND_META } from '@campus/core/practice/kinds';
import { TOPIC_BY_ID } from '@campus/core/practice/topics';
import { dayKey } from '@campus/core/time';
import { place } from '@campus/core/portals/studies';

const DAY = 86_400_000;
type Person = { _id: Types.ObjectId; name: string; email?: string };

export async function clearPrep(campus: string, users: readonly Types.ObjectId[]): Promise<void> {
  const decks = await Deck.distinct('_id', { owner: { $in: users } });
  await Promise.all([
    Cv.deleteMany({ user: { $in: users } }), PracticeGroup.deleteMany({ host: { $in: users } }), PracticeRating.deleteMany({ from: { $in: users } }), ReadinessSnapshot.deleteMany({ campus }),
    Deck.deleteMany({ _id: { $in: decks } }), Card.deleteMany({ deck: { $in: decks } }), DeckStudy.deleteMany({ user: { $in: users } }), CardMemory.deleteMany({ user: { $in: users } }),
  ]);
}

/** The rest of the class, so that figures about groups have groups to be about. They sign in to nothing. */
const CLASSMATES = [
  'Aarav Joshi', 'Ishita Bose', 'Kabir Malhotra', 'Neha Pillai', 'Rahul Verghese', 'Zoya Khan', 'Aditya Rao', 'Pooja Hegde', 'Vikram Seth', 'Ananya Ghosh', 'Harsh Vora', 'Lavanya Krishnan',
].map((name, i) => ({ name, email: `classmate${i + 1}@iima.ac.in`, year: i < 7 ? 1 : 2 }));
export const CLASSMATE_EMAILS = CLASSMATES.map(({ email }) => email);

let made = 0;
const id = () => `seed${String((made += 1)).padStart(6, '0')}`;
const entry = (section: CvSection, title: string, rest: Partial<Omit<CvEntry, 'bullets'>> & { points?: string[] } = {}): CvEntry => {
  const { points = [], ...fields } = rest;
  return { id: id(), section, title, org: '', when: '', result: '', ...fields, bullets: points.map((text) => ({ id: id(), text })) };
};

export async function seedPrep(campus: string, [sneha, arjun, meera, devansh, tanvi]: readonly Person[], seniors: readonly Person[], password: string): Promise<void> {
  const classmates: Person[] = [];
  for (const { year, ...person } of CLASSMATES) classmates.push(await User.create({ ...person, password, campus, ...place({ portal: 'management', course: 'MBA', department: '', years: 2, year }), role: year === 1 ? 'student' : 'mentor', onboardedAt: new Date(), honorCodeAcceptedAt: new Date() }));
  const contact = (person: Person, phone: string) => ({ name: person.name, programme: 'MBA, 2025-27', phone, email: person.email ?? '', place: 'Ahmedabad', link: '' });
  const product = entry('projects', 'App for a campus laundry', { org: 'Product Club', when: '2025', points: ['Interviewed 34 students and cut the booking form from 9 fields to 3'] });
  const steel = entry('experience', 'Business Analyst', {
    org: 'Tata Steel, Jamshedpur', when: 'Jul 2023 to May 2025',
    points: ['Cut billet stock by ₹4.2 crore (18%) by rebuilding the weekly plan with 3 plant heads', 'Built a Power BI view of 11 furnaces that replaced 6 daily spreadsheets', 'Responsible for vendor meetings and reports'],
  });
  await Cv.create([
    {
      user: sneha._id, campus, contact: contact(sneha, '+91 98200 11111'),
      entries: [
        entry('education', 'MBA', { org: 'IIM Ahmedabad', when: '2027' }), entry('education', 'B.Tech, Mechanical', { org: 'NIT Tiruchirappalli', result: '8.4 / 10', when: '2023' }), steel, product,
        entry('responsibility', 'Coordinator', { org: 'Consulting Club', when: '2025 to 2026', points: ['Ran case practice for 120 first-years with 14 seniors'] }),
        entry('achievements', 'National finalist, one of 6 teams from 1,200', { when: '2025' }), entry('skills', 'Analysis', { org: 'Excel, SQL, Power BI' }), entry('interests', 'Long-distance running: two half marathons'),
      ],
      versions: [{ name: 'General' }, { name: 'Consulting', track: 'consulting', headline: 'Plant analyst moving into operations consulting', leftOut: [product.id, steel.bullets[2].id] }],
    },
    { user: meera._id, campus, contact: contact(meera, '+91 98200 22222'), entries: [entry('education', 'BBA', { org: 'Christ University', when: '2024' }), entry('experience', 'Brand intern', { org: 'A D2C skincare brand', when: '2024', points: ['Ran 12 store tests across Bengaluru'] })], versions: [{ name: 'General', track: 'marketing' }] },
    ...[arjun, devansh, tanvi, ...seniors.slice(0, 2), ...classmates.slice(0, 5)].map((person) => ({ user: person._id, campus, contact: contact(person, '+91 98200 33333'), entries: [entry('experience', 'Summer intern', { org: 'A bank in Mumbai', when: '2025', points: ['Reconciled 3 ledgers and closed 14 open items'] })], versions: [{ name: 'General' }] })),
  ]);

  const evening = (days: number, hour: number) => new Date(`${dayKey(new Date(Date.now() + days * DAY))}T${String(hour).padStart(2, '0')}:00:00+05:30`);
  const group = (fields: { kind: 'gd' | 'case'; topicId?: string; surprise?: boolean; host: Person; startsAt: Date; members: Person[]; place: string; seats: number; doneAgo?: boolean }) => {
    const { host, members, topicId = '', doneAgo, ...rest } = fields;
    const times = doneAgo ? { hereAt: rest.startsAt, ratedAt: new Date(rest.startsAt.getTime() + 3_600_000) } : {};
    return { ...rest, campus, topicId, title: TOPIC_BY_ID.get(topicId)?.title ?? '', minutes: KIND_META[rest.kind].lengths[1], host: host._id, members: [host, ...members].map((person) => ({ user: person._id, ...times })), ...(doneAgo ? { startedAt: rest.startsAt } : {}) };
  };
  const [, , past] = await PracticeGroup.create([
    group({ kind: 'gd', topicId: 'gd-quick-commerce', host: tanvi, members: [meera, arjun], startsAt: evening(1, 20), place: 'Library, discussion room 2', seats: 8 }),
    group({ kind: 'case', surprise: true, host: seniors[1] ?? arjun, members: [], startsAt: evening(2, 21), place: 'https://meet.example.com/case', seats: 4 }),
    group({ kind: 'gd', topicId: 'gd-remote', host: arjun, members: [sneha, tanvi, devansh], startsAt: evening(-4, 20), place: 'Dorm 9 common room', seats: 6, doneAgo: true }),
  ], { ordered: true });
  const there = [arjun, sneha, tanvi, devansh];
  const notes = new Map([[arjun, 'Start with the number, not the story.'], [tanvi, 'You waited nine minutes to speak. Your point was the best one there.'], [devansh, 'Let others finish. You had time.']]);
  await PracticeRating.insertMany(there.flatMap((from, i) => there.filter((to) => to !== from).map((to, j) => ({
    campus, group: past._id, kind: 'gd', from: from._id, to: to._id, note: to === sneha ? notes.get(from) : '', scores: { content: 3 + ((i + j) % 3), clarity: 4, listening: 3 + (i % 2), steering: 2 + (j % 3) },
  }))));

  const who = (person: Person) => ({ id: String(person._id), campus });
  await addStarter(who(sneha), 'consulting-toolkit');
  const shared = await createDeck(who(tanvi), { title: 'Sustainability terms', about: 'For ESG and policy panels', track: 'consulting', shared: true });
  await addCards(who(tanvi), shared.id, [
    { front: 'Scope 1, 2 and 3 emissions?', back: '1: from what the company burns itself. 2: from the electricity it buys. 3: everything else in its value chain, from suppliers to customers.' },
    { front: 'Double materiality?', back: 'Reporting both how the world affects the company’s money, and how the company affects the world.' },
    { front: 'What is a carbon credit?', back: 'A certificate that one tonne of carbon dioxide was avoided or removed, which someone else can buy.' },
  ]);
  // Learned four days ago, so some are due today.
  const deck = await Deck.findOne({ owner: sneha._id }).select('_id').lean();
  for (const card of await Card.find({ deck: deck!._id }).sort({ _id: 1 }).limit(6).select('_id').lean()) await answer(who(sneha), String(card._id), 'good', new Date(Date.now() - 4 * DAY));

  // How the last weeks looked, so the placement office has a line to read.
  const shares = (ready: number | 'few') => ({ cv: 40, targets: 30, mock: 'few', group: 'few', revise: 'few', ready });
  await ReadinessSnapshot.insertMany(([42, 35, 28, 21, 14, 7] as const).map((ago, i) => ({
    campus, day: dayKey(new Date(Date.now() - ago * DAY)), report: { all: { key: '1+2', label: 'Everyone', people: 21, shares: shares((['few', 'few', 'few', 20, 30, 45] as const)[i]) }, byYear: [], byTrack: [] },
  })));
}
