'use client';

import { useState } from 'react';
import { Link2 } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Switch, Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useDraft } from '@campus/ui/client/useDraft';
import { useViewer } from '@/lib/client/viewer';
import type { FeedPost } from '@/lib/feed/service';
import styles from '@/app/(app)/app.module.css';
import type { Choice } from './Feed';

const MAX = 3000;
const ONE_LINE = { minHeight: 0, height: 40, padding: '8px var(--s-3)', resize: 'none', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' } as const;

/** One line until someone means to write, so that the news is what the page opens on. */
export default function Composer({ choices, onPosted }: { choices: Choice[]; onPosted: (post: FeedPost) => void }) {
  const viewer = useViewer();
  const [text, setText] = useDraft('news');
  // Something half-written is picked up where it was left.
  const [writing, setWriting] = useState(text !== '');
  const [link, setLink] = useState('');
  const [linking, setLinking] = useState(false);
  const [audience, setAudience] = useState('college');
  const [official, setOfficial] = useState(viewer.isOffice && !viewer.isAlum);

  const post = useAction(async () => {
    const created = await api.post<FeedPost>('/api/feed', { text, link: linking ? link : '', audience, official });
    setText('');
    setLink('');
    setLinking(false);
    setWriting(false);
    onPosted(created);
  });

  return (
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); void post.run(); }}>
      {post.error && Object.keys(post.fieldErrors).length === 0 && <Banner variant="danger">{post.error}</Banner>}
      <Textarea
        label="Share something" placeholder="A job opening, a city you have moved to, someone you are looking for"
        rows={writing ? 4 : 1} style={writing ? undefined : ONE_LINE} onFocus={() => setWriting(true)}
        maxLength={MAX} showCount={text.length > MAX - 300} value={text} onChange={(event) => setText(event.target.value)} error={post.fieldErrors.text}
      />
      {writing && linking && <Input label="Link" type="url" placeholder="https://" value={link} onChange={(event) => setLink(event.target.value)} error={post.fieldErrors.link} />}
      {writing && <div className="row gap-3 wrap" style={{ alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 240px' }}>
          <Select label="Who can see it" value={audience} onChange={(event) => setAudience(event.target.value)} options={choices.map(({ value, label }) => ({ value, label: value === 'college' ? 'Everyone in the college' : label }))} />
        </div>
        {!linking && <Button variant="ghost" icon={<Link2 size={16} />} onClick={() => setLinking(true)}>Add a link</Button>}
        {!text && <Button variant="ghost" onClick={() => setWriting(false)}>Cancel</Button>}
        <Button type="submit" loading={post.pending} disabled={!text.trim() || text.length > MAX}>Post</Button>
      </div>}
      {writing && viewer.isOffice && <Switch checked={official} onChange={setOfficial} label={`Post as ${viewer.college}`} hint="Your own name is not shown." />}
    </form>
  );
}
