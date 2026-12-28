'use client';

import Link from 'next/link';
import { CheckCircle2, Gift, Sparkles } from 'lucide-react';
import { useGame } from '@/lib/client/game';
import type { QuestState } from '@/lib/game/state';
import Mascot from '@/components/game/Mascot';
import g from '@/components/game/game.module.css';
import { cn } from '@campus/core/utils';
import styles from '@/components/learn/learn.module.css';

function Quest({ quest, onClaim }: { quest: QuestState; onClaim: () => void }) {
  const done = quest.progress >= quest.target;
  return (
    <li className={styles.quest}>
      <span className={cn(styles.questMark, done && styles.questMarkDone)} aria-hidden>{done ? <CheckCircle2 size={18} /> : <Sparkles size={17} />}</span>
      <div style={{ minWidth: 0 }}>
        {done || quest.href === '/home' ? <div className={styles.questTitle}>{quest.title}</div> : <Link href={quest.href} className={cn(styles.questTitle, styles.questLink)}>{quest.title}</Link>}
        <div className="row gap-2">
          <div className={cn(g.questBar, 'grow')} style={{ height: 12, marginTop: 0 }}><div className={g.questBarFill} style={{ width: `${(quest.progress / quest.target) * 100}%`, background: done ? 'var(--teal)' : undefined }} /></div>
          <span className={styles.questCount}>{quest.progress}/{quest.target}</span>
        </div>
      </div>
      {done && !quest.claimed && <button type="button" className={cn(g.chunky, g.chunkyGold, g.chunkyGlow)} onClick={onClaim} aria-label={`Claim ${quest.xp} XP for ${quest.title}`}>+{quest.xp}</button>}
    </li>
  );
}

/** What is left of the day's goal, the three quests, and the chest at the end of them. */
export default function GameCard() {
  const { state, claimQuest } = useGame();
  // Same footprint as the loaded card, so nothing below it jumps when it arrives.
  if (!state) return <div className="skeleton" style={{ height: 330 }} />;

  const { today, quests, chest } = state;
  const left = Math.max(0, today.goal - today.xp);
  return (
    <section className={styles.game} aria-labelledby="today-goal">
      <div className="row gap-3">
        <Mascot mood={today.goalMet ? 'cheer' : today.xp > 0 ? 'happy' : 'focus'} size={72} />
        <div className="grow">
          <h2 id="today-goal" className={styles.gameTitle}>{today.goalMet ? 'Daily goal done!' : today.xp === 0 ? `Let’s get ${today.goal} XP today` : `${left} XP to today’s goal`}</h2>
          <div className={g.questBar} style={{ height: 14, marginTop: 6 }}><div className={g.questBarFill} style={{ width: `${Math.max(3, Math.min(100, (today.xp / today.goal) * 100))}%`, background: today.goalMet ? 'var(--amber)' : 'var(--teal)' }} /></div>
        </div>
      </div>
      <ul className={styles.quests}>{quests.map((quest) => <Quest key={quest.key} quest={quest} onClaim={() => void claimQuest(quest.key)} />)}</ul>
      <Link href="/path" className={cn(styles.chest, chest.ready && !chest.claimed && styles.chestReady)}>
        <Gift size={20} aria-hidden /><span>{chest.claimed ? 'Chest opened. New quests tomorrow' : chest.ready ? 'Open today’s chest' : `Finish all three for the chest: +${chest.xp} XP`}</span>
      </Link>
    </section>
  );
}
