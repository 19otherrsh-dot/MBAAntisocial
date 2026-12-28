'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { ReportedPost } from '@/lib/feed/service';
import styles from '@/app/(app)/app.module.css';
import Head from './Head';

export default function Reports() {
  const toast = useToast();
  const { data, error, mutate } = useApiQuery<{ posts: ReportedPost[] }>('/api/office/posts');
  const [busy, setBusy] = useState('');
  const decide = async (id: string, keep: boolean) => {
    setBusy(id);
    try {
      await api.post('/api/office/posts', { id, keep });
      mutate(({ posts }) => ({ posts: posts.filter((post) => post.id !== id) }));
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <Head title="Reported posts" body="After three reports a post is hidden until you decide. Members are not told who reported what." />
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data?.posts.length === 0 && <EmptyState art={<ShieldCheck size={28} />} title="Nothing reported" />}
      <div className={styles.stack}>
        {data?.posts.map((post) => (
          <article key={post.id} className={styles.card} aria-label={`Post by ${post.author}`}>
            <div className={styles.cardHead}>
              <p className={styles.hint}><strong>{post.author}</strong> to {post.audience}, {timeAgo(post.at)}</p>
              {post.hidden && <Chip tone="amber">Hidden for now</Chip>}
            </div>
            <p className={styles.postText}>{post.text}</p>
            {/* Not a link: it may be the reason for the report. */}
            {post.link && <p className={styles.link}>{post.link}</p>}
            {post.replies.length > 0 && <div className={styles.replies}>{post.replies.map((reply) => <p key={reply.id} className={styles.hint}><strong>{reply.author}:</strong> {reply.text}</p>)}</div>}
            <Banner variant="warning" title="Reported because">{post.reports.map((report) => <div key={String(report.at)}>{report.reason}</div>)}</Banner>
            <div className="row gap-2 wrap">
              <Button variant="danger" disabled={busy === post.id} onClick={() => decide(post.id, false)}>Hide it</Button>
              <Button variant="secondary" disabled={busy === post.id} onClick={() => decide(post.id, true)}>Keep it</Button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
