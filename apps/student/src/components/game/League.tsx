'use client';

import Link from 'next/link';
import { ChevronRight, Clock, Flame, Trophy } from 'lucide-react';
import { TIERS, XP_TO_CLIMB } from '@campus/core/league/tiers';
import { studiesLine } from '@campus/core/portals/studies';
import { DAY_MS } from '@campus/core/time';
import { cn, pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Avatar, EmptyState } from '@campus/ui/Display';
import LoadProblem from '@campus/ui/LoadProblem';
import { api } from '@campus/ui/client/api';
import { useApiQuery, useNow } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import ShareButton from '@/components/share/ShareButton';
import { useMe } from '@/lib/client/me';
import Mascot from './Mascot';
import styles from './league.module.css';

interface Person { _id: string; name: string; image: string; course: string; year: number; streak: number; xp: number; place: number; me: boolean }
type League = { optedIn: false } | {
  optedIn: true; tier: number; endsAt: string; college: string;
  table: { climb: number; fall: number; rows: Person[] } | null;
};

const HOUR = 3_600_000;
/** A table with fewer than this is lonely. */
const FEW = 8;
const useLeft = (endsAt: string): string => {
  const left = new Date(endsAt).getTime() - useNow();
  return left >= DAY_MS ? `${pluralise(Math.floor(left / DAY_MS), 'day')} left` : `${pluralise(Math.max(1, Math.floor(left / HOUR)), 'hour')} left`;
};
const toneOf = (tier: number) => ({ '--rung': `var(--${TIERS[tier].tone}-text)`, '--rung-soft': `var(--${TIERS[tier].tone}-soft)` } as React.CSSProperties);

/** The rungs, with the one they are on standing out. */
function Ladder({ tier }: { tier: number }) {
  return (
    <ol className={styles.ladder} aria-label="Rungs of the league">
      {TIERS.map(({ name }, index) => (
        <li key={name} className={cn(styles.rung, index < tier && styles.rungDone, index === tier && styles.rungNow)} style={toneOf(index)} aria-current={index === tier ? 'step' : undefined}>
          <span className={styles.shield} aria-hidden><Trophy size={index === tier ? 30 : 20} /></span>
          <span className={styles.rungName}>{name}</span>
        </li>
      ))}
    </ol>
  );
}

function Join({ onJoined }: { onJoined: () => void }) {
  const { patch } = useMe();
  const join = useButtonAction(async () => { await api.patch('/api/me', { leaderboardOptIn: true }); patch({ leaderboardOptIn: true }); onJoined(); });
  return (
    <section className={styles.join}>
      <Mascot mood="cheer" size={110} />
      <h3 className={styles.joinTitle}>Play in the league</h3>
      <p>You sit at a table with up to 29 others from your college. Whoever earns the most XP by Sunday night moves up a rung. A week off never moves you down.</p>
      <p className={styles.small}>Only if you want to: your name, picture, course, XP, karma and streak are then shown to people at your college here, and on the karma and points boards, which other colleges can see too. You can leave at any time under Profile.</p>
      <Button size="lg" loading={join.pending} onClick={() => void join.run()}>Join the league</Button>
    </section>
  );
}

function Line({ row, rises, falls }: { row: Person; rises: boolean; falls: boolean }) {
  return (
    <li className={cn(styles.line, row.me && styles.lineMe)}>
      <span className={cn(styles.place, rises && styles.placeUp, falls && styles.placeDown)}>{row.place}</span>
      <Avatar name={row.name} image={row.image} seed={row._id} size={38} />
      <div className={styles.who}>
        <strong>{row.name}{row.me && <span className="dim"> · you</span>}</strong>
        <span>{studiesLine(row)}{row.streak > 2 && <span className="row gap-1"><Flame size={12} aria-hidden /> {row.streak}</span>}</span>
      </div>
      <span className={styles.xp}>{row.xp} XP</span>
    </li>
  );
}

/** This week's table: who goes up, who is at it, and how long is left. */
export default function LeagueBoard() {
  const { data, error, refetch } = useApiQuery<League>('/api/league');
  if (!data) return <><LoadProblem error={error} /><div className="skeleton" style={{ height: 420 }} /></>;
  if (!data.optedIn) return <Join onJoined={refetch} />;
  return <Table league={data} />;
}

function Table({ league: { tier, endsAt, college, table } }: { league: Extract<League, { optedIn: true }> }) {
  const left = useLeft(endsAt);
  const next = TIERS[tier + 1];
  const rows = table?.rows ?? [];
  const mine = rows.find(({ me }) => me);
  const ahead = mine && [...rows].reverse().find(({ xp }) => xp > mine.xp);
  const starts = rows.length - (table?.fall ?? 0);
  return (
    <div className="stack gap-5">
      <Ladder tier={tier} />
      <div className={styles.head} style={toneOf(tier)}>
        <div>
          <h3 className={styles.name}>{TIERS[tier].name}</h3>
          <p>{!table ? 'Earn some XP this week, and you get a seat.' : next ? `The top ${table.climb === 1 ? 'place moves' : `${table.climb} move`} up to ${next.name}, with at least ${XP_TO_CLIMB} XP.` : 'There is nothing above this. Stay as long as you can.'}</p>
        </div>
        <span className={styles.left}><Clock size={15} aria-hidden /> {left}</span>
      </div>
      {!table ? (
        <EmptyState art={<Mascot mood="focus" size={96} />} title="Your seat is waiting" body="One lesson is enough to sit down." action={<ButtonLink href="/home">Go to your path</ButtonLink>} />
      ) : (
        <>
          {rows.length >= 3 && <Podium rows={rows.slice(0, 3)} />}
          <ol className={styles.table} aria-label={`${TIERS[tier].name}, ${college}`}>
            {rows.map((row) => (
              <Line key={row._id} row={row} rises={Boolean(next) && row.place <= table.climb && row.xp >= XP_TO_CLIMB} falls={table.fall > 0 && row.place > starts} />
            ))}
          </ol>
          <p className={styles.foot}>
            {mine && (ahead ? `${ahead.xp - mine.xp + 1} XP to pass ${ahead.name.split(' ')[0]}.` : rows.length > 1 ? 'You are in front.' : 'You are the first one here. Others join as they earn.')}
            {table.fall > 0 && ` The last ${table.fall} go down one.`}
          </p>
          {rows.length < FEW && <div className={styles.invite}><ShareButton variant="secondary" title="The weekly league" text="I am playing in our college’s league. Come and sit at my table." path="/">Ask classmates to join</ShareButton></div>}
        </>
      )}
    </div>
  );
}

/** Top three of the week, on blocks that grow up from the floor. */
function Podium({ rows }: { rows: Person[] }) {
  // Second, first, third: the winner stands in the middle.
  return (
    <div className={styles.podium} aria-hidden>
      {[1, 0, 2].map((index) => (
        <div key={rows[index]._id} className={styles.spot}>
          <Avatar name={rows[index].name} image={rows[index].image} seed={rows[index]._id} size={index === 0 ? 60 : 46} />
          <span className={styles.spotName}>{rows[index].name.split(' ')[0]}</span>
          <span className={cn(styles.block, styles[`block${index + 1}`])}>{rows[index].place}</span>
        </div>
      ))}
    </div>
  );
}

/** The same in one line, for the home page. Not there for someone who has not joined, beyond an invitation to. */
export function LeagueLine() {
  const { data } = useApiQuery<League>('/api/league');
  if (!data) return null;
  const mine = data.optedIn ? data.table?.rows.find(({ me }) => me) : undefined;
  const tier = data.optedIn ? data.tier : 0;
  return (
    <Link href="/leaderboard" className={styles.card} style={toneOf(tier)}>
      <span className={styles.shield} aria-hidden><Trophy size={22} /></span>
      <span className={styles.cardWords}>
        <strong>{data.optedIn ? TIERS[tier].name : 'The weekly league'}</strong>
        <span>{!data.optedIn ? 'Sit down with others at your college' : mine ? `Place ${mine.place} of ${data.table!.rows.length} this week` : 'One lesson gets you a seat this week'}</span>
      </span>
      <ChevronRight size={18} aria-hidden />
    </Link>
  );
}
