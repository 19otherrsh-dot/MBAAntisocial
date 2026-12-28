'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ExternalLink, FileText, Handshake, MapPin, Search } from 'lucide-react';
import { ROLE_TRACK_META } from '@campus/core/constants';
import type { BoardOpening, MyRequest } from '@campus/core/referrals/service';
import { REFERRAL_STATUS_META } from '@campus/core/referrals/states';
import { describeDeadline, hostnameOf, pluralise, timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Avatar, Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import HelpBadge from '@campus/ui/help/HelpBadge';
import ReferralMoves from '@campus/ui/help/ReferralMoves';
import styles from '../app.module.css';
import AskDialog from './AskDialog';
import Cvs from './Cvs';
import { offered, usePortal } from '@/lib/client/portal';

const VIEWS = [{ value: 'board', label: 'Openings' }, { value: 'mine', label: 'My requests' }, { value: 'cvs', label: 'My CVs' }] as const;
type View = (typeof VIEWS)[number]['value'];
interface Board {
  openings: BoardOpening[];
  total: number;
  hasMore: boolean;
}

export default function ReferralsPage() {
  return <Suspense fallback={<div className="skeleton" style={{ height: 320 }} />}><Referrals /></Suspense>;
}

function Referrals() {
  const router = useRouter();
  const wanted = useSearchParams().get('view');
  const view: View = VIEWS.find(({ value }) => value === wanted)?.value ?? 'board';
  const go = (next: View) => router.replace(next === 'board' ? '/referrals' : `/referrals?view=${next}`, { scroll: false });
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Referrals</h2>
          <p className={styles.pageSubtitle}>Jobs your alumni can put you forward for. They are lending you their name, so ask where you would be a good hire.</p>
        </div>
      </div>
      <Segmented ariaLabel="Referrals" options={VIEWS} value={view} onChange={go} />
      {view === 'board' && <OpenBoard onAsked={() => go('mine')} />}
      {view === 'mine' && <Mine onBrowse={() => go('board')} />}
      {view === 'cvs' && <Cvs />}
    </>
  );
}

function OpenBoard({ onAsked }: { onAsked: () => void }) {
  const portal = usePortal();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [track, setTrack] = useState('');
  const [page, setPage] = useState(1);
  const [asking, setAsking] = useState<BoardOpening | null>(null);
  const query = { q: useDebounced(q.trim()), track };
  const { data, error, mutate } = useApiQuery<Board>('/api/referrals', query);
  const more = useButtonAction(async () => {
    const next = await api.get<Board>('/api/referrals', { ...query, page: page + 1 });
    setPage(page + 1);
    mutate((current) => ({ ...next, openings: [...current.openings, ...next.openings] }));
  });
  return (
    <>
      {(q || query.q || track || data?.openings.length !== 0) && (
        <div className={styles.toolbar} role="search">
          <div className={styles.searchBox}><Input aria-label="Search openings" type="search" icon={<Search size={15} />} placeholder="Role, company, place" value={q} onChange={(event) => { setPage(1); setQ(event.target.value); }} /></div>
          <Select aria-label="Role" value={track} onChange={(event) => { setPage(1); setTrack(event.target.value); }} options={[{ value: '', label: 'Any role' }, ...offered(portal.tracks, ROLE_TRACK_META)]} />
        </div>
      )}

      <LoadProblem error={error} />
      {!data && !error && <div className={styles.cardList}>{[0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 170 }} />)}</div>}
      {data?.openings.length === 0 && (
        <EmptyState art={<Handshake size={40} strokeWidth={1.4} />} title={q || track ? 'Nothing matches that' : 'No openings right now'} body={q || track ? 'Try a wider search.' : 'Alumni post here when their company is hiring. In the meantime, a chat with a mentor often leads to one.'} />
      )}
      {data && data.openings.length > 0 && (
        <div className={styles.cardList}>{data.openings.map((opening) => <Opening key={opening._id} opening={opening} onAsk={() => setAsking(opening)} />)}</div>
      )}
      {data?.hasMore && <div className="row" style={{ justifyContent: 'center' }}><Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button></div>}
      {asking && <AskDialog opening={asking} onClose={() => setAsking(null)} onAsked={() => { toast.success('Sent', `${asking.author.name} has your CV.`); onAsked(); }} />}
    </>
  );
}

function Opening({ opening, onAsk }: { opening: BoardOpening; onAsk: () => void }) {
  const { author } = opening;
  return (
    <article className={styles.slotCard} aria-label={`${opening.title} at ${opening.company}`}>
      <div className={styles.slotMain} style={{ gap: 'var(--s-3)' }}>
        <div>
          <h3 className={styles.compTitle}>{opening.title}</h3>
          <p className={styles.compHost}>{opening.company}</p>
        </div>
        <div className={styles.slotTop}>
          <Chip tone={ROLE_TRACK_META[opening.track].tone}>{ROLE_TRACK_META[opening.track].label}</Chip>
          {opening.location && <Chip outline icon={<MapPin size={11} aria-hidden />}>{opening.location}</Chip>}
          <Chip outline>{describeDeadline(opening.closesAt).text}</Chip>
        </div>
        <p className={styles.compDesc} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{opening.description}</p>
        {opening.link && <a className={styles.postLink} style={{ width: 'fit-content' }} href={opening.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} aria-hidden /> {hostnameOf(opening.link)}</a>}
        <div className={styles.slotPerson}>
          <Avatar name={author.name} image={author.image} seed={author._id} size={32} />
          <div style={{ minWidth: 0 }}>
            <div className={styles.slotName}>{author.name}</div>
            <div className={styles.slotRole}>{author.from}</div>
          </div>
          <HelpBadge help={author.help} />
        </div>
        <div className={styles.slotActions}>
          {opening.myStatus
            ? <Chip tone={REFERRAL_STATUS_META[opening.myStatus].tone}>You asked: {REFERRAL_STATUS_META[opening.myStatus].label.toLowerCase()}</Chip>
            : opening.full ? <Chip tone="slate">Has all the requests it can take</Chip> : <Button size="sm" onClick={onAsk}>Ask for a referral</Button>}
        </div>
      </div>
    </article>
  );
}

function Mine({ onBrowse }: { onBrowse: () => void }) {
  const { data, error, refetch } = useApiQuery<{ requests: MyRequest[] }>('/api/referrals/mine');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 200 }} />;
  if (data.requests.length === 0) return <EmptyState art={<Handshake size={40} strokeWidth={1.4} />} title="You have not asked for one yet" body="When you do, you can follow it here from yes or no through to the result." action={<Button onClick={onBrowse}>See openings</Button>} />;
  return (
    <div className={styles.cardList}>
      {data.requests.map((request) => {
        const meta = REFERRAL_STATUS_META[request.status];
        const last = request.history.at(-1)!;
        return (
          <article key={request._id} className={styles.slotCard} aria-label={`${request.opening.title}, ${meta.label}`}>
            <div className={styles.slotMain} style={{ gap: 'var(--s-3)' }}>
              <div className="row between gap-3">
                <div style={{ minWidth: 0 }}>
                  <h3 className={styles.compTitle}>{request.opening.title}</h3>
                  <p className={styles.compHost}>{[request.opening.company, `through ${request.author}`].filter(Boolean).join(', ')}</p>
                </div>
                <Chip tone={meta.tone}>{meta.label}</Chip>
              </div>
              {last.note && <p className={styles.slotNote}>{last.note}</p>}
              <div className={styles.slotStats}>
                <span className={styles.slotStat}>{request.history.length > 1 ? `Updated ${timeAgo(request.updatedAt)}, ${pluralise(request.history.length - 1, 'step')} so far` : `Asked ${timeAgo(request.createdAt)}`}</span>
                {request.cv && <span className={styles.slotStat}><FileText size={12} aria-hidden /> {request.cv.name}</span>}
              </div>
              <ReferralMoves id={request._id} side="student" next={request.next} other={request.author} onDone={refetch} />
            </div>
          </article>
        );
      })}
    </div>
  );
}
