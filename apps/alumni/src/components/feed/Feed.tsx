'use client';

import { useState } from 'react';
import { Newspaper } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { EmptyState } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useViewer } from '@/lib/client/viewer';
import type { FeedPost } from '@/lib/feed/service';
import styles from '@/app/(app)/app.module.css';
import { ComingUp } from '../events/Events';
import Batchmates from './Batchmates';
import Composer from './Composer';
import Post from './Post';

export interface Choice {
  value: string;
  label: string;
}
interface FeedPage {
  posts: FeedPost[];
  hasMore: boolean;
  choices?: { reads: Choice[]; writes: Choice[] };
}

export default function Feed() {
  const viewer = useViewer();
  const [audience, setAudience] = useState('');
  // Kept when the filter changes, so the filter itself does not disappear while posts load.
  const [choices, setChoices] = useState<FeedPage['choices']>();
  const { data, error, mutate } = useApiQuery<FeedPage>('/api/feed', { audience });
  if (data?.choices && data.choices !== choices) setChoices(data.choices);

  const more = useButtonAction(async () => {
    const next = await api.get<FeedPage>('/api/feed', { audience, before: String(data!.posts.at(-1)!.at) });
    mutate((page) => ({ ...page, posts: [...page.posts, ...next.posts], hasMore: next.hasMore }));
  });
  const replace = (post: FeedPost) => mutate((page) => ({ ...page, posts: page.posts.map((entry) => (entry.id === post.id ? post : entry)) }));
  const remove = (id: string) => mutate((page) => ({ ...page, posts: page.posts.filter((entry) => entry.id !== id) }));

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>Hello, {viewer.name.split(' ')[0]}</h1>
          <p>News from {viewer.college}, your batch and your chapters.</p>
        </div>
      </div>
      <div className={styles.feed}>
        <div className={styles.stack}>
          {choices && (
            <Composer choices={choices.writes} onPosted={(post) => { if (!audience) mutate((page) => ({ ...page, posts: [post, ...page.posts] })); else setAudience(''); }} />
          )}
          {choices && choices.reads.length > 1 && (
            <div className={styles.fits}><Select
              aria-label="Show posts for"
              value={audience}
              onChange={(event) => setAudience(event.target.value)}
              options={[{ value: '', label: 'All posts' }, ...choices.reads.map(({ value, label }) => ({ value, label: value === 'college' ? 'Whole college' : label }))]}
            /></div>
          )}
          <LoadProblem error={error} />
          {!data && !error && [0, 1].map((row) => <div key={row} className="skeleton" style={{ height: 150 }} />)}
          {data?.posts.length === 0 && (
            <EmptyState art={<Newspaper size={28} />} title="Nothing here yet" body="Be the first. Say where you are and what you are up to." />
          )}
          {data?.posts.map((post) => <Post key={post.id} post={post} onChange={replace} onRemoved={remove} />)}
          {data?.hasMore && <Button variant="secondary" onClick={() => more.run()} loading={more.pending}>Show older posts</Button>}
        </div>
        <div className={`${styles.stack} ${styles.feedAside}`}><ComingUp /><Batchmates /></div>
      </div>
    </>
  );
}
