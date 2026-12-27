import type { Types } from 'mongoose';
import Conversation, { type IConversation } from '../models/Conversation';
import Message, { type IMessage } from '../models/Message';
import User from '../models/User';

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

export async function markRead(me: string, peer: string): Promise<void> {
  await Promise.all([
    Message.updateMany({ sender: peer, receiver: me, read: false }, { $set: { read: true } }),
    Conversation.updateOne({ pair: pairOf(me, peer) }, { $set: { [`unread.${me}`]: 0 } }),
  ]);
}
