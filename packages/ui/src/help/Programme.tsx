'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarPlus, Flag, SearchX, Trash2 } from 'lucide-react';
import type { ProgrammeView } from '@campus/core/mentoring/programmes';
import { mayMove, PROGRAMME_STATUS_META, type ProgrammeMove } from '@campus/core/mentoring/states';
import { formatDate, pluralise, timeAgo } from '@campus/core/utils';
import LoadProblem from '../LoadProblem';
import Button from '../Button';
import Dialog from '../Dialog';
import { Avatar, Banner, Chip, EmptyState, RatingInput } from '../Display';
import { Checkbox, Input, Textarea } from '../Field';
import { useToast } from '../Toast';
import { api, errorMessage } from '../client/api';
import { useAction, useApiQuery } from '../client/hooks';
import SessionList, { type Slot } from '../sessions/SessionList';
import BlockPerson from '../security/BlockPerson';
import { useConfirm } from '../useConfirm';
import TimePicker from './TimePicker';
import styles from './help.module.css';

interface Page {
  programme: ProgrammeView;
  meetings: Slot[];
}
/** Sends one change and shows what came back. Answers whether it worked. */
type Act = (body: Record<string, unknown>, message?: string) => Promise<boolean>;
interface PartProps {
  programme: ProgrammeView;
  act: Act;
}

/** One mentoring programme, as either side sees it. */
export default function Programme({ id, back }: { id: string; back: { href: string; label: string } }) {
  const url = `/api/programmes/${id}`;
  const { data, loading, error, mutate, refetch } = useApiQuery<Page>(url);
  const toast = useToast();
  const [booking, setBooking] = useState(false);
  const link = <Link href={back.href} className={styles.back}><ArrowLeft size={15} aria-hidden /> {back.label}</Link>;
  if (error && loading) return <LoadProblem error={error} />;
  if (error) return <div className={styles.stack}>{link}<EmptyState art={<SearchX size={28} />} title="Not here" body={error} /></div>;
  if (!data) return <div className="skeleton" style={{ height: 420, maxWidth: 720 }} />;

  const act: Act = async (body, message) => {
    try {
      const next = await api.patch<Page>(url, body);
      mutate(() => next);
      if (message) toast.success(message);
      return true;
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
      return false;
    }
  };
  const { programme, meetings } = data;
  const { status, side } = programme;
  const meta = PROGRAMME_STATUS_META[status];
  const upcoming = meetings.some((slot) => slot.status === 'booked' && !slot.feedbackOpen);
  const started = status === 'active' || status === 'ended';

  return (
    <div className={styles.stack} style={{ maxWidth: 720 }}>
      {link}
      <section className={styles.card}>
        <div className={styles.byline}>
          <Avatar name={programme.with.name} image={programme.with.image} seed={programme.with._id} size={52} />
          <div className={styles.bylineText}>
            <h1 className={styles.name} style={{ fontSize: 'var(--t-xl)' }}>{side === 'mentor' ? `Mentoring ${programme.with.name}` : `${programme.with.name}, your mentor`}</h1>
            {programme.startedAt ? `${formatDate(programme.startedAt)} to ${formatDate(programme.endedAt ?? programme.dueAt!)}` : `${pluralise(programme.months, 'month')}, asked ${timeAgo(programme.createdAt as unknown as string)}`}
          </div>
          <Chip tone={meta.tone}>{meta.label}</Chip>
        </div>
        <p className={styles.words}>{programme.message}</p>
        <Moves programme={programme} act={act} />
        {status !== 'active' && <div><BlockPerson person={{ id: programme.with._id, name: programme.with.name }} onBlocked={refetch} /></div>}
      </section>

      {status === 'ended' && <Review programme={programme} act={act} />}
      <Goals programme={programme} act={act} />

      {started && (
        <section className={styles.card} aria-labelledby="meetings">
          <div className="row between gap-3 wrap">
            <h2 id="meetings" className={styles.section}>Meetings</h2>
            {status === 'active' && side === 'student' && !upcoming && <Button size="sm" variant="secondary" icon={<CalendarPlus size={15} />} onClick={() => setBooking(true)}>Book a check-in</Button>}
          </div>
          {meetings.length === 0 && <p className={styles.hint}>{side === 'student' ? 'None yet. Book the first one while it is fresh.' : `None yet. ${programme.with.name.split(' ')[0]} books them from your office hours.`}</p>}
          <SessionList slots={meetings} view={side === 'mentor' ? 'hosting' : 'bookings'} onChanged={refetch} />
        </section>
      )}
      {started && <CheckIns programme={programme} act={act} />}
      {booking && <BookDialog url={url} onClose={() => setBooking(false)} onBook={async (startAt, note) => (await act({ action: 'meet', startAt, note }, 'Booked')) && setBooking(false)} />}
    </div>
  );
}

const MOVES: ReadonlyArray<{ move: ProgrammeMove; label: string; done: string; ask?: string; primary?: boolean }> = [
  { move: 'accept', label: 'Say yes', done: 'You are their mentor', primary: true },
  { move: 'decline', label: 'Not this time', done: 'Declined', ask: 'They get this with the news, so a word about why helps.' },
  { move: 'withdraw', label: 'Withdraw', done: 'Withdrawn', ask: 'Your mentor gets the place back for someone else.' },
  { move: 'finish', label: 'Finish the programme', done: 'Finished', ask: 'Goals and check-ins stay here to read, but nothing more can be added. You will both be asked how it went.' },
];

function Moves({ programme, act }: PartProps) {
  const { confirm, dialog } = useConfirm();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const possible = MOVES.filter(({ move }) => mayMove(move, programme.side, programme.status));
  if (possible.length === 0) return null;
  const go = async ({ move, label, done, ask }: (typeof MOVES)[number]) => {
    if (move === 'decline') return setDeclining(true);
    if (ask && !(await confirm({ title: `${label}?`, body: ask, confirmLabel: label, destructive: move === 'withdraw' }))) return;
    await act({ action: 'move', move }, done);
  };
  return (
    <div className="row gap-2 wrap">
      {possible.map((entry) => <Button key={entry.move} size="sm" variant={entry.primary ? 'primary' : 'secondary'} icon={entry.move === 'finish' ? <Flag size={15} /> : undefined} onClick={() => go(entry)}>{entry.label}</Button>)}
      {dialog}
      {declining && (
        <Dialog
          open onClose={() => setDeclining(false)} title="Not this time" description={`${programme.with.name} is told straight away.`}
          footer={<><Button variant="ghost" onClick={() => setDeclining(false)}>Go back</Button><Button onClick={async () => (await act({ action: 'move', move: 'decline', reason }, 'Declined')) && setDeclining(false)}>Send</Button></>}
        >
          <Textarea label="A word about why" optional rows={3} maxLength={500} showCount value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Swamped until March. Ask me again then." />
        </Dialog>
      )}
    </div>
  );
}

function Goals({ programme: { goals, status }, act }: PartProps) {
  const [text, setText] = useState('');
  const open = status === 'active';
  return (
    <section className={styles.card} aria-labelledby="goals">
      <h2 id="goals" className={styles.section}>Goals</h2>
      {goals.length === 0 && <p className={styles.hint}>None left. Add the next one.</p>}
      <ul className={styles.goals}>
        {goals.map((goal) => (
          <li key={goal._id} className={styles.goal}>
            {open ? (
              <div className={goal.doneAt ? styles.done : undefined}>
                <Checkbox label={goal.text} checked={Boolean(goal.doneAt)} onChange={(done) => void act({ action: 'set_goal', goal: goal._id, change: done ? 'done' : 'not_done' })} />
              </div>
            ) : (
              <span>{goal.text}{goal.doneAt && <> <Chip tone="teal">Done</Chip></>}</span>
            )}
            {open && <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} aria-label={`Remove goal: ${goal.text}`} onClick={() => act({ action: 'set_goal', goal: goal._id, change: 'remove' })} />}
          </li>
        ))}
      </ul>
      {open && (
        <form className={styles.adding} onSubmit={async (event) => { event.preventDefault(); if (text.trim() && (await act({ action: 'add_goal', text }))) setText(''); }}>
          <Input label="Another goal" value={text} onChange={(event) => setText(event.target.value)} maxLength={200} />
          <Button type="submit" variant="secondary" disabled={text.trim().length < 3}>Add</Button>
        </form>
      )}
    </section>
  );
}

function CheckIns({ programme, act }: PartProps) {
  const { side, status, checkIns } = programme;
  const first = programme.with.name.split(' ')[0];
  return (
    <section className={styles.card} aria-labelledby="check-ins">
      <h2 id="check-ins" className={styles.section}>Check-ins</h2>
      {status === 'active' && side === 'student' && <Write label="How is it going?" hint={`What has moved, and where are you stuck? ${first} can answer here.`} button="Send" min={10} onSend={(note) => act({ action: 'check_in', note }, 'Sent')} />}
      {checkIns.length === 0 && (side === 'mentor' || status !== 'active') && <p className={styles.hint}>{status === 'active' ? `${first} has not checked in yet. They are reminded every two weeks.` : 'There were none.'}</p>}
      {checkIns.map((entry) => (
        <article key={entry._id} className={styles.entry}>
          <span className={styles.hint}>{timeAgo(entry.at as unknown as string)}</span>
          <p className={styles.words}>{entry.note}</p>
          {entry.reply ? (
            <p className={`${styles.words} ${styles.reply}`}>{entry.reply}</p>
          ) : (
            status === 'active' && side === 'mentor' && <Write label="Your answer" button="Answer" min={2} onSend={(reply) => act({ action: 'reply', checkIn: entry._id, reply }, 'Sent')} />
          )}
        </article>
      ))}
    </section>
  );
}

function Write({ label, hint, button, min, onSend }: { label: string; hint?: string; button: string; min: number; onSend: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const send = useAction(async () => { if (await onSend(text.trim())) setText(''); });
  return (
    <form className={styles.stack} style={{ gap: 'var(--s-3)' }} onSubmit={(event) => { event.preventDefault(); void send.run(); }}>
      <Textarea label={label} hint={hint} rows={3} maxLength={1500} value={text} onChange={(event) => setText(event.target.value)} />
      <div><Button type="submit" size="sm" loading={send.pending} disabled={text.trim().length < min || text.length > 1500}>{button}</Button></div>
    </form>
  );
}

function Review({ programme, act }: PartProps) {
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const { myReview, theirReview, side } = programme;
  const name = programme.with.name.split(' ')[0];
  return (
    <section className={styles.card} aria-labelledby="review">
      <h2 id="review" className={styles.section}>How it went</h2>
      {theirReview && <div><p className={styles.hint}>{name} gave it {theirReview.score}/5</p><p className={styles.words}>{theirReview.comment}</p></div>}
      {myReview ? (
        <div><p className={styles.hint}>You gave it {myReview.score}/5</p><p className={styles.words}>{myReview.comment}</p></div>
      ) : (
        <>
          <Banner variant="info">{name} sees what you write.</Banner>
          <div>
            <p className={styles.hint} id="score-help" style={{ marginBottom: 'var(--s-2)' }}>{side === 'student' ? 'How much did it help you?' : 'How much did they make of it?'}</p>
            <RatingInput label="Score" describedBy="score-help" value={score} onChange={setScore} />
          </div>
          <Textarea label="In a few words" rows={3} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} />
          <div><Button size="sm" disabled={!score || comment.trim().length < 10} onClick={() => act({ action: 'review', score, comment }, 'Thank you')}>Send</Button></div>
        </>
      )}
    </section>
  );
}

function BookDialog({ url, onClose, onBook }: { url: string; onClose: () => void; onBook: (startAt: string, note: string) => Promise<unknown> }) {
  const [at, setAt] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const book = useAction(async () => onBook(at!, note.trim()));
  return (
    <Dialog
      open onClose={onClose} title="Book a check-in" description="Thirty minutes, at a time your mentor is free."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => book.run()} loading={book.pending} disabled={!at}>Book it</Button></>}
    >
      <TimePicker from={`${url}?times=1`} value={at} onChange={setAt} />
      <Textarea label="What you want to cover" optional rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
    </Dialog>
  );
}
