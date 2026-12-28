'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Flame, X } from 'lucide-react';
import { isRight, type Answer } from '@campus/core/lessons/mark';
import type { Item } from '@campus/core/lessons/types';
import Button from '@campus/ui/Button';
import { useConfirm } from '@campus/ui/useConfirm';
import { useWayOut } from '@campus/ui/client/useWayOut';
import { cn } from '@campus/core/utils';
import Mascot from '@/components/game/Mascot';
import { buzz, playSound } from '@/lib/client/sound';
import { ChooseOne, FillGap, TrueOrFalse } from './Choices';
import FindPairs from './FindPairs';
import PutInOrder from './PutInOrder';
import { after, begin, type Run } from './run';
import styles from './learn.module.css';

const WELL_DONE = ['Nice!', 'That is it.', 'Exactly.', 'You got it.', 'Spot on.', 'Yes!'];
/** Worth saying something about. */
const GOOD_ROW = 5;

const question = (item: Item): string => (item.kind === 'judge' ? 'True or false?' : item.kind === 'fill' ? 'Fill the gap' : item.ask);
const isWhole = (item: Item, answer: Answer | null): answer is Answer => answer !== null && (item.kind !== 'order' || (Array.isArray(answer) && answer.length === item.steps.length));

/** The right answer, for someone who missed it. Pairs are all on screen by then. */
function RightAnswer({ item }: { item: Item }) {
  if (item.kind === 'match') return null;
  if (item.kind === 'order') return <ol className={styles.rightOrder}>{item.steps.map((step) => <li key={step}>{step}</li>)}</ol>;
  return <p className={styles.rightAnswer}>{item.kind === 'judge' ? (item.so ? 'It is true.' : 'It is false.') : item.options[0]}</p>;
}

/**
 * Plays a lesson: one thing at a time, marked at once, with the reason. It is
 * all here from the start, so it carries on when the signal does not.
 */
export default function LessonPlayer({ items, leaveTo, onDone }: { items: readonly Item[]; leaveTo: string; onDone: (run: Run) => void }) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [run, setRun] = useState(() => begin(items));
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [marked, setMarked] = useState<{ right: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const go = useRef<HTMLButtonElement>(null);

  const item = run.queue[0];
  const again = run.firsts.has(item.ref);

  const mark = (given: Answer) => {
    const right = isRight(item, given);
    setAnswer(given);
    setMarked({ right });
    playSound(right ? 'right' : 'wrong');
    buzz(right);
  };
  const next = () => {
    if (!marked || answer === null) return;
    const following = after(run, answer, marked.right);
    if (following.queue.length === 0) return onDone(following);
    setRun(following);
    setAnswer(null);
    setMarked(null);
  };
  const press = () => { if (marked) next(); else if (isWhole(item, answer)) mark(answer); };

  const leave = async () => {
    const started = run.firsts.size > 0 || marked !== null;
    if (!started || (await confirm({ title: 'Stop here?', body: 'This lesson starts from the beginning next time.', confirmLabel: 'Stop', cancelLabel: 'Keep going' }))) router.push(leaveTo);
  };
  useWayOut(!dialog, () => void leave());

  // The button that had focus is gone, so focus goes to what is new: the question, then the way on.
  useEffect(() => { if (run.turn > 0) heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [run.turn]);
  useEffect(() => { if (marked) go.current?.focus({ preventScroll: true }); }, [marked]);

  // 1 to 4 choose, and Enter goes on. On a button that does something else, Enter still does that.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || dialog) return;
    const target = event.target as HTMLElement;
    if (event.key === 'Enter') {
      if (target.closest('button, a') && target.getAttribute('aria-pressed') !== 'true') return;
      event.preventDefault();
      press();
    } else if (!marked) document.querySelector<HTMLButtonElement>(`[data-option="${CSS.escape(event.key)}"]`)?.click();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);

  const done = run.total - run.queue.length + (marked && (marked.right || item.kind === 'match') ? 1 : 0);
  const row = marked?.right ? run.inARow + 1 : marked ? 0 : run.inARow;
  const asked = { marked: marked !== null };

  return (
    <div className={styles.player}>
      <header className={styles.top}>
        <button type="button" className={styles.leave} onClick={() => void leave()} aria-label="Stop this lesson"><X size={24} /></button>
        <div className={styles.progress} role="progressbar" aria-label="How far through" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={done}>
          <div className={styles.progressFill} style={{ width: `${Math.max(4, (done / run.total) * 100)}%` }} />
        </div>
        <span className={cn(styles.row, row >= 2 && styles.rowOn)} title="Right in a row"><Flame size={18} fill="currentColor" aria-hidden /> {row}<span className="sr-only"> right in a row</span></span>
      </header>

      <div key={run.turn} className={styles.exercise}>
        {again && <span className={styles.again}>One more look</span>}
        <h2 ref={heading} tabIndex={-1} className={styles.question}>{question(item)}</h2>
        {item.kind === 'judge' && <div className={styles.said}><Mascot mood={marked ? (marked.right ? 'cheer' : 'wow') : 'focus'} size={84} /><p className={`${styles.sentence} ${styles.bubble}`}>{item.say}</p></div>}
        {item.kind === 'choose' && <ChooseOne item={item} value={answer as number | null} onChange={setAnswer} {...asked} />}
        {item.kind === 'judge' && <TrueOrFalse item={item} value={answer as boolean | null} onChange={setAnswer} {...asked} />}
        {item.kind === 'fill' && <FillGap item={item} value={answer as number | null} onChange={setAnswer} {...asked} />}
        {item.kind === 'order' && <PutInOrder item={item} value={answer as number[] | null} onChange={setAnswer} {...asked} />}
        {item.kind === 'match' && <FindPairs item={item} onFound={mark} />}
      </div>

      <footer className={cn(styles.foot, marked && (marked.right ? styles.footRight : styles.footWrong))}>
        <div className={styles.footInner}>
          <div className={styles.verdict} role="status">
            {marked && (
              <>
                {marked.right && row === GOOD_ROW ? <Mascot mood="cheer" size={56} /> : <span className={styles.verdictMark} aria-hidden>{marked.right ? <Check size={22} strokeWidth={3.2} /> : <X size={22} strokeWidth={3.2} />}</span>}
                <div className={styles.verdictText}>
                  <strong>{marked.right ? (row === GOOD_ROW ? `${GOOD_ROW} in a row!` : WELL_DONE[run.turn % WELL_DONE.length]) : item.kind === 'match' ? 'All found, with a slip on the way' : 'Not quite. The answer:'}</strong>
                  {!marked.right && <RightAnswer item={item} />}
                  {item.why && <p>{item.why}</p>}
                </div>
              </>
            )}
          </div>
          {/* Pairs mark themselves, so there is nothing to press until they are all found. */}
          {(marked || item.kind !== 'match') && (
            <Button ref={go} size="lg" className={cn(styles.go, marked && (marked.right ? styles.goRight : styles.goWrong))} disabled={!marked && !isWhole(item, answer)} onClick={press}>
              {marked ? (marked.right ? 'Continue' : 'Got it') : 'Check'}
            </Button>
          )}
        </div>
      </footer>
      {dialog}
    </div>
  );
}
