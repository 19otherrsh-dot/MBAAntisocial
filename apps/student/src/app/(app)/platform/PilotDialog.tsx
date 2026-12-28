'use client';

import { useState } from 'react';
import type { Pilot } from '@campus/core/models/Institute';
import type { PilotProgress, Verdict } from '@campus/core/reporting/pilot';
import { dayKey } from '@campus/core/time';
import type { Tone } from '@campus/core/constants';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, Progress } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import collegeStyles from '@/components/college/college.module.css';
import styles from '../app.module.css';
import { errorFor, type CollegeRow } from './college-form';

type Stored = Omit<Pilot, 'startedAt'> & { startedAt: string };
interface PilotData {
  pilot: Stored | null;
  progress: PilotProgress | null;
}

const VERDICTS: Record<Verdict, { label: string; tone: Tone }> = {
  met: { label: 'Reached', tone: 'teal' },
  not_yet: { label: 'Not yet', tone: 'amber' },
  too_early: { label: 'Too early', tone: 'slate' },
};
const GOALS: ReadonlyArray<{ id: keyof Pilot['goals']; label: string }> = [
  { id: 'joined', label: 'Join, of those with an email (%)' },
  { id: 'returned', label: 'Come back within 30 days (%)' },
  { id: 'answered', label: 'Requests answered in 7 days (%)' },
];

/** How a college’s trial is going, and what it is being held to. */
export default function PilotDialog({ college, onClose }: { college: CollegeRow; onClose: () => void }) {
  const { data, error, refetch } = useApiQuery<PilotData>('/api/platform/pilot', { id: college.id! });
  const [editing, setEditing] = useState(false);
  const saved = () => {
    setEditing(false);
    refetch();
  };
  return (
    <Dialog open wide onClose={onClose} title={`${college.name}: pilot`} description="Counts only. You do not see who they are.">
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 260 }} />}
      {data && (editing || !data.pilot ? <PilotForm college={college} pilot={data.pilot} onSaved={saved} /> : <Results progress={data.progress!} onEdit={() => setEditing(true)} />)}
    </Dialog>
  );
}

function when(day: number, days: number): string {
  if (day === 0) return 'It has not started yet.';
  return day > days ? `It ran for ${pluralise(days / 7, 'week')} and is over. These figures are up to today.` : `Day ${day} of ${days}.`;
}

function Results({ progress, onEdit }: { progress: PilotProgress; onEdit: () => void }) {
  const { measures, alone, day, days } = progress;
  return (
    <div className="stack gap-5">
      <p>{when(day, days)}</p>
      {measures.map((measure) => (
        <div key={measure.id} className="stack gap-2">
          <div className="row gap-3">
            <strong className="grow">{measure.label}</strong>
            <Chip tone={VERDICTS[measure.verdict].tone}>{VERDICTS[measure.verdict].label}</Chip>
          </div>
          <Progress value={measure.percent ?? 0} max={100} label={measure.label} />
          <span className={styles.boardSub}>
            {measure.percent === null ? 'Nobody to count yet.' : `${measure.percent}%: ${measure.count.toLocaleString('en-IN')} of ${measure.of.toLocaleString('en-IN')}.`} The goal is {measure.goal}%.
          </span>
        </div>
      ))}
      <div className="stack gap-2">
        <div className="row gap-3">
          <strong className="grow">Staff run it on their own</strong>
          <Chip tone={VERDICTS[alone.verdict].tone}>{VERDICTS[alone.verdict].label}</Chip>
        </div>
        <span className={styles.boardSub}>
          In the last four weeks their staff did {pluralise(alone.byStaff, 'thing')} in the log, and the platform team stepped in {pluralise(alone.byPlatform, 'time')}. Calls and messages to you are not counted.
        </span>
      </div>
      <div><Button variant="secondary" onClick={onEdit}>Change the goals</Button></div>
    </div>
  );
}

function PilotForm({ college, pilot, onSaved }: { college: CollegeRow; pilot: Stored | null; onSaved: () => void }) {
  const [form, setForm] = useState({
    startedAt: dayKey(pilot ? new Date(pilot.startedAt) : new Date()), weeks: String(pilot?.weeks ?? ''),
    goals: { joined: String(pilot?.goals.joined ?? ''), returned: String(pilot?.goals.returned ?? ''), answered: String(pilot?.goals.answered ?? '') },
  });
  const send = (value: typeof form | null) => async () => {
    await api.patch('/api/platform', { action: 'pilot', id: college.id, pilot: value });
    onSaved();
  };
  const save = useAction(send(form));
  const end = useAction(send(null));
  const problem = (field: string) => errorFor(Object.fromEntries(Object.entries(save.fieldErrors).map(([key, message]) => [key.replace(/^pilot\./, ''), message])), field);
  const digits = (value: string) => value.replace(/\D/g, '');
  return (
    <form className="stack gap-4" noValidate onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
      {!pilot && <p>Agree with the college what would make this worth carrying on with, before it starts. Then nobody argues about it afterwards.</p>}
      {[save.error, end.error].filter(Boolean).map((message) => <Banner key={message} variant="danger">{message}</Banner>)}
      <div className={styles.checkGrid}>
        <Input label="Starts" type="date" value={form.startedAt} onChange={(event) => setForm({ ...form, startedAt: event.target.value })} error={problem('startedAt')} />
        <Input label="Weeks" inputMode="numeric" value={form.weeks} onChange={(event) => setForm({ ...form, weeks: digits(event.target.value) })} error={problem('weeks')} />
      </div>
      <fieldset className={collegeStyles.group}>
        <legend>What share should</legend>
        <div className={styles.checkGrid}>
          {GOALS.map(({ id, label }) => (
            <Input key={id} label={label} inputMode="numeric" value={form.goals[id]} onChange={(event) => setForm({ ...form, goals: { ...form.goals, [id]: digits(event.target.value) } })} error={problem(`goals.${id}`)} />
          ))}
        </div>
      </fieldset>
      <div className="row gap-3 wrap">
        <Button type="submit" loading={save.pending} disabled={end.pending}>{pilot ? 'Save' : 'Start the pilot'}</Button>
        {pilot && <Button variant="ghost" onClick={() => end.run()} loading={end.pending} disabled={save.pending}>Stop tracking it</Button>}
      </div>
    </form>
  );
}
