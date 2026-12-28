'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Ban, Flag, Heart, MessageCircle, Trash2 } from 'lucide-react';
import { hostnameOf, pluralise, timeAgo } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import Menu from '@campus/ui/Menu';
import { useBlock } from '@campus/ui/security/useBlock';
import { Avatar, Banner, Chip } from '@campus/ui/Display';
import { Input, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useDraft } from '@campus/ui/client/useDraft';
import type { FeedPost } from '@/lib/feed/service';
import styles from '@/app/(app)/app.module.css';
import ShowMore from '@campus/ui/ShowMore';

function Name({ author }: { author: FeedPost['author'] }) {
  return author.hasPage ? <Link href={`/people/${author.id}`} className={styles.personName}>{author.name}</Link> : <span className={styles.personName}>{author.name}</span>;
}

export default function Post({ post, onChange, onRemoved }: { post: FeedPost; onChange: (post: FeedPost) => void; onRemoved: (id: string) => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { block, dialog: blockDialog } = useBlock(() => onRemoved(post.id));
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useDraft(`comment:${post.id}`);
  const [reporting, setReporting] = useState(false);
  const path = `/api/feed/${post.id}`;

  const like = useButtonAction(async () => onChange(await api.patch<FeedPost>(path, { action: 'like', liked: !post.liked })));
  const send = useAction(async () => {
    onChange(await api.patch<FeedPost>(path, { action: 'reply', text: reply }));
    setReply('');
  });
  const unsend = useButtonAction(async (replyId: string) => onChange(await api.patch<FeedPost>(path, { action: 'remove_reply', replyId })));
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
          <Avatar name={post.author.name} image={post.author.image} seed={post.author.id || post.author.name} size={38} />
          <div className={styles.bylineText}>
            <Name author={post.author} />
            <span>{post.author.batch} · <time dateTime={String(post.at)}>{timeAgo(post.at)}</time></span>
          </div>
        </div>
        <div className="row gap-1">
          <Chip outline>{post.audience}</Chip>
          <Menu
            label="More for this post"
            items={[
              ...(post.canRemove ? [{ label: 'Delete', icon: <Trash2 size={15} />, danger: true, onSelect: () => void remove() }] : []),
              ...(!post.mine && !post.official
                ? [
                    { label: 'Report', icon: <Flag size={15} />, onSelect: () => setReporting(true) },
                    { label: `Block ${post.author.name}`, icon: <Ban size={15} />, onSelect: () => void block(post.author) },
                  ]
                : []),
            ]}
          />
        </div>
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
      </div>

      {open && (
        <div className={styles.replies}>
          <ShowMore when={post.replyCount > post.replies.length} label={`Show all ${post.replyCount} replies`} onMore={async () => onChange(await api.get<FeedPost>(path))} />
          {post.replies.map((entry) => (
            <div key={entry.id} className={styles.reply}>
              <Avatar name={entry.author.name} image={entry.author.image} seed={entry.author.id} size={28} />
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
      {blockDialog}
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
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={send.pending} disabled={reason.trim().length < 3} onClick={() => send.run()}>Send report</Button></>}
    >
      {send.error && <Banner variant="danger">{send.error}</Banner>}
      <Textarea label="What is wrong with it?" rows={3} maxLength={300} showCount value={reason} onChange={(event) => setReason(event.target.value)} />
    </Dialog>
  );
}
