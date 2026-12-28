'use client';

import { useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import ButtonLink from '@campus/ui/ButtonLink';
import { cn } from '@campus/core/utils';
import Mascot from '@/components/game/Mascot';
import { playSound } from '@/lib/client/sound';
import learn from '@/components/learn/learn.module.css';
import styles from './landing.module.css';

const OPTIONS = ['Exactly where it began', 'Just below', 'Just above'] as const;
const RIGHT = 1;

/** One real question, there on the front page. It says what the app is faster than a paragraph could. */
export default function HeroQuestion() {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = picked === RIGHT;
  return (
    <section className={styles.sample} aria-labelledby="sample-question">
      <div className={styles.sampleAsk}>
        <Mascot mood={!answered ? 'focus' : right ? 'cheer' : 'wow'} size={88} />
        <h2 id="sample-question" className={cn(learn.bubble, styles.sampleQuestion)}>A price goes up 10%, then down 10%. Where does it end?</h2>
      </div>
      <div className={learn.options} role="group" aria-label="Answers">
        {OPTIONS.map((label, index) => (
          <button
            key={label} type="button" aria-pressed={picked === index} aria-disabled={answered}
            className={cn(learn.option, answered && index === RIGHT && learn.optionRight, picked === index && !right && learn.optionWrong)}
            onClick={() => { if (!answered) { setPicked(index); playSound(index === RIGHT ? 'right' : 'wrong'); } }}
          >
            <span className={learn.optionKey} aria-hidden>{answered && index === RIGHT ? <Check size={15} strokeWidth={3} /> : picked === index ? <X size={15} strokeWidth={3} /> : index + 1}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div role="status" className={styles.sampleVerdict}>
        {answered && <p><strong>{right ? 'You got it.' : 'Just below.'}</strong> 100 becomes 110, and 10% off 110 leaves 99.</p>}
      </div>
      {answered && <ButtonLink href="/#fields" size="lg" fullWidth iconAfter={<ArrowRight size={17} />}>Try a whole lesson</ButtonLink>}
    </section>
  );
}
