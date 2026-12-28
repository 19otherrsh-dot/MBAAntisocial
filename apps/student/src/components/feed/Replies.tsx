'use client';

import { CheckCircle2, Send } from 'lucide-react';
import { MAX_COMMENT_LENGTH } from '@campus/core/constants';
import { cn, timeAgo } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Avatar } from '@campus/ui/Display';
import ShowMore from '@campus/ui/ShowMore';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useDraft } from '@campus/ui/client/useDraft';
import { useMe } from '@/lib/client/me';
import { byline, type FeedPost, type Reply, type ReportTarget } from './types';
import styles from './feed.module.css';

interface Page {
  replies: Reply[];
  more: boolean;
}

export function ReplyLine({ reply, children }: { reply: Reply; children?: React.ReactNode }) {
  return (
    <div className={styles.reply}>
      <Avatar name={reply.author?.name ?? '?'} image={reply.author?.image} seed={reply.author?._id} size={28} />
      <div className={cn(styles.bubble, reply.markedUseful && styles.bubbleUseful)}>
        <div className={styles.replyName}>{reply.author?.name ?? 'Someone who has left'} <span className={styles.replyByline}>{byline(reply.author)}</span></div>
        <p className={styles.replyText}>{reply.content}</p>
        <div className={styles.replyFoot}>
          <span className={styles.time}>{timeAgo(reply.createdAt)}</span>
          {reply.markedUseful && <span className={styles.helped}><CheckCircle2 size={12} aria-hidden /> This helped</span>}
          {children}
        </div>
      </div>
    </div>
  );
}

/** The conversation under a post, asked for when it is opened. */
export default function Replies({ post, onChange, onReport }: { post: FeedPost; onChange: (change: (post: FeedPost) => FeedPost) => void; onReport: (target: ReportTarget) => void }) {
  const { me } = useMe();
  const path = `/api/feed/${post._id}/replies`;
  const { data, error, mutate } = useApiQuery<Page>(path);
  const [draft, setDraft] = useDraft(`reply:${post._id}`);

  const send = useAction(async () => {
    const { reply } = await api.patch<{ reply: Reply }>('/api/feed', { action: 'comment', postId: post._id, content: draft.trim() });
    mutate((page) => ({ ...page, replies: [...page.replies, reply] }));
    onChange((now) => ({ ...now, commentCount: now.commentCount + 1 }));
    setDraft('');
  });
  const mark = useAction(async (reply: Reply) => {
    const { markedUseful } = await api.patch<{ markedUseful: boolean }>('/api/feed', { action: 'mark_useful', postId: post._id, commentId: reply._id });
    const marked = { ...reply, markedUseful };
    mutate((page) => ({ ...page, replies: page.replies.map((each) => (each._id === reply._id ? marked : each)) }));
    onChange((now) => ({ ...now, answer: markedUseful ? marked : now.answer?._id === reply._id ? null : now.answer }));
  });

  return (
    <div className={styles.replies}>
      {error && <p role="alert" className={styles.problem}>{error}</p>}
      {!data && !error && Array.from({ length: Math.min(2, post.commentCount) }, (_, i) => <div key={i} className="skeleton" style={{ height: 58 }} />)}
      {data?.replies.map((reply) => (
        <ReplyLine key={reply._id} reply={reply}>
          {post.isOwn && reply.author?._id !== me?.id && <button className={styles.quiet} disabled={mark.pending} onClick={() => mark.run(reply)}>{reply.markedUseful ? 'Unmark' : 'This helped'}</button>}
          {!post.isOwn && reply.author?._id !== me?.id && <button className={styles.quiet} onClick={() => onReport({ type: 'comment', id: reply._id, parent: post._id })}>Report</button>}
        </ReplyLine>
      ))}
      <ShowMore
        when={data?.more ?? false} label="Show more replies"
        onMore={async () => {
          const next = await api.get<Page>(path, { after: data!.replies.at(-1)!.createdAt });
          mutate((page) => ({ replies: [...page.replies, ...next.replies], more: next.more }));
        }}
      />
      {(send.error ?? mark.error) && <p role="alert" className={styles.problem}>{send.error ?? mark.error}</p>}
      <form className={styles.replyForm} onSubmit={(event) => { event.preventDefault(); if (draft.trim()) void send.run(); }}>
        <Avatar name={me?.name ?? '?'} image={me?.image} seed={me?.id} size={28} />
        <input className={styles.replyInput} placeholder="Say something useful" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={MAX_COMMENT_LENGTH} aria-label="Write a reply" />
        <Button size="sm" type="submit" aria-label="Send reply" loading={send.pending} disabled={!draft.trim()} icon={<Send size={14} />} />
      </form>
    </div>
  );
}
