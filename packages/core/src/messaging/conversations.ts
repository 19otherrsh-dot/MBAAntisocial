import type { Types } from 'mongoose';
import Conversation, { type IConversation } from '../models/Conversation';
import Message, { type IMessage } from '../models/Message';
import User from '../models/User';
import { SHOWN_UNREAD } from '../notifications';

type Id = Types.ObjectId | string;
const pairOf = (a: Id, b: Id): string => [String(a), String(b)].sort().join(':');
/** The newest this many. Nobody scrolls past them to find someone. */
const LISTED = 200;

/** Stores a message, and moves the conversation to the top of both lists. */
export async function sendMessage(from: string, to: string, content: string): Promise<IMessage> {
  const message = await Message.create({ sender: from, receiver: to, content });
  await Conversation.updateOne(
    { pair: pairOf(from, to) },
    { $set: { last: { from, content: content.slice(0, 200), at: message.createdAt } }, $inc: { [`unread.${to}`]: 1 }, $setOnInsert: { people: [from, to] } },
    { upsert: true }
  );
  return message;
}

/** Everyone someone has written with, most recent first. */
export async function conversationsOf(me: string, apart: readonly Id[] = []) {
  const rows = await Conversation.find({ people: me, ...(apart.length ? { $nor: [{ people: { $in: apart as Id[] } }] } : {}) }).sort({ 'last.at': -1 }).limit(LISTED).lean<IConversation[]>();
  const peerOf = ({ people }: IConversation) => String(people.find((id) => String(id) !== me));
  const people = new Map((await User.find({ _id: { $in: rows.map(peerOf) } }).select('name image').lean()).map((person) => [String(person._id), person]));
  return rows.flatMap((row) => {
    const user = people.get(peerOf(row));
    const unreadCount = row.unread?.[me] ?? 0;
    return user ? [{ user, lastMessage: row.last.content, mine: String(row.last.from) === me, time: row.last.at, unread: unreadCount > 0, unreadCount }] : [];
  });
}

/** A screenful and a bit. Longer threads are read back from here. */
export const THREAD_PAGE = 60;

/** What two people wrote, the newest page of it or the one before a given time, oldest first. */
export async function threadBetween(me: Id, peer: Id, before?: Date): Promise<{ messages: IMessage[]; hasEarlier: boolean }> {
  // Read from each direction by its own index and put together here, so a long thread costs no more than a short one.
  const from = (sender: Id, receiver: Id) => Message.find({ sender, receiver, ...(before ? { createdAt: { $lt: before } } : {}) }).sort({ createdAt: -1 }).limit(THREAD_PAGE + 1).lean<IMessage[]>();
  const newest = (await Promise.all([from(me, peer), from(peer, me)])).flat().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return { messages: newest.slice(0, THREAD_PAGE).reverse(), hasEarlier: newest.length > THREAD_PAGE };
}

/** Two servers' clocks can differ by a little. What has been seen already is told apart by its id. */
const OVERLAP_MS = 5_000;

/** What two people have written since, oldest first, for a page that is open on the conversation. */
export async function messagesSince(me: Id, peer: Id, since: Date): Promise<IMessage[]> {
  const from = (sender: Id, receiver: Id) => Message.find({ sender, receiver, createdAt: { $gte: new Date(since.getTime() - OVERLAP_MS) } }).sort({ createdAt: 1 }).limit(THREAD_PAGE).lean<IMessage[]>();
  return (await Promise.all([from(me, peer), from(peer, me)])).flat().sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/** Counted no further than is shown. */
export const unreadMessageCount = (me: Id): Promise<number> => Message.countDocuments({ receiver: me, read: false }, { limit: SHOWN_UNREAD }).exec();

export async function markRead(me: string, peer: string): Promise<void> {
  await Promise.all([
    Message.updateMany({ sender: peer, receiver: me, read: false }, { $set: { read: true } }),
    Conversation.updateOne({ pair: pairOf(me, peer) }, { $set: { [`unread.${me}`]: 0 } }),
  ]);
}
