'use client';

import { useState } from 'react';
import { Ban, CheckCircle2, Flag, Link2, MessageCircle, Trash2 } from 'lucide-react';
import { POST_CATEGORY_META, REACTION_KINDS, REACTION_META, type ReactionKind } from '@campus/core/constants';
import { portalOf } from '@campus/core/portals';
import { cn, hostnameOf, timeAgo } from '@campus/core/utils';
import { Avatar, Chip } from '@campus/ui/Display';
import Menu from '@campus/ui/Menu';
import { useBlock } from '@campus/ui/security/useBlock';
import Replies, { ReplyLine } from './Replies';
import { byline, type FeedPost, type ReportTarget } from './types';
import styles from './feed.module.css';

interface PostCardProps {
  post: FeedPost;
  /** With its replies open, for someone who followed a link to it. */
  opened?: boolean;
  onReact: (post: FeedPost, kind: ReactionKind) => void;
  onChange: (id: string, change: (post: FeedPost) => FeedPost) => void;
  onDelete: (post: FeedPost) => void;
  onReport: (target: ReportTarget) => void;
  onBlocked: () => void;
}

export default function PostCard({ post, opened = false, onReact, onChange, onDelete, onReport, onBlocked }: PostCardProps) {
  const [open, setOpen] = useState(opened);
  const { block, dialog } = useBlock(onBlocked);
  const { author, answer } = post;
  const meta = POST_CATEGORY_META[post.category];
  const others = post.commentCount - (answer ? 1 : 0);
  return (
    <article className={styles.post} aria-label={`Post by ${author?.name ?? 'someone who has left'}`}>
      <div className={styles.head}>
        <Avatar name={author?.name ?? '?'} image={author?.image} seed={author?._id} size={40} />
        <div className={styles.who}>
          <span className={styles.name}>{author?.name ?? 'Someone who has left'}{author?.senior && <Chip tone="violet">Senior</Chip>}</span>
          <span className={styles.time}>{[byline(author), timeAgo(post.createdAt).replaceAll(' ', '\u00a0'), post.audience === 'portal' && `${portalOf(post.portal).short} only`].filter(Boolean).join(' · ')}</span>
        </div>
        <div className={styles.marks}>
          {(post.resolvedAt || answer) && <Chip tone="teal" icon={<CheckCircle2 size={11} />}>Answered</Chip>}
          {post.category !== 'general' && <Chip tone={meta.tone}>{meta.label}</Chip>}
        </div>
        <Menu
          label="More for this post"
          items={
            post.isOwn
              ? [{ label: 'Delete post', icon: <Trash2 size={15} />, danger: true, onSelect: () => onDelete(post) }]
              : [
                  { label: 'Report post', icon: <Flag size={15} />, onSelect: () => onReport({ type: 'post', id: post._id }) },
                  ...(author ? [{ label: `Block ${author.name}`, icon: <Ban size={15} />, onSelect: () => void block({ id: author._id, name: author.name }) }] : []),
                ]
          }
        />
      </div>

      <p className={styles.body}>{post.content}</p>
      {post.links.length > 0 && (
        <div className={styles.links}>
          {post.links.map((link) => <a key={link} href={link} target="_blank" rel="noopener noreferrer nofollow" className={styles.link}><Link2 size={14} /> {hostnameOf(link)}</a>)}
        </div>
      )}
      {answer && !open && <ReplyLine reply={answer} />}

      <div className={styles.bar}>
        {REACTION_KINDS.map((kind) => (
          <button key={kind} className={cn(styles.reaction, post.myReactions[kind] && styles.reactionOn)} onClick={() => onReact(post, kind)} aria-pressed={post.myReactions[kind]}>
            {REACTION_META[kind].label}{post.reactions[kind] > 0 && <span className="tnum">{post.reactions[kind]}</span>}
          </button>
        ))}
        <button className={cn(styles.reaction, styles.talk)} onClick={() => setOpen(!open)} aria-expanded={open}>
          <MessageCircle size={14} aria-hidden />
          {open ? 'Hide replies' : others > 0 ? (answer ? `${others} more` : `${others} ${others === 1 ? 'reply' : 'replies'}`) : 'Reply'}
        </button>
      </div>

      {open && <Replies post={post} onChange={(change) => onChange(post._id, change)} onReport={onReport} />}
      {dialog}
    </article>
  );
}
