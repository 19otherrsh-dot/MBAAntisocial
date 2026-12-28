'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessagesSquare } from 'lucide-react';
import { POST_CATEGORIES, POST_CATEGORY_META, type PostCategory, type ReactionKind } from '@campus/core/constants';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner, EmptyState, Segmented } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import ShowMore from '@campus/ui/ShowMore';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import Composer from '@/components/feed/Composer';
import PostCard from '@/components/feed/PostCard';
import ReportDialog from '@/components/feed/ReportDialog';
import type { FeedPost, ReportTarget } from '@/components/feed/types';
import styles from '@/components/feed/feed.module.css';
import { useMe } from '@/lib/client/me';
import { usePortal } from '@/lib/client/portal';
import type { Scope } from '@/lib/feed/access';
import page from '../app.module.css';

interface FeedPage {
  posts: FeedPost[];
  more: boolean;
  /** Whether other colleges are in it. */
  open: boolean;
}

export default function FeedRoute() {
  return <Suspense fallback={<Loading />}><Feed /></Suspense>;
}

const Loading = () => <div className={styles.column}>{[132, 180, 150].map((height) => <div key={height} className="skeleton" style={{ height }} />)}</div>;

function Feed() {
  const { me } = useMe();
  const portal = usePortal();
  const toast = useToast();
  const router = useRouter();
  const linked = useSearchParams().get('post');
  const { confirm, dialog } = useConfirm();
  const [scope, setScope] = useState<Scope>('all');
  const [category, setCategory] = useState<PostCategory | 'all'>('all');
  const [reporting, setReporting] = useState<ReportTarget | null>(null);

  const query = useMemo(() => ({ category, scope }), [category, scope]);
  const { data, loading, error, refetch, mutate } = useApiQuery<FeedPage>('/api/feed', query);
  const one = useApiQuery<{ post: FeedPost }>(linked ? `/api/feed/${linked}` : null);
  const open = data?.open ?? false;

  /** Wherever the post is on the page: in the list, or by itself at the top. */
  const change = (id: string, to: (post: FeedPost) => FeedPost) => {
    mutate((feed) => ({ ...feed, posts: feed.posts.map((post) => (post._id === id ? to(post) : post)) }));
    one.mutate(({ post }) => ({ post: post._id === id ? to(post) : post }));
  };
  const failed = (title: string, caught: unknown) => toast.error(title, caught instanceof Error ? caught.message : undefined);

  const react = async (post: FeedPost, kind: ReactionKind) => {
    const on = !post.myReactions[kind];
    const set = (now: FeedPost, active: boolean, count: number): FeedPost => ({ ...now, myReactions: { ...now.myReactions, [kind]: active }, reactions: { ...now.reactions, [kind]: count } });
    change(post._id, (now) => set(now, on, post.reactions[kind] + (on ? 1 : -1)));
    try {
      const { active, count } = await api.patch<{ active: boolean; count: number }>('/api/feed', { action: 'react', postId: post._id, reaction: kind });
      change(post._id, (now) => set(now, active, count));
    } catch (caught) {
      change(post._id, (now) => set(now, !on, post.reactions[kind]));
      failed('That did not go through', caught);
    }
  };

  const remove = async (post: FeedPost) => {
    if (!(await confirm({ title: 'Delete this post?', body: 'It disappears for everyone, replies included.', confirmLabel: 'Delete', destructive: true }))) return;
    try {
      await api.patch('/api/feed', { action: 'delete', postId: post._id });
      mutate((feed) => ({ ...feed, posts: feed.posts.filter((row) => row._id !== post._id) }));
      if (linked === post._id) router.replace('/feed');
      toast.success('Deleted');
    } catch (caught) {
      failed('Could not delete', caught);
    }
  };

  const card = (post: FeedPost, opened = false) => (
    <PostCard key={post._id} post={post} opened={opened} onReact={react} onChange={change} onDelete={remove} onReport={setReporting} onBlocked={refetch} />
  );

  return (
    <div className={styles.column}>
      <div className={page.pageHead}>
        <div>
          <h2 className={page.pageTitle}>Feed</h2>
          <p className={page.pageSubtitle}>{!data ? ' ' : open ? 'Every field and every college, newest first.' : `Everyone at ${me?.campus ?? 'your college'}, newest first.`}</p>
        </div>
      </div>

      {linked && (
        <section className={styles.linked} aria-label="The post you followed">
          {one.data ? card(one.data.post, true) : one.error ? <Banner variant="warning">{one.error}</Banner> : <div className="skeleton" style={{ height: 180 }} />}
          <Button size="sm" variant="ghost" onClick={() => router.replace('/feed')}>Show the whole feed</Button>
        </section>
      )}

      {/* Drawn once it is known who would read it. */}
      {data ? <Composer key={String(open)} open={open} onPosted={(post) => mutate((feed) => ({ ...feed, posts: [post, ...feed.posts] }))} /> : !error && <div className="skeleton" style={{ height: 72 }} />}

      <div className={styles.filters}>
        {/* A college with one field and a feed of its own has only the one lot of posts. */}
        {(open || (me && me.portals.length > 1)) && (
          <Segmented
            ariaLabel="Whose posts" value={scope} onChange={setScope}
            options={[
              { value: 'all', label: 'Everyone' },
              // Without other colleges in it, everyone is the college.
              ...(open ? [{ value: 'college' as const, label: 'My college' }] : []),
              { value: 'portal', label: portal.short },
            ]}
          />
        )}
        <Select
          aria-label="What kind of post" value={category} onChange={(event) => setCategory(event.target.value as PostCategory | 'all')}
          options={[{ value: 'all', label: 'Everything' }, ...POST_CATEGORIES.map((value) => ({ value, label: POST_CATEGORY_META[value].label }))]}
        />
      </div>

      <LoadProblem error={error} />
      {loading ? (
        <Loading />
      ) : data && data.posts.length === 0 ? (
        <EmptyState art={<MessagesSquare size={40} strokeWidth={1.4} />} title="Nothing here yet" body="Ask the question everyone else is also too embarrassed to ask. That is what this is for." />
      ) : (
        <div className={styles.list}>{data?.posts.filter(({ _id }) => _id !== linked).map((post) => card(post))}</div>
      )}
      <ShowMore
        when={data?.more ?? false} label="Show older posts"
        onMore={async () => {
          const older = await api.get<FeedPage>('/api/feed', { ...query, before: data!.posts.at(-1)!.createdAt });
          mutate((feed) => ({ ...older, posts: [...feed.posts, ...older.posts] }));
        }}
      />

      {reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} onDone={() => { setReporting(null); toast.success('Reported', 'A moderator will take a look.'); }} />}
      {dialog}
    </div>
  );
}
