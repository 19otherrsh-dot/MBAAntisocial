'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Trophy, Flame, EyeOff } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Avatar, Banner, Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';
import { cn, formatCount } from '@campus/core/utils';
import { BADGE_BY_ID } from '@campus/core/constants';
import LeagueBoard from '@/components/game/League';
import styles from '../app.module.css';
import { studiesLine } from '@campus/core/portals/studies';

type Track = 'karma' | 'points';
type Tab = 'league' | Track;
type Scope = 'campus' | 'global';

interface Row {
  _id: string;
  name: string;
  image: string;
  year: number;
  points: number;
  karma: number;
  streak: number;
  badges: string[];
  campus?: string;
}

const ABOUT: Record<Tab, string> = {
  league: 'XP earned since Monday. It starts again every week, so anyone can top it.',
  karma: 'Only from helping other people: hosting sessions, writing feedback, sharing notes.',
  points: 'Your own work: tasks finished, streaks held, sessions attended.',
};

interface LeaderboardResponse {
  track: Track;
  scope: Scope;
  campus: string;
  rows: Row[];
  me: {
    optedIn: boolean;
    rank: number | null;
    points: number;
    karma: number;
    streak: number;
  };
}

export default function LeaderboardPage() {
  // `useSearchParams` needs a Suspense boundary to keep the route prerenderable.
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
      <Standings />
    </Suspense>
  );
}

function Standings() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const requested = params.get('track');
    return requested === 'karma' || requested === 'points' ? requested : 'league';
  });
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Standings</h2>
          <p className={styles.pageSubtitle}>{ABOUT[tab]}</p>
        </div>
      </div>
      <Segmented
        ariaLabel="Which standings" value={tab} onChange={setTab}
        options={[{ value: 'league' as const, label: 'League' }, { value: 'karma' as const, label: 'Karma' }, { value: 'points' as const, label: 'Points' }]}
      />
      {tab === 'league' ? <LeagueBoard /> : <Board key={tab} track={tab} />}
    </>
  );
}

/** Everyone who asked to be listed, by what they have earned since they joined. */
function Board({ track }: { track: Track }) {
  const { me } = useMe();
  const [scope, setScope] = useState<Scope>('campus');

  const { data, loading, error } = useApiQuery<LeaderboardResponse>('/api/leaderboard', { track, scope });

  const rows = data?.rows ?? [];
  const optedIn = data?.me.optedIn ?? false;

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.toolbarPush}>
          <Segmented
            ariaLabel="Leaderboard scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'campus' as const, label: 'Campus' },
              { value: 'global' as const, label: 'Global' },
            ]}
          />
        </div>
      </div>

      {!optedIn && !loading && (
        <Banner
          variant="warning"
          icon={<EyeOff size={16} />}
          title="You are not on this board"
          action={
            <ButtonLink href="/profile" size="sm" variant="soft">
                Change that
              </ButtonLink>
          }
        >
          Ranking is off unless you turn it on. Public comparison is a documented stressor for exactly
          this crowd, so it is never the default.
        </Banner>
      )}

      <LoadProblem error={error} />

      {loading ? (
        <div className="skeleton" style={{ height: 320 }} />
      ) : rows.length === 0 ? (
        <EmptyState
          art={<Trophy size={40} strokeWidth={1.4} />}
          title="Nobody has opted in yet"
          body="The board fills up as people choose to be listed. Being first is a whole personality, if you want it."
        />
      ) : (
        <>
        <div className={styles.board}>
          {rows.map((row, index) => {
            const isMe = row._id === me?.id;
            const score = track === 'karma' ? row.karma : row.points;
            const topBadge = row.badges.map((id) => BADGE_BY_ID.get(id)).find(Boolean);

            return (
              <div key={row._id} className={cn(styles.boardRow, isMe && styles.boardRowMe)}>
                <span className={cn(styles.boardRank, index < 3 && styles.boardRankTop)}>
                  {index + 1}
                </span>

                <div className={styles.boardPerson}>
                  <Avatar name={row.name} image={row.image} seed={row._id} size={34} />
                  <div style={{ minWidth: 0 }}>
                    <div className={styles.boardName}>
                      {row.name}
                      {isMe && <span className="dim"> · you</span>}
                    </div>
                    <div className={cn(styles.boardSub, styles.boardFacts)}>
                      <span>{studiesLine(row)}</span>
                      {scope === 'global' && row.campus && (
                        <span>· {row.campus}</span>
                      )}
                      {row.streak > 2 && (
                        <span className="row gap-1">
                          <Flame size={11} style={{ color: 'var(--amber)', flex: 'none' }} />
                          {row.streak}
                        </span>
                      )}
                      {topBadge && <Chip tone="violet">{topBadge.label}</Chip>}
                    </div>
                  </div>
                </div>

                <div>
                  <div className={styles.boardScore}>{formatCount(score)}</div>
                  <div className={styles.boardScoreLabel}>{track}</div>
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}

      {optedIn && data?.me.rank && (
        <p className="dim" style={{ fontSize: 'var(--t-sm)', textAlign: 'center' }}>
          You are #{data.me.rank} {`on ${track}`}{' '}
          {scope === 'global' ? 'globally' : `at ${data.campus}`}.
        </p>
      )}
    </>
  );
}
