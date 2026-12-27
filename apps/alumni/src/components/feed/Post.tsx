'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Flag, Heart, MessageCircle, Trash2 } from 'lucide-react';
import { hostnameOf, pluralise, timeAgo } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import BlockPerson from '@campus/ui/security/BlockPerson';
import { Avatar, Banner, Chip } from '@campus/ui/Display';
import { Input, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import type { FeedPost } from '@/lib/feed/service';
import styles from '@/app/(app)/app.module.css';
import ShowMore from '@campus/ui/ShowMore';

function Name({ author }: { author: FeedPost['author'] }) {
  return author.hasPage ? <Link href={`/people/${author.id}`} className={styles.personName}>{author.name}</Link> : <span className={styles.personName}>{author.name}</span>;
}

export default function Post({ post, onChange, onRemoved }: { post: FeedPost; onChange: (post: FeedPost) => void; onRemoved: (id: string) => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState('');
  const [reporting, setReporting] = useState(false);
  const path = `/api/feed/${post.id}`;

  const like = useAction(async () => onChange(await api.patch<FeedPost>(path, { action: 'like', liked: !post.liked })));
  const send = useAction(async () => {
    onChange(await api.patch<FeedPost>(path, { action: 'reply', text: reply }));
    setReply('');
  });
  const unsend = useAction(async (replyId: string) => onChange(await api.patch<FeedPost>(path, { action: 'remove_reply', replyId })));
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this post?', body: 'Its replies go with it.', confirmLabel: 'Delete', destructive: true }))) return;
    try {
      await api.delete(path);
      onRemoved(post.id);
    } catch {
      toast.error('Could not delete it', 'Try again in a moment.');
    }
  };

  return (
    <article className={styles.post} aria-label={`Post by ${post.author.name}`}>
      <div className={styles.cardHead}>
        <div className={styles.byline}>
          <Avatar name={post.author.name} size={38} />
          <div className={styles.bylineText}>
            <Name author={post.author} />
            <span>{post.author.batch} · <time dateTime={String(post.at)}>{timeAgo(post.at)}</time></span>
          </div>
        </div>
        <Chip outline>{post.audience}</Chip>
      </div>
      <p className={styles.postText}>{post.text}</p>
      {post.link && <a className={styles.postLink} href={post.link} target="_blank" rel="noopener noreferrer nofollow">{hostnameOf(post.link)}</a>}
      <div className="row gap-1 wrap">
        <Button size="sm" variant="ghost" aria-pressed={post.liked} disabled={like.pending} icon={<Heart size={15} fill={post.liked ? 'currentColor' : 'none'} />} onClick={() => like.run()}>
          {post.likes ? pluralise(post.likes, 'like') : 'Like'}
        </Button>
        <Button size="sm" variant="ghost" aria-expanded={open} icon={<MessageCircle size={15} />} onClick={() => setOpen(!open)}>
          {post.replyCount ? pluralise(post.replyCount, 'reply', 'replies') : 'Reply'}
        </Button>
        {post.canRemove && <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={remove}>Delete</Button>}
        {!post.mine && !post.official && <Button size="sm" variant="ghost" icon={<Flag size={15} />} onClick={() => setReporting(true)}>Report</Button>}
        {!post.mine && !post.official && <BlockPerson person={post.author} onBlocked={() => onRemoved(post.id)} />}
      </div>

      {open && (
        <div className={styles.replies}>
          <ShowMore when={post.replyCount > post.replies.length} label={`Show all ${post.replyCount} replies`} onMore={async () => onChange(await api.get<FeedPost>(path))} />
          {post.replies.map((entry) => (
            <div key={entry.id} className={styles.reply}>
              <Avatar name={entry.author.name} size={28} />
              <div className="grow" style={{ minWidth: 0 }}>
                <Name author={entry.author} /> <span className="dim">{entry.author.batch} · {timeAgo(entry.at)}</span>
                <p className={styles.postText}>{entry.text}</p>
              </div>
              {entry.mine && <Button size="sm" variant="ghost" aria-label="Delete your reply" icon={<Trash2 size={14} />} disabled={unsend.pending} onClick={() => unsend.run(entry.id)} />}
            </div>
          ))}
          <form className={styles.replyRow} onSubmit={(event) => { event.preventDefault(); void send.run(); }}>
            <Input aria-label="Write a reply" placeholder="Write a reply" maxLength={800} value={reply} onChange={(event) => setReply(event.target.value)} error={send.error ?? undefined} />
            <Button type="submit" variant="secondary" loading={send.pending} disabled={!reply.trim()}>Reply</Button>
          </form>
        </div>
      )}
      {reporting && <Report path={path} onClose={() => setReporting(false)} />}
      {dialog}
    </article>
  );
}

function Report({ path, onClose }: { path: string; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const send = useAction(async () => {
    await api.patch(path, { action: 'report', reason });
    toast.success('Reported', 'The alumni office will look at it.');
    onClose();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Report this post"
      description="The alumni office will see the post and what you write, but not who sent it."
      footer={<><Button variant="ghost" onClick={onClose}>Never mind</Button><Button loading={send.pending} disabled={reason.trim().length < 3} onClick={() => send.run()}>Send report</Button></>}
    >
      {send.error && <Banner variant="danger">{send.error}</Banner>}
      <Textarea label="What is wrong with it?" rows={3} maxLength={300} showCount value={reason} onChange={(event) => setReason(event.target.value)} />
    </Dialog>
  );
}
