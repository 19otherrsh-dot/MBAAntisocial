import type { PersonalData } from '../account/personal-data';
import { Card, CardMemory, Deck, DeckStudy } from '../models/Flashcard';

export const CARD_DATA: PersonalData = {
  async collect({ id }) {
    const decks = await Deck.find({ owner: id }).lean();
    const cards = await Card.find({ deck: { $in: decks.map((deck) => deck._id) } }).select('deck front back').lean();
    return {
      flashcardDecks: decks.map((deck) => ({ title: deck.title, about: deck.about, shared: deck.shared, cards: cards.filter((card) => card.deck.equals(deck._id)).map(({ front, back }) => ({ front, back })) })),
      flashcardProgress: await CardMemory.find({ user: id }).select('-_id -user').lean(),
    };
  },
  async erase({ id }) {
    const decks = await Deck.distinct('_id', { owner: id });
    await Promise.all([
      Card.deleteMany({ deck: { $in: decks } }), Deck.deleteMany({ owner: id }),
      CardMemory.deleteMany({ $or: [{ user: id }, { deck: { $in: decks } }] }), DeckStudy.deleteMany({ $or: [{ user: id }, { deck: { $in: decks } }] }),
    ]);
  },
};
