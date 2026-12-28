'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Clock, MapPin, Pencil, Users } from 'lucide-react';
import { KIND_META, type PracticeStatus } from '@campus/core/practice/kinds';
import type { PracticePage } from '@campus/core/practice/service';
import { formatDateTime, hostnameOf, pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Avatar, Banner, Chip, EmptyState } from '@campus/ui/Display';
import Markdown from '@campus/ui/Markdown';
import { useToast } from '@campus/ui/Toast';
import LoadProblem from '@campus/ui/LoadProblem';
import { api, errorMessage } from '@campus/ui/client/api';
import { useConfirm } from '@campus/ui/useConfirm';
import ReportButton from '@/components/report/ReportButton';
import { useLive, useSeconds } from '@/lib/client/live';
import page from '../../app.module.css';
import ChangeDialog from '../ChangeDialog';
import RateForm from '../RateForm';
import Scores from '../Scores';
import styles from '../practice.module.css';

type Dated = 'startsAt' | 'now' | 'closesAt' | 'phase';
/** As it arrives: dates are text. */
export type Practice = Omit<PracticePage, Dated> & { startsAt: string; now: string; closesAt: string | null; phase: (Omit<NonNullable<PracticePage['phase']>, 'endsAt'> & { endsAt: string }) | null };

export default function PracticeRoom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, refused, missed, setData } = useLive<Practice>(`/api/practice/${id}`, 5000);
  if (refused && !data) return <EmptyState title="That practice does not exist" body="It may have been set up at another college." action={<ButtonLink href="/practice">See what is on</ButtonLink>} />;
  if (!data) return missed ? <LoadProblem error={missed} /> : <div className="skeleton" style={{ height: 420 }} />;
  return <Room data={data} onChange={setData} />;
}

function Room({ data, onChange }: { data: Practice; onChange: (data: Practice) => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState('');
  const [changing, setChanging] = useState(false);
  const meta = KIND_META[data.kind];
  const act = async (action: string) => {
    setBusy(action);
    try {
      onChange(await api.patch<Practice>(`/api/practice/${data._id}`, { action }));
    } catch (caught) {
      toast.error('That did not work', errorMessage(caught));
    } finally {
      setBusy('');
    }
  };
  const callOff = async () => {
    if (await confirm({ title: 'Call it off?', body: 'Everyone who joined is told.', confirmLabel: 'Call it off', destructive: true })) await act('cancel');
  };
  const finish = async () => {
    if (await confirm({ title: 'Finish early?', body: 'You all go straight to marking each other.', confirmLabel: 'Finish' })) await act('end');
  };
  const button = (action: string, label: string, variant: 'primary' | 'secondary' | 'ghost' = 'primary') => <Button variant={variant} loading={busy === action} disabled={busy !== ''} onClick={() => act(action)}>{label}</Button>;
  const here = data.members.filter((member) => member.here).length;

  return (
    <>
      <div className={page.pageHead}>
        <div>
          <Link href="/practice" className={page.panelLink}><ArrowLeft size={13} /> Group practice</Link>
          <h2 className={page.pageTitle}>{meta.label}</h2>
          <p className={page.pageSubtitle}>{formatDateTime(data.startsAt)}, {pluralise(data.minutes, 'minute')}</p>
        </div>
        <div className="row gap-2 wrap">
          {data.status === 'open' && !data.joined && (data.taken < data.seats ? button('join', 'Join') : <Chip tone="slate">Full</Chip>)}
          {data.status === 'open' && data.joined && !data.hosting && button('leave', 'Leave', 'ghost')}
          {data.status === 'open' && data.hosting && <><Button variant="ghost" onClick={callOff} disabled={busy !== ''}>Call it off</Button><Button variant="secondary" icon={<Pencil size={14} />} onClick={() => setChanging(true)}>Change</Button></>}
          {data.status === 'running' && data.hosting && <Button variant="secondary" onClick={finish} disabled={busy !== ''}>Finish early</Button>}
          {!data.hosting && data.title && <ReportButton type="practice" target={data._id} what="this practice" />}
        </div>
      </div>

      <div className={styles.columns}>
        <div className="stack gap-4">
          <section className={styles.card} aria-label="Topic">
            {data.phase && <Countdown phase={data.phase} serverNow={data.now} steps={meta.phases(data.minutes)} />}
            <p className={styles.topic}>{data.title || 'The topic is drawn when you start.'}</p>
            {data.prompt && <p className={styles.prose}>{data.prompt}</p>}
            {data.status === 'open' && <Waiting data={data} here={here} busy={busy !== ''} onAct={act} />}
            {data.status === 'cancelled' && <Banner variant="warning">This was called off.</Banner>}
            {data.status === 'missed' && <Banner variant="info">Nobody started this one. <Link href="/practice" style={{ textDecoration: 'underline' }}>Find another</Link>.</Banner>}
          </section>
          {data.notes && (
            <details className={styles.card} open={data.status === 'running'}>
              <summary className={styles.title}>{data.status === 'running' ? 'For your eyes only: what to give them, if they ask' : 'What a good answer does'}</summary>
              <Markdown className={styles.prose}>{data.notes}</Markdown>
            </details>
          )}
          {data.status === 'rating' && data.toRate.length > 0 && <RateForm data={data} onDone={onChange} />}
          {data.status === 'rating' && data.toRate.length === 0 && <Banner variant="info">Your marks appear when everyone has given theirs{data.closesAt && `, or on ${formatDateTime(data.closesAt)} at the latest`}. {data.marked.done} of {data.marked.of} so far.</Banner>}
          {data.status === 'finished' && <Feedback data={data} />}
        </div>

        <section className={styles.card} aria-labelledby="people">
          <h3 className={styles.title} id="people">{data.status === 'open' ? `${data.taken} of ${data.seats} joined` : `${here} took part`}</h3>
          <ul className={styles.people}>
            {data.members.filter((member) => data.status === 'open' || member.here).map((member) => (
              <li key={member._id} className={styles.person}>
                <Avatar name={member.name} image={member.image} seed={member._id} size={28} />
                <span className="grow truncate">{member.name}{member.host && <span className="dim">, running it</span>}</span>
                {data.status === 'open' && member.here && <Chip tone="teal" icon={<Check size={11} aria-hidden />}>Here</Chip>}
              </li>
            ))}
          </ul>
          {data.place ? <Place place={data.place} /> : <p className={styles.note}>Join to see where it is.</p>}
        </section>
      </div>
      {changing && <ChangeDialog data={data} onClose={() => setChanging(false)} onChanged={(next) => { setChanging(false); onChange(next); }} />}
      {dialog}
    </>
  );
}

function Place({ place }: { place: string }) {
  return (
    <p className={`${styles.note} row gap-2`} style={{ overflowWrap: 'anywhere' }}>
      <MapPin size={14} aria-hidden style={{ flexShrink: 0 }} />
      {place.startsWith('https://') ? <a href={place} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>Join on {hostnameOf(place)}</a> : place}
    </p>
  );
}

function Waiting({ data, here, busy, onAct }: { data: Practice; here: number; busy: boolean; onAct: (action: string) => void }) {
  if (!data.joined) return <p className={styles.note}>{KIND_META[data.kind].blurb}</p>;
  const short = data.quorum - here;
  return (
    <div className="stack gap-3">
      {data.canArrive && <div><Button icon={<Check size={15} />} disabled={busy} onClick={() => onAct('here')}>I am here</Button></div>}
      {data.canStart ? (
        <>
          <p className={styles.note} role="status"><Users size={13} aria-hidden style={{ display: 'inline', marginRight: 4 }} />{short > 0 ? `Waiting for ${short} more to say they are here.` : 'Enough of you are here.'}</p>
          <div><Button disabled={busy || short > 0} onClick={() => onAct('start')}>Start the clock</Button></div>
        </>
      ) : (
        <p className={styles.note}><Clock size={13} aria-hidden style={{ display: 'inline', marginRight: 4 }} />{data.hosting || !data.members.some((member) => member.here) ? 'Come back within half an hour of the start and say you are here.' : `Waiting for ${data.host.name} to start.`}</p>
      )}
    </div>
  );
}

/** Everyone's clock agrees with the server's, whatever their own says. */
function Countdown({ phase, serverNow, steps }: { phase: NonNullable<Practice['phase']>; serverNow: string; steps: ReadonlyArray<{ id: string; label: string }> }) {
  const now = useSeconds();
  // How far this device's clock is out, fixed when the answer arrived.
  const [behind, setBehind] = useState({ at: '', by: 0 });
  if (behind.at !== serverNow) setBehind({ at: serverNow, by: new Date(serverNow).getTime() - now });
  const left = Math.max(0, Math.round((new Date(phase.endsAt).getTime() - (now + behind.by)) / 1000));
  return (
    <div className="stack gap-3">
      <ol className={styles.steps}>{steps.map((step) => <li key={step.id} className={step.id === phase.id ? styles.stepOn : undefined} aria-current={step.id === phase.id ? 'step' : undefined}>{step.label}</li>)}</ol>
      <div className={`${styles.clock} ${left <= 30 ? styles.clockLow : ''}`} role="timer" aria-label="Time left">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
      <p className={styles.note} aria-live="polite"><strong>{phase.label}.</strong> {phase.hint}</p>
    </div>
  );
}

function Feedback({ data }: { data: Practice }) {
  const { feedback } = data;
  if (!feedback) return null;
  if (feedback.locked) return <Banner variant="info">You did not mark the others in time, so your own marks stay closed. Next time.</Banner>;
  if (feedback.from === 0) return data.toRate.length === 0 && KIND_META[data.kind].led && data.hosting ? <Banner variant="success">Thanks for running it. Whoever has the answers is not marked.</Banner> : <Banner variant="info">Nobody left marks for you this time.</Banner>;
  return (
    <section className={styles.card} aria-labelledby="feedback">
      <div><h3 className={styles.title} id="feedback">What they thought</h3><p className={styles.note}>From {pluralise(feedback.from, 'person', 'people')}.</p></div>
      <Scores rows={feedback.scores.map(({ key, label, average }) => ({ key, label, value: average }))} />
      {feedback.notes.length > 0 && (
        <ul className={styles.people} aria-label="Notes">
          {feedback.notes.map((note) => <li key={note._id} className={page.slotNote}><span className="row gap-2"><span className="grow">{note.text}</span><ReportButton type="practice_note" target={note._id} what="this note" note="A moderator can see who wrote it. You will not be told." /></span></li>)}
        </ul>
      )}
    </section>
  );
}

export type { PracticeStatus };
