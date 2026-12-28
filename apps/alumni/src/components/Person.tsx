'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, UserX } from 'lucide-react';
import { HELP_TOPICS } from '@campus/core/alumni/topics';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Avatar, Banner, Chip, EmptyState } from '@campus/ui/Display';
import BlockPerson from '@campus/ui/security/BlockPerson';
import HelpBadge from '@campus/ui/help/HelpBadge';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { PersonPage } from '@/lib/people/directory';
import styles from '@/app/(app)/app.module.css';

export default function PersonView({ id }: { id: string }) {
  const { data: person, loading, error } = useApiQuery<PersonPage>(`/api/people/${id}`);
  const router = useRouter();
  const back = (
    <Link href="/directory" className="row gap-2 muted" style={{ fontSize: 'var(--t-sm)', width: 'fit-content' }}><ArrowLeft size={15} /> Directory</Link>
  );
  if (error && loading) return <LoadProblem error={error} />;
  if (error) return <div className={styles.narrow}>{back}<EmptyState art={<UserX size={28} />} title="Not here" body={error} /></div>;
  if (!person) return <div className="skeleton" style={{ height: 320, maxWidth: 680 }} />;

  const facts: Array<[string, React.ReactNode]> = [
    ['Work', [person.jobTitle, person.employer].filter(Boolean).join(', ')],
    ['Industry', person.industry],
    ['City', person.city],
    ['Department', person.department],
    ['Email', person.email && <a href={`mailto:${person.email}`}>{person.email}</a>],
    ['Phone', person.phone && <a href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}>{person.phone}</a>],
  ];
  const shown = facts.filter(([, value]) => value);

  return (
    <div className={styles.narrow}>
      {back}
      {person.isMe && (
        <Banner variant="info" action={<ButtonLink href="/me" size="sm" variant="secondary">Edit</ButtonLink>}>
          {person.listed ? 'This is you. Others may see less, depending on what you chose.' : 'This is you. You are not in the directory, so nobody else can open this page.'}
        </Banner>
      )}
      <article className={styles.card}>
        <div className={styles.byline}>
          <Avatar name={person.name} image={person.image} seed={person.id} size={60} />
          <div className={styles.bylineText}>
            <h1 style={{ fontSize: 'var(--t-xl)', color: 'var(--text)' }}>{person.name}</h1>
            <span>{[person.programme, `class of ${person.gradYear}`].filter(Boolean).join(', ')}</span>
          </div>
        </div>
        <HelpBadge help={person.help} words />
        {person.about && <p className={styles.postText}>{person.about}</p>}
        {shown.length > 0 && <dl className={styles.facts}>{shown.map(([label, value]) => [<dt key={`${label}-t`}>{label}</dt>, <dd key={`${label}-d`}>{value}</dd>])}</dl>}
        <Tags title="Happy to help with" items={(person.helpWith ?? []).map((topic) => HELP_TOPICS[topic])} tone="teal" />
        <Tags title="Knows about" items={person.skills ?? []} />
        <Tags title="Chapters" items={person.chapters.map((chapter) => chapter.name)} />
        {!person.isMe && <div><BlockPerson person={person} onBlocked={() => router.replace('/directory')} /></div>}
      </article>
    </div>
  );
}

function Tags({ title, items, tone }: { title: string; items: string[]; tone?: 'teal' }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h2 className={styles.hint} style={{ marginBottom: 'var(--s-2)', fontWeight: 560 }}>{title}</h2>
      <div className="row gap-2 wrap">{items.map((item) => <Chip key={item} tone={tone}>{item}</Chip>)}</div>
    </div>
  );
}
