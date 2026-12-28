'use client';

import { useState } from 'react';
import { EyeOff, ShieldCheck, Undo2 } from 'lucide-react';
import { pluralise, timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import Looks from '@campus/ui/moderation/Looks';
import MessageToAuthor from '@campus/ui/moderation/MessageToAuthor';
import { Banner, Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import type { PostDecision, ReportedPost } from '@/lib/feed/reports';
import styles from '@/app/(app)/app.module.css';
import Head from './Head';

const SHOWS = [{ value: 'waiting', label: 'Waiting' }, { value: 'hidden', label: 'Hidden' }] as const;
type Show = (typeof SHOWS)[number]['value'];
const EMPTY: Record<Show, { title: string; body: string }> = {
  waiting: { title: 'No reports waiting', body: 'What members report comes here for you to look at.' },
  hidden: { title: 'Nothing hidden', body: 'What you hide is kept here, so that it can be put back.' },
};

/** What members reported, and what the office has hidden. Nothing is deleted from here. */
export default function Reports() {
  const [show, setShow] = useState<Show>('waiting');
  const { data, error, refetch } = useApiQuery<{ posts: ReportedPost[] }>('/api/office/posts', { show });
  return (
    <>
      <Head title="Reported posts" body="After three reports a post is hidden until you decide. Members are not told who reported what." />
      <div className={styles.stack}>
        <Segmented ariaLabel="Reported posts" value={show} onChange={setShow} options={[...SHOWS]} />
        {show === 'waiting' && <Looks />}
        <LoadProblem error={error} />
        {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
        {data?.posts.length === 0 && <EmptyState art={<ShieldCheck size={28} />} {...EMPTY[show]} />}
        {data?.posts.map((post) => <PostCard key={post.id} post={post} onChanged={refetch} />)}
      </div>
    </>
  );
}

type Change = { decision: PostDecision } | { reply: string; hide: boolean };

function PostCard({ post, onChanged }: { post: ReportedPost; onChanged: () => void }) {
  /** What is about to be hidden: the post, or one reply. */
  const [hiding, setHiding] = useState<{ what: string; body: Change } | null>(null);
  const send = useButtonAction(async (body: Change) => {
    await api.post('/api/office/posts', { id: post.id, ...body });
    onChanged();
  });
  const decided = post.hiddenBy !== null;
  const waiting = post.reports.length > 0 && !decided;
  return (
    <article className={styles.card} aria-label={`Post by ${post.author}`}>
      <div className={styles.cardHead}>
        <p className={styles.hint}><strong>{post.author}</strong> to {post.audience}, {timeAgo(post.at)}</p>
        {decided ? <Chip tone="rose">Hidden by {post.hiddenBy}</Chip> : post.hidden && <Chip tone="amber">Hidden until you decide</Chip>}
      </div>
      <p className={styles.postText}>{post.text}</p>
      {/* Not a link: it may be the reason for the report. */}
      {post.link && <p className={styles.link}>{post.link}</p>}
      {post.replies.length > 0 && (
        <ul className={styles.judged} aria-label="Replies">
          {post.replies.map((reply) => (
            <li key={reply.id}>
              <p className={styles.hint}><strong>{reply.author}:</strong> {reply.text} {reply.hidden && <Chip tone="rose">Hidden</Chip>}</p>
              <Button
                size="sm" variant="ghost" disabled={send.pending}
                icon={reply.hidden ? <Undo2 size={14} /> : <EyeOff size={14} />}
                aria-label={`${reply.hidden ? 'Put back' : 'Hide'} the reply by ${reply.author}`}
                onClick={() => (reply.hidden ? send.run({ reply: reply.id, hide: false }) : setHiding({ what: `the reply by ${reply.author}`, body: { reply: reply.id, hide: true } }))}
              >
                {reply.hidden ? 'Put back' : 'Hide'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {post.reports.length > 0 && (
        <Banner variant={waiting ? 'warning' : 'info'} title={`Reported by ${pluralise(post.reports.length, 'person', 'people')}`}>{post.reports.map((report) => <div key={String(report.at)}>{report.reason}</div>)}</Banner>
      )}
      {(waiting || decided) && (
        <div className="row gap-2 wrap">
          {waiting && <Button variant="danger" disabled={send.pending} onClick={() => setHiding({ what: 'this post', body: { decision: 'hide' } })}>Hide the post</Button>}
          {waiting && <Button variant="secondary" disabled={send.pending} onClick={() => send.run({ decision: 'keep' })}>Keep it</Button>}
          {decided && <Button variant="secondary" icon={<Undo2 size={15} />} disabled={send.pending} onClick={() => send.run({ decision: 'put_back' })}>Put the post back</Button>}
        </div>
      )}
      {hiding && <HideDialog postId={post.id} {...hiding} onClose={() => setHiding(null)} onDone={() => { setHiding(null); onChanged(); }} />}
    </article>
  );
}

function HideDialog({ postId, what, body, onClose, onDone }: { postId: string; what: string; body: Change; onClose: () => void; onDone: () => void }) {
  const [message, setMessage] = useState('');
  const hide = useAction(async () => {
    await api.post('/api/office/posts', { id: postId, ...body, message: message.trim() });
    onDone();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Hide ${what}?`}
      description="Whoever wrote it is told, and can ask for a second look. You can put it back under Hidden."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={hide.pending}>Cancel</Button>
          <Button variant="danger" onClick={() => hide.run()} loading={hide.pending}>Hide it</Button>
        </>
      }
    >
      {hide.error && <Banner variant="danger">{hide.error}</Banner>}
      <MessageToAuthor value={message} onChange={setMessage} />
    </Dialog>
  );
}
