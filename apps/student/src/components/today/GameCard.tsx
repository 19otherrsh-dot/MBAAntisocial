'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { useGame } from '@/lib/client/game';
import Mascot from '@/components/game/Mascot';
import g from '@/components/game/game.module.css';
import { cn } from '@campus/core/utils';
import styles from '@/app/(app)/app.module.css';

/**
 * The day's to-do list, game-shaped: what is left of the daily goal, the three
 * quests, and the one next step on the season path. One glance answers "what
 * should I do right now?".
 */
export default function GameCard() {
  const { state, claimQuest } = useGame();
  // Same footprint as the loaded card, so nothing below it jumps when it arrives.
  if (!state) return <div className={cn('skeleton', styles.todayGameSkeleton)} />;

  const next = state.path.find((step) => step.status === 'current');
  const left = Math.max(0, state.today.goal - state.today.xp);
  const mood = state.today.goalMet ? 'cheer' : state.today.xp > 0 ? 'happy' : 'focus';

  return (
    <section className={cn(styles.panel, 'animate-rise')} style={{ padding: 'var(--s-4)' }}>
      <div className={styles.todayGame}>
        <div className={styles.todayGameIntro}>
          <Mascot mood={mood} size={84} />
          <div>
            <div className={styles.todayGameHeadline}>
              {state.today.goalMet
                ? 'Daily goal done. Legend.'
                : state.today.xp === 0
                  ? `Let's get ${state.today.goal} XP today`
                  : `${left} XP to today's goal`}
            </div>
            <div className={g.questBar} style={{ height: 12, marginTop: 8 }}>
              <div
                className={g.questBarFill}
                style={{
                  width: `${Math.max(3, Math.min(100, (state.today.xp / state.today.goal) * 100))}%`,
                  background: state.today.goalMet ? 'var(--amber)' : 'var(--teal)',
                }}
              />
            </div>
            {next && (
              <Link href={next.href} className={styles.todayGameNext}>
                Next on your path: <strong>{next.title}</strong> · +{next.xp} XP <ArrowRight size={12} />
              </Link>
            )}
          </div>
        </div>

        <div className={styles.todayGameQuests}>
          {state.quests.map((quest) => {
            const done = quest.progress >= quest.target;
            return (
              <div key={quest.key} className={cn(g.quest, done && g.questDone)} style={{ padding: '10px 12px' }}>
                <span className={g.questIcon} style={{ width: 32, height: 32 }}>
                  {done ? <CheckCircle2 size={16} /> : <Sparkles size={15} />}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className={cn(g.questTitle, 'truncate')} style={{ fontSize: 'var(--t-sm)' }}>
                    {quest.title}
                  </div>
                  <div className={g.questBar} style={{ height: 6, marginTop: 4 }}>
                    <div className={g.questBarFill} style={{ width: `${(quest.progress / quest.target) * 100}%` }} />
                  </div>
                </div>
                {done && !quest.claimed ? (
                  <button type="button" className={cn(g.chunky, g.chunkyGold, g.chunkyGlow)} style={{ height: 30 }} onClick={() => void claimQuest(quest.key)}>
                    +{quest.xp}
                  </button>
                ) : done ? (
                  <CheckCircle2 size={16} style={{ color: 'var(--teal)' }} />
                ) : (
                  <Link
                    href={quest.href}
                    className={g.chunky}
                    style={{ height: 30, padding: '0 10px' }}
                    aria-label={`Go: ${quest.title}`}
                  >
                    Go
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
