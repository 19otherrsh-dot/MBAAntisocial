import Link from 'next/link';
import { Check, Circle } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Progress } from '@campus/ui/Display';
import type { OfficeOverview } from '@/lib/records/service';
import styles from '@/app/(app)/app.module.css';

interface Step {
  title: string;
  why: string;
  href: string;
  action: string;
  done: (data: OfficeOverview) => boolean;
}
/** What a new alumni office does first, in this order. Each knows from the data whether it has happened, so nobody ticks boxes. */
const STEPS: readonly Step[] = [
  { title: 'Bring in your list', why: 'Upload the spreadsheet you already have. You see what it does before anything changes.', href: '/office/import', action: 'Import', done: ({ counts }) => counts.records > 0 },
  { title: 'Say where replies go', why: 'People will answer your emails. Give an address someone reads.', href: '/office/settings', action: 'Settings', done: ({ replyTo }) => replyTo !== '' },
  { title: 'Say hello', why: 'Write one post, so the first people in do not find an empty room.', href: '/home', action: 'Write a post', done: ({ counts }) => counts.news > 0 },
  { title: 'Invite one batch', why: 'Start with one you know well, fix what they tell you about, then invite the rest.', href: '/office/email', action: 'Invite', done: ({ counts }) => counts.invited > 0 },
  { title: 'Put something in the calendar', why: 'A dinner or an online talk. It gives people a reason to come back.', href: '/organise', action: 'Plan an event', done: ({ counts }) => counts.events > 0 },
  { title: 'Find your first mentors', why: 'Ask three or four alumni you know to take requests from students.', href: '/office/guide#mentors', action: 'See how', done: ({ help }) => help.mentors > 0 },
];

/** Gone once everything on it is done. */
export default function FirstSteps({ data }: { data: OfficeOverview }) {
  const steps = STEPS.map((step) => ({ ...step, done: step.done(data) }));
  const done = steps.filter((step) => step.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((step) => !step.done);
  return (
    <section className={styles.card} aria-labelledby="first-steps">
      <div className="row gap-3 wrap">
        <h2 id="first-steps" className={`${styles.section} grow`}>Getting started</h2>
        <span className={styles.hint}>{done} of {steps.length} done</span>
      </div>
      <Progress value={done} max={steps.length} label="Getting started" />
      <ol className={styles.steps}>
        {steps.map((step, i) => (
          <li key={step.title}>
            {step.done ? <Check size={18} aria-hidden="true" style={{ color: 'var(--teal-text)' }} /> : <Circle size={18} aria-hidden="true" style={{ color: 'var(--line-strong)' }} />}
            <div className="grow">
              <strong>{step.title}</strong>{step.done && <span className="sr-only"> (done)</span>}
              {!step.done && <p className={styles.hint}>{step.why}</p>}
            </div>
            {!step.done && <Link href={step.href}><Button size="sm" variant={i === next ? 'primary' : 'secondary'}>{step.action}</Button></Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
