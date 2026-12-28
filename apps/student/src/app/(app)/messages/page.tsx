'use client';

import { Fragment, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, MessageCircle, Send } from 'lucide-react';
import { useMe } from '@/lib/client/me';
import LoadProblem from '@campus/ui/LoadProblem';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useLiveLink, useRealtime } from '@/lib/client/realtime';
import { api, errorMessage } from '@campus/ui/client/api';
import { useDraft } from '@campus/ui/client/useDraft';
import { NOW_AND_THEN, TALKING, useNews } from '@campus/ui/client/useNews';
import { userChannel } from '@campus/core/realtime';
import { Avatar, EmptyState } from '@campus/ui/Display';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import ShowMore from '@campus/ui/ShowMore';
import BlockPerson from '@campus/ui/security/BlockPerson';
import ReportButton from '@/components/report/ReportButton';
import { cn, formatDayLabel, formatTime, timeAgo } from '@campus/core/utils';
import chat from '../chat.module.css';
import styles from '../app.module.css';

interface Conversation {
  user: { _id: string; name: string; image?: string };
  lastMessage: string;
  /** The last message is the reader's own. */
  mine: boolean;
  time: string;
  unread: boolean;
  unreadCount: number;
}

interface Message {
  _id: string;
  sender: string;
  receiver: string;
  content: string;
  createdAt: string;
  /** Local-only: the send was refused or never reached the server. */
  failed?: string;
}

interface Thread {
  peer: { _id: string; name: string; image: string; year: number; role: string };
  reason: 'completed_session' | 'existing_thread' | 'open_to_contact' | 'same_split' | 'moderator';
  messages: Message[];
  hasEarlier: boolean;
}

/** Older messages, asked for one page at a time and kept apart from the newest, which are read again now and then. */
interface Earlier {
  peerId: string;
  messages: Message[];
  more: boolean;
}

/** Messages this close together, from one person, share a time. */
const TOGETHER_MS = 5 * 60_000;

const REASON_LABEL: Record<Thread['reason'], string> = {
  completed_session: 'You completed a session together',
  existing_thread: 'They messaged you',
  open_to_contact: 'They posted an opportunity inviting contact',
  same_split: 'You are splitting something',
  moderator: 'Moderator conversation',
};

const OBJECT_ID = /^[0-9a-f]{24}$/i;

export default function MessagesPage() {
  // `useSearchParams` needs a Suspense boundary to keep the route prerenderable.
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
      <Messages />
    </Suspense>
  );
}

function Messages() {
  const { me, unreadMessages, setUnreadMessages } = useMe();
  const router = useRouter();
  const searchParams = useSearchParams();

  /*
   * The open conversation lives in the URL (`?peer=<id>`), not in component
   * state. That is what lets a "Message" button anywhere in the app link
   * straight into a thread — including one that has no messages yet.
   */
  const peerParam = searchParams.get('peer');
  const peerId = peerParam && OBJECT_ID.test(peerParam) ? peerParam : null;

  const list = useApiQuery<{ conversations: Conversation[] }>('/api/messages');
  const thread = useApiQuery<Thread>(peerId ? '/api/messages' : null, { peerId });

  // `?draft=` starts the message off when a page links in to begin a thread.
  const [draft, setDraft] = useDraft(`message:${peerId}`, (searchParams.get('draft') ?? '').slice(0, 2000));
  // Messages added since the thread loaded: sent here, or arrived over the socket.
  const [extra, setExtra] = useState<{ peerId: string; messages: Message[] }>({ peerId: '', messages: [] });
  const [earlier, setEarlier] = useState<Earlier>({ peerId: '', messages: [], more: false });
  const streamRef = useRef<HTMLDivElement>(null);
  /** How far from the end the reader was, so that older messages arriving above do not move what they are reading. */
  const fromEnd = useRef<number | null>(null);
  const localSeq = useRef(0);

  const appended = extra.peerId === peerId ? extra.messages : [];
  const older = earlier.peerId === peerId ? earlier : null;
  const messages = [...new Map([...(older?.messages ?? []), ...(thread.data?.messages ?? []), ...appended].map((message) => [message._id, message])).values()];
  const hasEarlier = older ? older.more : (thread.data?.hasEarlier ?? false);

  const showEarlier = async () => {
    if (!peerId) return;
    const page = await api.get<Thread>('/api/messages', { peerId, before: messages[0]?.createdAt });
    const stream = streamRef.current;
    if (stream) fromEnd.current = stream.scrollHeight - stream.scrollTop;
    // With what is on the page already, which the newest page moves on from as more is written.
    setEarlier({ peerId, messages: [...page.messages, ...messages], more: page.hasEarlier });
  };

  const append = (target: string, message: Message) =>
    setExtra((current) => ({
      peerId: target,
      messages: [...(current.peerId === target ? current.messages : []), message],
    }));

  const open = (id: string | null) => {
    // Opening a thread reads it; take its count off the badge straight away.
    const opened = list.data?.conversations.find((conversation) => conversation.user._id === id);
    if (opened?.unreadCount) setUnreadMessages(unreadMessages - opened.unreadCount);
    router.push(id ? `/messages?peer=${id}` : '/messages', { scroll: false });
  };

  const refetchList = list.refetch;
  useRealtime<Message>(me ? userChannel(me.id) : null, 'new-message', (message) => {
    if (message.sender === peerId) append(message.sender, message);
    else setUnreadMessages(unreadMessages + 1);
    refetchList();
  });

  const live = useLiveLink();
  // Without a live connection, the page asks: often while two people are writing, and seldom once it goes quiet.
  const bump = useNews(!live && peerId !== null && thread.data !== null, async () => {
    const sent = messages.filter(({ failed }) => !failed);
    const page = await api.get<{ messages: Message[] }>('/api/messages', { peerId, after: sent.at(-1)?.createdAt ?? new Date(0).toISOString() });
    const seen = new Set(messages.map(({ _id }) => _id));
    const fresh = page.messages.filter(({ _id }) => !seen.has(_id));
    for (const message of fresh) append(peerId!, message);
    if (fresh.length > 0) refetchList();
    return fresh.length > 0;
  }, TALKING);
  useNews(!live, async () => { refetchList(); return false; }, NOW_AND_THEN);

  const newest = messages.at(-1)?._id;
  useEffect(() => {
    const stream = streamRef.current;
    if (stream) stream.scrollTop = stream.scrollHeight;
  }, [newest, peerId]);

  useLayoutEffect(() => {
    const stream = streamRef.current;
    if (stream && fromEnd.current !== null) stream.scrollTop = stream.scrollHeight - fromEnd.current;
    fromEnd.current = null;
  }, [earlier]);

  const send = async () => {
    const content = draft.trim();
    if (!content || !peerId || !me) return;
    setDraft('');

    try {
      const saved = await api.post<Message>('/api/messages', { receiverId: peerId, content });
      append(peerId, saved);
      bump();
      refetchList();
    } catch (caught) {
      // Shown in place, marked as unsent — not silently dropped, and not left
      // looking as though it was delivered.
      append(peerId, {
        _id: `local-${(localSeq.current += 1)}`,
        sender: me.id,
        receiver: peerId,
        content,
        createdAt: new Date().toISOString(),
        failed: errorMessage(caught) || 'Not sent.',
      });
    }
  };

  const conversations = list.data?.conversations ?? [];
  const peer = thread.data?.peer;

  if (!peerId && list.data && conversations.length === 0) {
    return (
      <>
        <h2 className={styles.pageTitle}>Messages</h2>
        <EmptyState
          art={<MessageCircle size={40} strokeWidth={1.4} />}
          title="No conversations yet"
          body="There are no cold messages here, on purpose. A thread opens once you have finished a session with someone, when they post an opportunity and ask to be contacted, or when a cost you are splitting has everyone it needs."
          action={
            <div className="row gap-2 wrap" style={{ justifyContent: 'center' }}>
              <ButtonLink href="/sessions">Find a session</ButtonLink>
              <ButtonLink href="/jobs" variant="secondary">See opportunities</ButtonLink>
            </div>
          }
        />
      </>
    );
  }

  return (
    <div className={cn(chat.shell, peerId && chat.shellOpen)}>
      <aside className={chat.list} aria-label="Conversations">
        <div className={chat.listHead}>Messages</div>
        <div className={chat.listBody}>
          {!list.data && list.error ? (
            <LoadProblem error={list.error} />
          ) : list.loading ? (
            <div className="skeleton" style={{ height: 64 }} />
          ) : conversations.length === 0 ? (
            <p className={chat.listHint}>This is your first conversation.</p>
          ) : (
            conversations.map((conversation) => (
              <button
                key={conversation.user._id}
                type="button"
                className={cn(
                  chat.peer,
                  peerId === conversation.user._id && chat.peerActive,
                  conversation.unread && peerId !== conversation.user._id && chat.peerUnread
                )}
                onClick={() => open(conversation.user._id)}
              >
                <Avatar
                  name={conversation.user.name}
                  image={conversation.user.image}
                  seed={conversation.user._id}
                  size={38}
                />
                <span className={chat.peerText}>
                  <span className={chat.peerTop}>
                    <span className={cn(chat.peerName, 'truncate')}>{conversation.user.name}</span>
                    <span className={chat.peerWhen}>{timeAgo(conversation.time)}</span>
                  </span>
                  <span className={cn(chat.peerLast, 'truncate')} style={{ display: 'block' }}>
                    {conversation.mine && 'You: '}
                    {conversation.lastMessage}
                  </span>
                </span>
                {conversation.unread && peerId !== conversation.user._id && (
                  <span className={chat.unreadDot} aria-label="Unread" />
                )}
              </button>
            ))
          )}
        </div>
      </aside>

      <section className={chat.thread}>
        {!peerId ? (
          <div className={chat.placeholder}>
            <strong>Pick a conversation</strong>
            <p>New ones open after a session you both finished, or from an opportunity someone posted.</p>
          </div>
        ) : thread.error && thread.loading ? (
          <LoadProblem error={thread.error} />
        ) : thread.error ? (
          <div className={chat.placeholder}>
            <strong>This conversation is not open yet</strong>
            <p>{thread.error}</p>
            <Button variant="secondary" onClick={() => open(null)}>
              Back to messages
            </Button>
          </div>
        ) : (
          <>
            <header className={chat.threadHead}>
              <button type="button" className={chat.back} onClick={() => open(null)} aria-label="Back to conversations">
                <ArrowLeft size={18} />
              </button>
              {peer ? (
                <>
                  <Avatar name={peer.name} image={peer.image} seed={peer._id} size={32} />
                  <div>
                    <div className={chat.threadTitle}>{peer.name}</div>
                    <div className={chat.threadSub}>{REASON_LABEL[thread.data!.reason]}</div>
                  </div>
                  <div className={chat.threadHeadPush}>
                    <ReportButton type="user" target={peer._id} what={peer.name} />
                    <BlockPerson iconOnly person={{ id: peer._id, name: peer.name }} onBlocked={() => { open(null); refetchList(); }} />
                  </div>
                </>
              ) : (
                <div className="skeleton" style={{ height: 32, width: 180 }} />
              )}
            </header>

            <div className={chat.stream} role="log" aria-label="Messages" tabIndex={0} ref={streamRef}>
              {thread.loading ? (
                <div className="skeleton" style={{ height: 96 }} />
              ) : messages.length === 0 ? (
                <div className={chat.placeholder}>
                  <strong>Say hello</strong>
                  <p>Nothing here yet. Keep the first message specific, and it gets a better reply.</p>
                </div>
              ) : (
                <>
                  <ShowMore when={hasEarlier} onMore={showEarlier} label="Show earlier messages" />
                  {messages.map((message, index) => {
                    const mine = message.sender === me?.id;
                    const previous = messages[index - 1];
                    const next = messages[index + 1];
                    const day = formatDayLabel(message.createdAt);
                    const newDay = !previous || formatDayLabel(previous.createdAt) !== day;
                    const lastOfRun = !next || next.sender !== message.sender || new Date(next.createdAt).getTime() - new Date(message.createdAt).getTime() > TOGETHER_MS;
                    return (
                      <Fragment key={message._id}>
                        {newDay && <div className={chat.dayMark}>{day}</div>}
                        <div className={cn(chat.msg, mine && chat.msgMine)}>
                          <div className={cn(chat.bubble, message.failed && chat.bubbleFailed)}>{message.content}</div>
                          {message.failed ? (
                            <span className={chat.msgNote}>Not sent. {message.failed}</span>
                          ) : (
                            lastOfRun && <time className={chat.msgTime} dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                          )}
                        </div>
                      </Fragment>
                    );
                  })}
                </>
              )}
            </div>

            <form
              className={chat.composer}
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <textarea
                className={chat.composerInput}
                rows={1}
                value={draft}
                maxLength={2000}
                placeholder="Write a message"
                aria-label="Message"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
              <Button type="submit" icon={<Send size={16} />} disabled={!draft.trim() || !peer}>
                Send
              </Button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
