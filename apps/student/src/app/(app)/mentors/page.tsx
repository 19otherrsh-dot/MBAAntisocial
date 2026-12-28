'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MapPin, Search, Star, UsersRound } from 'lucide-react';
import { ROLE_TRACK_META } from '@campus/core/constants';
import type { MentorCard } from '@campus/core/mentoring/find';
import { FORMATS, type Format } from '@campus/core/mentoring/formats';
import type { ProgrammeView } from '@campus/core/mentoring/programmes';
import { formatDate, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Avatar, Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import HelpBadge from '@campus/ui/help/HelpBadge';
import ProgrammeList from '@campus/ui/help/ProgrammeList';
import styles from '../app.module.css';
import own from './mentors.module.css';
import { ChatDialog, ProgrammeDialog } from './AskDialogs';
import { offered, usePortal } from '@/lib/client/portal';

type View = 'find' | 'programmes';
interface Results {
  mentors: MentorCard[];
  total: number;
  hasMore: boolean;
}

export default function MentorsPage() {
  return <Suspense fallback={<div className="skeleton" style={{ height: 320 }} />}><Mentors /></Suspense>;
}

function Mentors() {
  const router = useRouter();
  const view: View = useSearchParams().get('view') === 'programmes' ? 'programmes' : 'find';
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Alumni mentors</h2>
          <p className={styles.pageSubtitle}>People from your college who offered to help. Each decides how many requests they take in a month.</p>
        </div>
      </div>
      <Segmented
        ariaLabel="Mentoring" value={view} onChange={(next) => router.replace(next === 'find' ? '/mentors' : '/mentors?view=programmes', { scroll: false })}
        options={[{ value: 'find', label: 'Find a mentor' }, { value: 'programmes', label: 'My programmes' }]}
      />
      {view === 'find' ? <Find /> : <MyProgrammes onFind={() => router.replace('/mentors', { scroll: false })} />}
    </>
  );
}

function Find() {
  const portal = usePortal();
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({ track: '', city: '', format: '' });
  const [asking, setAsking] = useState<{ mentor: MentorCard; format: Format } | null>(null);
  const query = { q: useDebounced(q.trim()), track: filters.track, format: filters.format, city: useDebounced(filters.city.trim()) };
  const [page, setPage] = useState(1);
  const { data, error, mutate, refetch } = useApiQuery<Results>('/api/mentors', query);
  const more = useButtonAction(async () => {
    const next = await api.get<Results>('/api/mentors', { ...query, page: page + 1 });
    setPage(page + 1);
    mutate((current) => ({ ...next, mentors: [...current.mentors, ...next.mentors] }));
  });
  const set = (field: keyof typeof filters) => (event: { target: { value: string } }) => { setPage(1); setFilters({ ...filters, [field]: event.target.value }); };
  const filtered = Object.values(query).some(Boolean);

  return (
    <>
      {(filtered || data?.mentors.length !== 0) && (
        <div className={own.filters} role="search">
          <Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name, company, what they do" value={q} onChange={(event) => { setPage(1); setQ(event.target.value); }} />
          <Select label="Role you want" value={filters.track} onChange={set('track')} options={[{ value: '', label: 'Any role' }, ...offered(portal.tracks, ROLE_TRACK_META)]} />
          <Input label="City" value={filters.city} onChange={set('city')} placeholder="Any" />
          <Select label="Kind of help" value={filters.format} onChange={set('format')} options={[{ value: '', label: 'Either' }, ...Object.entries(FORMATS).map(([value, { label }]) => ({ value, label }))]} />
        </div>
      )}

      <LoadProblem error={error} />
      <p className="sr-only" role="status">{data ? pluralise(data.total, 'mentor') : ''}</p>
      {!data && !error && <div className={styles.cardGrid}>{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 210 }} />)}</div>}
      {data?.mentors.length === 0 && (
        <EmptyState
          art={<UsersRound size={40} strokeWidth={1.4} />} title={filtered ? 'Nobody matches that' : 'No mentors yet'}
          body={filtered ? 'Try a wider search.' : 'Alumni appear here once they switch mentoring on in their app.'}
        />
      )}
      {data && data.mentors.length > 0 && (
        <div className={styles.cardGrid}>
          {data.mentors.map((mentor) => <Mentor key={mentor._id} mentor={mentor} onAsk={(format) => setAsking({ mentor, format })} />)}
        </div>
      )}
      {data?.hasMore && <div className="row" style={{ justifyContent: 'center' }}><Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button></div>}

      {asking?.format === 'chat' && (
        <ChatDialog mentor={asking.mentor} onClose={() => setAsking(null)} onBooked={() => { toast.success('Booked', `${asking.mentor.name} has been told.`); router.push('/sessions?view=bookings'); }} />
      )}
      {asking?.format === 'programme' && (
        <ProgrammeDialog mentor={asking.mentor} onClose={() => { setAsking(null); refetch(); }} onAsked={(id) => { toast.success('Sent', `${asking.mentor.name} will say yes or no.`); router.push(`/mentors/programmes/${id}`); }} />
      )}
    </>
  );
}

const ASK: Record<Format, string> = { chat: 'Book a chat', programme: 'Ask for a programme' };

function Mentor({ mentor, onAsk }: { mentor: MentorCard; onAsk: (format: Format) => void }) {
  return (
    <article className={own.card} aria-label={mentor.name}>
      <div className={styles.slotPerson} style={{ alignItems: 'flex-start', gap: 'var(--s-3)' }}>
        <Avatar name={mentor.name} image={mentor.image} seed={mentor._id} size={44} />
        <div style={{ minWidth: 0 }}>
          <h3 className={styles.slotName}>{mentor.name}</h3>
          <p className={own.headline}>{mentor.headline}</p>
          {mentor.from && <p className={styles.slotRole}>{mentor.from}</p>}
        </div>
      </div>
      {mentor.reasons.length > 0 && <div className="row gap-2 wrap">{mentor.reasons.map((reason) => <Chip key={reason} tone="violet">{reason}</Chip>)}</div>}
      {mentor.about && <p className={own.about}>{mentor.about}</p>}
      <div className={own.facts}>
        {mentor.companies.length > 0 && <span>Knows {mentor.companies.join(', ')}</span>}
        {mentor.city && <span className="row gap-1"><MapPin size={12} aria-hidden /> {mentor.city}</span>}
        {mentor.rating !== null && <span className="row gap-1"><Star size={12} aria-hidden /> {mentor.rating}/5</span>}
      </div>
      <HelpBadge help={mentor.help} words />
      <div className={own.actions}>
        {mentor.open
          ? mentor.formats.map((format, index) => <Button key={format} size="sm" variant={index === 0 ? 'primary' : 'secondary'} onClick={() => onAsk(format)} aria-label={`${ASK[format]} with ${mentor.name}`}>{ASK[format]}</Button>)
          : <Chip tone="slate">Full this month. Opens {formatDate(mentor.opensAt!, { year: undefined })}</Chip>}
      </div>
    </article>
  );
}

function MyProgrammes({ onFind }: { onFind: () => void }) {
  const { data, error } = useApiQuery<{ programmes: ProgrammeView[] }>('/api/programmes');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 200 }} />;
  if (data.programmes.length === 0) {
    return (
      <EmptyState
        art={<UsersRound size={40} strokeWidth={1.4} />} title="No programmes yet"
        body="A programme is one mentor for a few months, with goals you set together. A chat first is a good way to find out if you get on."
        action={<Button onClick={onFind}>Find a mentor</Button>}
      />
    );
  }
  return <ProgrammeList programmes={data.programmes} base="/mentors/programmes" />;
}

