'use client';

import { Calendar, CalendarCheck2, CalendarX2, Clock, Link2, Link2Off, MessageCircle, MessageSquareQuote, Star, UserX, Video } from 'lucide-react';
import { downloadIcs } from '@campus/core/calendar';
import { CANCELLATION_NOTICE_HOURS, rubricFor, SESSION_TYPE_META, type SlotStatus, type Tone } from '@campus/core/constants';
import { cn, formatDayLabel, formatTimeRange, hostnameOf } from '@campus/core/utils';
import Button from '../Button';
import ButtonLink from '../ButtonLink';
import BlockPerson from '../security/BlockPerson';
import { Avatar, Chip } from '../Display';
import { useNow } from '../client/hooks';
import type { Person, SessionView, Slot } from './types';
import styles from './sessions.module.css';
import { studiesLine } from '@campus/core/portals/studies';

/** What can be done to a session. Each opens its own dialog, or just happens. */
export type SlotAction = 'book' | 'cancel' | 'complete' | 'noShow' | 'move' | 'feedback' | 'withdraw' | 'link';

const STATUS: Partial<Record<SlotStatus, { label: string; tone: Tone }>> = {
  completed: { label: 'Completed', tone: 'teal' },
  cancelled: { label: 'Cancelled', tone: 'rose' },
  no_show: { label: 'No-show', tone: 'rose' },
};

/** "Alum, 2013–15", "Second year · 4.8/5 from 6 sessions · Blunt about resumes". */
function about(person: Person, asHost: boolean, alum: boolean): string {
  const who = alum ? ['Alum', person.batch].filter(Boolean).join(', ') : studiesLine({ course: person.course, year: person.year ?? 1 });
  if (!asHost) return who;
  const { sum, count } = person.mentorRating ?? { sum: 0, count: 0 };
  return [who, count > 0 && `${(sum / count).toFixed(1)}/5 from ${count} ${count === 1 ? 'session' : 'sessions'}`, !alum && person.mentorProfile?.headline].filter(Boolean).join(' · ');
}

/** "Tomorrow" when it is near, and otherwise the day of the week. The date itself is right above. */
function dayName(start: Date): string {
  const near = formatDayLabel(start);
  return /\d/.test(near) ? start.toLocaleDateString('en-IN', { weekday: 'long' }) : near;
}

interface SlotCardProps {
  slot: Slot;
  view: SessionView;
  busy: boolean;
  onAction: (action: SlotAction, slot: Slot) => void;
  /** Where to write to the other person, if this app has messages. */
  messageHref?: (person: Person) => string;
  onBlocked: () => void;
}

export default function SlotCard({ slot, view, busy, onAction, messageHref, onBlocked }: SlotCardProps) {
  const now = useNow();
  const meta = SESSION_TYPE_META[slot.sessionType];
  const start = new Date(slot.startAt);
  const started = start.getTime() < now;
  const isMentor = slot.viewerRole === 'mentor';
  const officeHours = slot.origin === 'office_hours';
  const person = isMentor ? slot.bookedBy : slot.mentor;
  const shown = person ?? slot.mentor;

  const mine = isMentor ? slot.mentorFeedback : slot.menteeFeedback;
  const theirs = isMentor ? slot.menteeFeedback : slot.mentorFeedback;
  const hoursUntil = (start.getTime() - now) / 3_600_000;
  const live = slot.status === 'booked' && !slot.feedbackOpen;
  const status = STATUS[slot.status];
  const act = (action: SlotAction) => () => onAction(action, slot);

  return (
    <article className={styles.card} aria-label={`${meta.label} with ${shown.name}`}>
      <div className={styles.when}>
        <span className={styles.month}>{start.toLocaleDateString('en-IN', { month: 'short' })}</span>
        <span className={styles.day}>{start.getDate()}</span>
        <span className={styles.label}>{dayName(start)}</span>
      </div>

      <div className={styles.main}>
        <div className={styles.top}>
          <Chip tone={meta.tone}>{meta.label}</Chip>
          <Chip outline>{formatTimeRange(slot.startAt, slot.endAt)}</Chip>
          {status && <Chip tone={status.tone}>{status.label}</Chip>}
          {live && view !== 'open' && <Chip tone="blue">Confirmed</Chip>}
          {slot.status === 'booked' && slot.feedbackOpen && <Chip tone="amber">How did it go?</Chip>}
        </div>

        <div className={styles.person}>
          <Avatar name={shown.name} image={shown.image} seed={shown._id} size={32} />
          <div style={{ minWidth: 0 }}>
            <div className={styles.name}>{shown.name}</div>
            <div className={styles.role}>{about(shown, shown === slot.mentor, officeHours && shown === slot.mentor)}</div>
          </div>
        </div>

        {slot.notes && <p className={styles.note}>{slot.notes}</p>}
        {/* The API withholds this from anyone who was not part of it. */}
        {isMentor && slot.bookingNote && <p className={styles.note}><strong>They asked for: </strong>{slot.bookingNote}</p>}
        {slot.status === 'cancelled' && slot.cancellationReason && <p className={styles.note}>{slot.cancellationReason}</p>}

        {live && (
          <div className={styles.facts}>
            {slot.meetingLink ? (
              <a href={slot.meetingLink} target="_blank" rel="noopener noreferrer" className={cn(styles.fact, styles.join)}>
                <Video size={13} aria-hidden /> Join on {hostnameOf(slot.meetingLink)}
              </a>
            ) : (
              <span className={cn(styles.fact, styles.missing)}>
                <Link2Off size={13} aria-hidden /> {isMentor ? 'No meeting link yet' : 'Host has not added a link yet'}
              </span>
            )}
            {hoursUntil > 0 && hoursUntil < CANCELLATION_NOTICE_HOURS && (
              <span className={cn(styles.fact, styles.missing)}><Clock size={13} aria-hidden /> Inside the {CANCELLATION_NOTICE_HOURS}h notice window</span>
            )}
          </div>
        )}

        {/* Rendered whole, because the rubric is the point. */}
        {theirs && (
          <div className={styles.feedback}>
            <span className="eyebrow">{isMentor ? 'How they rated the session' : 'What your mentor said'}</span>
            <div className={styles.scores}>
              {rubricFor(slot.sessionType, isMentor ? 'mentee' : 'mentor').map(({ key, label }) => (
                <span key={key} className={styles.score}>{label} <span className={styles.scoreValue}>{theirs.scores[key] ?? '—'}/5</span></span>
              ))}
            </div>
            <p className={styles.comment}>{theirs.comments}</p>
          </div>
        )}

        <div className={styles.actions}>
          {view === 'hosting' && slot.status === 'available' && (
            <>
              <Button size="sm" variant="secondary" onClick={act('move')}>Move</Button>
              <Button size="sm" variant="dangerGhost" onClick={act('withdraw')} loading={busy}>Withdraw</Button>
            </>
          )}
          {slot.feedbackOpen && !mine && (
            <Button size="sm" variant="soft" icon={<MessageSquareQuote size={15} />} onClick={act('feedback')}>Leave feedback</Button>
          )}
          {live && isMentor && started && (
            <Button size="sm" icon={<CalendarCheck2 size={15} />} onClick={act('complete')} loading={busy}>Mark complete</Button>
          )}
          {slot.status === 'booked' && isMentor && started && (
            <Button size="sm" variant="ghost" icon={<UserX size={15} />} onClick={act('noShow')}>They did not show</Button>
          )}
          {live && isMentor && !started && (
            <>
              <Button size="sm" variant={slot.meetingLink ? 'ghost' : 'secondary'} icon={<Link2 size={15} />} onClick={act('link')}>{slot.meetingLink ? 'Change link' : 'Add a link'}</Button>
              <Button size="sm" variant="secondary" onClick={act('move')}>Move</Button>
            </>
          )}
          {live && (
            <>
              <Button
                size="sm" variant="secondary" icon={<Calendar size={15} />}
                onClick={() => downloadIcs(
                  {
                    uid: `slot-${slot._id}@mbaantisocial`, title: `${meta.label} with ${shown.name}`, description: slot.notes || meta.blurb,
                    startTime: start, endTime: new Date(slot.endAt), location: slot.meetingLink || undefined,
                  },
                  `session_${slot._id}.ics`
                )}
              >
                Add to calendar
              </Button>
              <Button size="sm" variant="dangerGhost" icon={<CalendarX2 size={15} />} onClick={act('cancel')}>Cancel</Button>
            </>
          )}
          {/* A completed session is what opens a thread between two students. */}
          {slot.status === 'completed' && person && !officeHours && messageHref && (
            <ButtonLink href={messageHref(person)} size="sm" variant="secondary" icon={<MessageCircle size={14} />}>Message {person.name.split(' ')[0]}</ButtonLink>
          )}
          {view !== 'open' && person && slot.status !== 'available' && !live && <BlockPerson person={{ id: person._id, name: person.name }} onBlocked={onBlocked} />}
          {mine && <span className={cn(styles.fact, 'dim')}><Star size={13} aria-hidden /> Feedback submitted</span>}
        </div>
      </div>
      {view === 'open' && slot.status === 'available' && <div className={styles.take}><Button size="sm" onClick={act('book')} loading={busy}>Book this slot</Button></div>}
    </article>
  );
}
