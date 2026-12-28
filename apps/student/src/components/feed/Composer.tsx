'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { MAX_POST_LENGTH, POST_CATEGORIES, POST_CATEGORY_META, type PostCategory } from '@campus/core/constants';
import type { PostAudience } from '@campus/core/models/Post';
import { cn } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Avatar } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useDraft } from '@campus/ui/client/useDraft';
import { useMe } from '@/lib/client/me';
import { usePortal } from '@/lib/client/portal';
import type { FeedPost } from './types';
import styles from './feed.module.css';

/** One line until someone means to write. Then it says who will read it before anything is sent. */
export default function Composer({ open, onPosted }: { open: boolean; onPosted: (post: FeedPost) => void }) {
  const { me } = useMe();
  const portal = usePortal();
  const [content, setContent] = useDraft('post');
  // Something half-written is picked up where it was left.
  const [writing, setWriting] = useState(content !== '');
  const [category, setCategory] = useState<PostCategory>('general');
  const [audience, setAudience] = useState<PostAudience>(open ? 'everyone' : 'campus');
  const left = MAX_POST_LENGTH - content.length;
  const here = me?.campus ?? 'your college';
  // Where everyone studies one field, that field is the college.
  const mixed = (me?.portals.length ?? 0) > 1;
  const audiences = [
    ...(open ? [{ value: 'everyone', label: 'Everyone' }] : []),
    { value: 'campus', label: open ? 'My college' : 'Everyone here' },
    ...(mixed ? [{ value: 'portal', label: `${portal.short} here` }] : []),
  ];

  const post = useAction(async () => {
    const { post: made } = await api.post<{ post: FeedPost }>('/api/feed', { content: content.trim(), category, audience, links: [] });
    setContent('');
    setCategory('general');
    setWriting(false);
    onPosted(made);
  });

  const readers = {
    everyone: 'Students at every college can read this, with your name, course and college.',
    campus: `Only people at ${here} can read this${mixed ? ', whatever they study' : ''}.`,
    portal: `Only people in ${portal.name} at ${here} can read this.`,
  }[audience];

  return (
    <div className={cn(styles.composer, writing && styles.composerOpen)}>
      <div className={styles.composerRow}>
        <Avatar name={me?.name ?? '?'} image={me?.image} seed={me?.id} size={38} />
        <textarea
          className={styles.composerInput}
          placeholder="Ask something, share something, or admit you have no idea either."
          value={content}
          onFocus={() => setWriting(true)}
          onChange={(event) => setContent(event.target.value)}
          rows={writing ? Math.min(10, Math.max(3, content.split('\n').length + Math.floor(content.length / 70))) : 1}
          maxLength={MAX_POST_LENGTH + 200}
          aria-label="Write a post"
        />
      </div>
      {writing && (
        <>
          <div className={styles.composerFoot}>
            <Select aria-label="Post category" value={category} onChange={(event) => setCategory(event.target.value as PostCategory)} options={POST_CATEGORIES.map((value) => ({ value, label: POST_CATEGORY_META[value].label }))} />
            {audiences.length > 1 && <Select aria-label="Who can read it" value={audience} onChange={(event) => setAudience(event.target.value as PostAudience)} options={audiences} />}
            <div className={styles.composerSend}>
              {left < 200 && <span className="dim tnum" style={{ fontSize: 'var(--t-xs)', color: left < 0 ? 'var(--danger)' : undefined }}>{left}</span>}
              {!content && <Button size="sm" variant="ghost" onClick={() => setWriting(false)}>Cancel</Button>}
              <Button size="sm" icon={<Send size={14} />} onClick={() => post.run()} loading={post.pending} disabled={!content.trim() || left < 0}>Post</Button>
            </div>
          </div>
          <p className={styles.readers}>{readers}{portal.careful && ` ${portal.careful}`}</p>
          {post.error && <p role="alert" className={styles.problem}>{post.error}</p>}
        </>
      )}
    </div>
  );
}
