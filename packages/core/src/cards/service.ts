import { Types } from 'mongoose';
import { z } from 'zod';
import type { Actor } from '../api/handler';
import { ApiError } from '../api/errors';
import { ROLE_TRACKS } from '../constants';
import { membersOf } from '../membership/access';
import { membersAmong } from '../membership/among';
import { Card, CardMemory, Deck, DeckStudy, type ICard, type ICardMemory, type IDeck } from '../models/Flashcard';
import User from '../models/User';
import { startOfDay } from '../time';
import { NEW_CARD, review, waits, type Grade, type Memory } from './schedule';
import { STARTER_BY_ID, STARTER_DECKS } from './starters';
import { portalOf } from '../portals';

type Who = Pick<Actor, 'id' | 'campus'>;

export const MAX_DECKS = 30;
export const MAX_CARDS = 300;
/** New cards a day. More than this comes back as a pile nobody faces. */
export const NEW_A_DAY = 15;
const SITTING = 40;

export const deckSchema = z.object({
  title: z.string().trim().min(2, 'Give it a name.').max(80),
  about: z.string().trim().max(200).default(''),
  track: z.enum(ROLE_TRACKS).nullable().default(null),
  shared: z.boolean().default(false),
});
export const cardSchema = z.object({ front: z.string().trim().min(1, 'Write the question.').max(500), back: z.string().trim().min(1, 'Write the answer.').max(1500) });
export const cardsSchema = z.object({ cards: z.array(cardSchema).min(1).max(100, 'Add up to 100 at a time.') });

const NO_DECK = () => ApiError.notFound('That deck does not exist.');
const own = (who: Who, id: string) => ({ _id: id, campus: who.campus, owner: who.id });
/** Decks someone may open: theirs, and what others at their college share. */
const visible = (who: Who) => ({ campus: who.campus, $or: [{ owner: who.id }, { shared: true, hiddenAt: { $exists: false } }] });

async function assertMoreDecks(who: Who): Promise<void> {
  if ((await Deck.countDocuments({ owner: who.id })) >= MAX_DECKS) throw ApiError.conflict(`You can keep ${MAX_DECKS} decks. Delete one first.`);
}

async function study(who: Who, deck: string): Promise<void> {
  await DeckStudy.updateOne({ user: who.id, deck }, { $setOnInsert: { user: who.id, deck } }, { upsert: true });
}

export async function createDeck(who: Who, input: z.infer<typeof deckSchema>): Promise<{ id: string }> {
  await assertMoreDecks(who);
  const deck = await Deck.create({ ...input, campus: who.campus, owner: who.id });
  await study(who, String(deck._id));
  return { id: String(deck._id) };
}

/** A copy of one of ours, to study and to change. */
export async function addStarter(who: Who, starterId: string): Promise<{ id: string }> {
  const starter = STARTER_BY_ID.get(starterId);
  if (!starter) throw NO_DECK();
  const { id } = await createDeck(who, { title: starter.title, about: starter.about, track: starter.track, shared: false });
  await addCards(who, id, starter.cards.map(([front, back]) => ({ front, back })));
  return { id };
}

export async function changeDeck(who: Who, id: string, input: z.infer<typeof deckSchema>): Promise<void> {
  const deck = await Deck.findOneAndUpdate(own(who, id), { $set: input }).lean();
  if (!deck) throw NO_DECK();
  // Taken back: others stop studying it.
  if (deck.shared && !input.shared) await DeckStudy.deleteMany({ deck: id, user: { $ne: who.id } });
}

export async function removeDeck(who: Who, id: string): Promise<void> {
  const deck = await Deck.findOneAndDelete(own(who, id)).lean();
  if (!deck) throw NO_DECK();
  await Promise.all([Card.deleteMany({ deck: id }), DeckStudy.deleteMany({ deck: id }), CardMemory.deleteMany({ deck: id })]);
}

export async function followDeck(who: Who, id: string): Promise<void> {
  if (!(await Deck.exists({ _id: id, ...visible(who) }))) throw NO_DECK();
  await study(who, id);
}
/** Stops studying it. What they remember is kept, in case they come back. */
export async function unfollowDeck(who: Who, id: string): Promise<void> {
  await DeckStudy.deleteOne({ user: who.id, deck: id });
}

export async function addCards(who: Who, id: string, cards: Array<z.infer<typeof cardSchema>>): Promise<void> {
  // Takes the room and checks it is there in one step.
  const { modifiedCount } = await Deck.updateOne({ ...own(who, id), count: { $lte: MAX_CARDS - cards.length } }, { $inc: { count: cards.length } });
  if (!modifiedCount) {
    if (await Deck.exists(own(who, id))) throw ApiError.conflict(`A deck holds ${MAX_CARDS} cards. Start another.`);
    throw NO_DECK();
  }
  await Card.insertMany(cards.map((card) => ({ ...card, deck: id, campus: who.campus })));
}

async function ownCard(who: Who, deck: string, card: string): Promise<void> {
  if (!(await Deck.exists(own(who, deck))) || !(await Card.exists({ _id: card, deck }))) throw ApiError.notFound('That card does not exist.');
}
export async function changeCard(who: Who, deck: string, card: string, input: z.infer<typeof cardSchema>): Promise<void> {
  await ownCard(who, deck, card);
  await Card.updateOne({ _id: card, deck }, { $set: input });
}
export async function removeCard(who: Who, deck: string, card: string): Promise<void> {
  await ownCard(who, deck, card);
  const { deletedCount } = await Card.deleteOne({ _id: card, deck });
  if (deletedCount) await Promise.all([Deck.updateOne({ _id: deck }, { $inc: { count: -1 } }), CardMemory.deleteMany({ card })]);
}

/** Decks they study and may still open: one that was taken back or hidden drops out by itself. */
async function studying(who: Who): Promise<IDeck[]> {
  const rows = await DeckStudy.find({ user: who.id }).select('deck').lean();
  return Deck.find({ _id: { $in: rows.map((row) => row.deck) }, ...visible(who) }).sort({ updatedAt: -1 }).lean<IDeck[]>();
}

/** How many of each deck are due, and how many they have never seen. */
async function standings(who: Who, decks: IDeck[], now: Date) {
  const rows = await CardMemory.aggregate<{ _id: Types.ObjectId; seen: number; due: number; known: number }>([
    { $match: { user: new Types.ObjectId(who.id), deck: { $in: decks.map((deck) => deck._id) } } },
    { $group: { _id: '$deck', seen: { $sum: 1 }, due: { $sum: { $cond: [{ $lte: ['$due', now] }, 1, 0] } }, known: { $sum: { $cond: [{ $gte: ['$interval', 7] }, 1, 0] } } } },
  ]);
  const byDeck = new Map(rows.map((row) => [String(row._id), row]));
  return new Map(decks.map((deck) => {
    const row = byDeck.get(String(deck._id));
    return [String(deck._id), { due: row?.due ?? 0, fresh: Math.max(0, deck.count - (row?.seen ?? 0)), known: row?.known ?? 0 }];
  }));
}

const freshLeft = async (who: Who, now: Date) => Math.max(0, NEW_A_DAY - (await CardMemory.countDocuments({ user: who.id, createdAt: { $gte: startOfDay(now) } })));

/** What is waiting today: cards due, and new ones up to the day's share. */
export async function waiting(who: Who, now = new Date()): Promise<{ due: number; fresh: number }> {
  const decks = await studying(who);
  if (decks.length === 0) return { due: 0, fresh: 0 };
  const [all, left] = await Promise.all([standings(who, decks, now), freshLeft(who, now)]);
  const totals = [...all.values()];
  return { due: totals.reduce((sum, { due }) => sum + due, 0), fresh: Math.min(left, totals.reduce((sum, { fresh }) => sum + fresh, 0)) };
}

export async function overview(who: Who & Pick<Actor, 'portal'>, now = new Date()) {
  // Ours are for one field each. What classmates share is for anyone.
  const { tracks } = portalOf(who.portal);
  const [mine, shared, doneToday] = await Promise.all([
    studying(who),
    Deck.find({ campus: who.campus, shared: true, hiddenAt: { $exists: false }, owner: { $ne: who.id }, count: { $gt: 0 } }).sort({ updatedAt: -1 }).limit(60).lean<IDeck[]>(),
    CardMemory.countDocuments({ user: who.id, reviewedAt: { $gte: startOfDay(now) } }),
  ]);
  const [states, left, owners] = await Promise.all([
    standings(who, mine, now), freshLeft(who, now),
    membersAmong(who.campus, [...mine, ...shared].map((deck) => deck.owner), { active: true }).select('name').lean(),
  ]);
  const names = new Map(owners.map((owner) => [String(owner._id), owner.name]));
  const shape = (deck: IDeck) => ({ _id: String(deck._id), title: deck.title, about: deck.about, track: deck.track, count: deck.count, shared: deck.shared, own: String(deck.owner) === who.id, by: names.get(String(deck.owner)) ?? 'Someone who has left' });
  const studied = new Set(mine.map((deck) => String(deck._id)));
  const totals = [...states.values()];
  return {
    due: totals.reduce((sum, { due }) => sum + due, 0), fresh: Math.min(left, totals.reduce((sum, { fresh }) => sum + fresh, 0)), doneToday,
    decks: mine.map((deck) => ({ ...shape(deck), ...states.get(String(deck._id))! })),
    // A suspended person's decks go with them.
    library: shared.filter((deck) => !studied.has(String(deck._id)) && names.has(String(deck.owner))).map(shape),
    starters: STARTER_DECKS.filter((starter) => tracks.includes(starter.track) && !mine.some((deck) => deck.title === starter.title))
      // What the reader's own field is about first.
      .sort((a, b) => tracks.indexOf(a.track) - tracks.indexOf(b.track)).map(({ id, title, about, track, cards }) => ({ id, title, about, track, count: cards.length })),
  };
}
export type CardsOverview = Awaited<ReturnType<typeof overview>>;

export async function deckPage(who: Who, id: string) {
  const deck = await Deck.findOne({ _id: id, ...visible(who) }).lean<IDeck>();
  if (!deck) throw NO_DECK();
  const [cards, following, owner] = await Promise.all([
    Card.find({ deck: id }).sort({ _id: 1 }).limit(MAX_CARDS).lean<ICard[]>(), DeckStudy.exists({ user: who.id, deck: id }), User.findOne({ _id: deck.owner, ...membersOf(who.campus) }).select('name').lean(),
  ]);
  return {
    _id: id, title: deck.title, about: deck.about, track: deck.track, shared: deck.shared, hidden: Boolean(deck.hiddenAt), own: String(deck.owner) === who.id, by: owner?.name ?? 'Someone who has left', studying: Boolean(following),
    cards: cards.map(({ _id, front, back }) => ({ _id: String(_id), front, back })),
  };
}
export type DeckPage = Awaited<ReturnType<typeof deckPage>>;

/** The next sitting: what is due, longest overdue first, then a few new ones. */
export async function sitting(who: Who, only: string | undefined, now = new Date()) {
  const decks = (await studying(who)).filter((deck) => !only || String(deck._id) === only);
  const ids = decks.map((deck) => deck._id);
  const [memories, left] = await Promise.all([
    CardMemory.find({ user: who.id, deck: { $in: ids }, due: { $lte: now } }).sort({ due: 1 }).limit(SITTING).lean<ICardMemory[]>(), freshLeft(who, now),
  ]);
  const room = Math.min(left, SITTING - memories.length);
  const seen = room > 0 ? await CardMemory.distinct('card', { user: who.id, deck: { $in: ids } }) : [];
  const [due, fresh] = await Promise.all([
    Card.find({ _id: { $in: memories.map((memory) => memory.card) } }).lean<ICard[]>(),
    room > 0 ? Card.find({ deck: { $in: ids }, _id: { $nin: seen } }).sort({ _id: 1 }).limit(room).lean<ICard[]>() : [],
  ]);
  const titles = new Map(decks.map((deck) => [String(deck._id), deck.title]));
  const shape = (card: ICard, memory?: ICardMemory) => ({ _id: String(card._id), front: card.front, back: card.back, deck: titles.get(String(card.deck)) ?? '', isNew: !memory, waits: waits(memory ?? NEW_CARD, now) });
  const byId = new Map(due.map((card) => [String(card._id), card]));
  return { cards: [...memories.flatMap((memory) => { const card = byId.get(String(memory.card)); return card ? [shape(card, memory)] : []; }), ...fresh.map((card) => shape(card))] };
}
export type Sitting = Awaited<ReturnType<typeof sitting>>;

/** Records how well they knew it, and when it comes back. */
export async function answer(who: Who, cardId: string, grade: Grade, now = new Date()) {
  const card = await Card.findOne({ _id: cardId, campus: who.campus }).select('deck').lean<ICard>();
  if (!card || !(await Deck.exists({ _id: card.deck, ...visible(who) }))) throw ApiError.notFound('That card does not exist.');
  const memory = await CardMemory.findOne({ user: who.id, card: cardId }).lean<ICardMemory>();
  // Resting until later: a second tap, or an old page. One just forgotten may be answered at any time.
  if (memory && memory.interval > 0 && memory.due > now) return outcome(who, memory, now);
  const next = review(memory ?? NEW_CARD, grade, now);
  try {
    // Only from the state it was read in, so a double tap counts once.
    await CardMemory.updateOne(
      { user: who.id, card: cardId, reps: memory?.reps ?? 0 },
      { $set: { ...next, reviewedAt: now }, $setOnInsert: { deck: card.deck } },
      { upsert: !memory }
    );
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  return outcome(who, next, now);
}

async function outcome(who: Who, memory: Memory, now: Date) {
  const { due, fresh } = await waiting(who, now);
  return { again: memory.interval === 0, left: due + fresh, waits: waits(memory, now) };
}
