'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Undo2 } from 'lucide-react';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Progress, Stat } from '@campus/ui/Display';
import { Select } from '@campus/ui/Field';
import { useConfirm } from '@campus/ui/useConfirm';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { FIELD_IDS, FIELDS, guessMapping, REQUIRED, type Mapping } from '@/lib/imports/fields';
import { ON_MATCH, ON_MATCH_IDS, type OnMatch } from '@/lib/imports/merge';
import type { ImportProgress } from '@/lib/imports/service';
import styles from '@/app/(app)/app.module.css';

const BUSY = { checking: 'Checking every row', importing: 'Importing', undoing: 'Undoing' } as const;
const POLL_MS = 1500;
const n = (value: number) => value.toLocaleString('en-IN');

/** One import, at whatever stage it has reached. The work is done on the server, so this page can be closed. */
export default function ImportRun({ id, onLeave }: { id: string; onLeave: () => void }) {
  const path = `/api/office/imports/${id}`;
  const { data, error, refetch, mutate } = useApiQuery<ImportProgress>(path);
  const [changing, setChanging] = useState(false);
  const { confirm, dialog } = useConfirm();
  const working = Boolean(data && data.status in BUSY && !data.failed);

  useEffect(() => {
    if (!working) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const next = await api.get<ImportProgress>(path).catch(() => null);
      if (stopped) return;
      if (next) mutate(() => next);
      timer = setTimeout(look, POLL_MS);
    };
    timer = setTimeout(look, POLL_MS);
    return () => { stopped = true; clearTimeout(timer); };
  }, [working, path, mutate]);

  const act = useAction(async (action: 'apply' | 'undo' | 'retry') => {
    if (action === 'undo' && !(await confirm({ title: 'Undo this import?', body: 'People it added are removed and changes it made are put back. Anyone who has joined since, and anything corrected by hand, is kept.', confirmLabel: 'Undo it', destructive: true }))) return;
    await api.post(path, { action });
    refetch();
  });
  const discard = useAction(async () => {
    if (!(await confirm({ title: 'Discard this upload?', body: 'Nothing has been changed yet. You would have to upload the file again.', confirmLabel: 'Discard', destructive: true }))) return;
    await api.delete(path);
    onLeave();
  });

  if (error) return <Banner variant="danger" action={<Button size="sm" variant="secondary" onClick={onLeave}>Back</Button>}>{error}</Banner>;
  if (!data) return <div className="skeleton" style={{ height: 320 }} />;
  const back = <div><Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={onLeave}>All imports</Button></div>;
  const failure = act.error ?? discard.error;
  const mapping = data.status === 'uploading' || (data.status === 'ready' && changing);

  return (
    <div className={styles.stack}>
      {failure && <Banner variant="danger">{failure}</Banner>}
      {mapping && <Columns data={data} onChecked={() => { setChanging(false); refetch(); }} onDiscard={() => discard.run()} />}

      {data.progress && (
        <section className={styles.card} aria-live="polite">
          <h2 className={styles.section}>{BUSY[data.status as keyof typeof BUSY]}</h2>
          {data.failed ? (
            <Banner variant="danger" action={<Button size="sm" loading={act.pending} onClick={() => act.run('retry')}>Carry on</Button>}>It stopped part way. Nothing is lost; it carries on from where it was.</Banner>
          ) : (
            <>
              <Progress value={data.progress.done} max={data.progress.total || 1} label={BUSY[data.status as keyof typeof BUSY]} />
              <p className={styles.hint}>{n(data.progress.done)} of {n(data.progress.total)}. You can leave this page; it carries on.</p>
            </>
          )}
        </section>
      )}

      {data.status === 'ready' && !changing && (
        <section className={styles.card}>
          <h2 className={styles.section}>What this will do</h2>
          <Counts data={data} />
          <p className={styles.hint}>{ON_MATCH[data.onMatch].label.toLowerCase().replace(/^./, (letter) => letter.toUpperCase())} for people already on your list. Nothing has changed yet.</p>
          <Problems data={data} id={id} />
          <Samples data={data} />
          <div className="row gap-2 wrap">
            <Button loading={act.pending} disabled={data.counts.new + data.counts.update === 0} onClick={() => act.run('apply')}>Import {pluralise(data.counts.new + data.counts.update, 'person', 'people')}</Button>
            <Button variant="secondary" onClick={() => setChanging(true)}>Change the columns</Button>
            <Button variant="ghost" loading={discard.pending} onClick={() => discard.run()}>Discard</Button>
          </div>
        </section>
      )}

      {(data.status === 'done' || data.status === 'undone') && (
        <section className={styles.card}>
          <h2 className={styles.section}>{data.status === 'done' ? `${data.fileName} is in` : `${data.fileName} was undone`}</h2>
          <Counts data={data} />
          <Problems data={data} id={id} />
          {data.canUndo && <div><Button variant="secondary" icon={<Undo2 size={16} />} loading={act.pending} onClick={() => act.run('undo')}>Undo this import</Button></div>}
        </section>
      )}
      {!mapping && back}
      {dialog}
    </div>
  );
}

function Counts({ data }: { data: ImportProgress }) {
  return (
    <div className={styles.stats}>
      <Stat value={data.counts.new} label="New" />
      <Stat value={data.counts.update} label="Updated" />
      <Stat value={data.counts.same} label="No change" />
      <Stat value={data.counts.repeat} label="Repeated in the file" />
      <Stat value={data.counts.problem} label="Could not be read" />
    </div>
  );
}

function Problems({ data, id }: { data: ImportProgress; id: string }) {
  if (data.counts.problem + data.counts.repeat + data.withNotes === 0) return null;
  return (
    <Banner variant="warning" title="Some rows need a look" action={<ButtonLink plain href={`/api/office/imports/${id}/problems`} download size="sm" variant="secondary" icon={<Download size={14} />}>Download them</ButtonLink>}>
      Rows that could not be read, repeats, and rows where something was left out. Fix them in the file you download and import that; nobody is added twice.
    </Banner>
  );
}

const SAMPLES = [['new', 'New people'], ['update', 'People it updates'], ['repeat', 'Repeats, which are skipped'], ['problem', 'Rows that could not be read']] as const;

function Samples({ data }: { data: ImportProgress }) {
  if (!data.samples) return null;
  const { samples } = data;
  return SAMPLES.filter(([outcome]) => samples[outcome].length > 0).map(([outcome, title]) => (
    <details key={outcome} open={outcome === 'problem'}>
      <summary style={{ cursor: 'pointer', fontWeight: 560 }}>{title}: first {samples[outcome].length}</summary>
      <ul className={styles.preview} style={{ marginTop: 'var(--s-2)', paddingLeft: 'var(--s-4)' }}>
        {samples[outcome].map((row) => (
          <li key={row.line}>Row {row.line}: {row.cells.filter(Boolean).slice(0, 5).join(' · ')}{row.notes.length > 0 && <strong> {row.notes.join('. ')}</strong>}</li>
        ))}
      </ul>
    </details>
  ));
}

/** Which column is what. Guessed from the headings, so there is usually nothing to do but look. */
function Columns({ data, onChecked, onDiscard }: { data: ImportProgress; onChecked: () => void; onDiscard: () => void }) {
  const [mapping, setMapping] = useState<Mapping>(() => (Object.keys(data.mapping).length ? data.mapping : guessMapping(data.headers)));
  const [onMatch, setOnMatch] = useState<OnMatch>(data.onMatch);
  const check = useAction(async () => {
    await api.post(`/api/office/imports/${data.id}`, { action: 'check', mapping, onMatch });
    onChecked();
  });
  const options = [{ value: '', label: 'Not in this file' }, ...data.headers.map((heading, index) => ({ value: String(index), label: heading || `Column ${index + 1}` }))];
  const missing = REQUIRED.filter((field) => mapping[field] === undefined);
  const unused = data.headers.filter((heading, index) => heading && !Object.values(mapping).includes(index));

  return (
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); void check.run(); }}>
      <div>
        <h2 className={styles.section}>Match your columns</h2>
        <p className={styles.hint}>{data.fileName}, {pluralise(data.rowCount, 'row')}. Check that each one points at the right column.</p>
      </div>
      {check.error && <Banner variant="danger">{check.error}</Banner>}
      <div className={styles.columns}>
        {FIELD_IDS.map((field) => (
          <Select
            key={field}
            label={FIELDS[field].label}
            value={mapping[field] === undefined ? '' : String(mapping[field])}
            options={options}
            error={missing.includes(field) ? 'Choose a column.' : undefined}
            onChange={(event) => {
              const next = { ...mapping };
              if (event.target.value === '') delete next[field];
              else next[field] = Number(event.target.value);
              setMapping(next);
            }}
          />
        ))}
      </div>
      {unused.length > 0 && <p className={styles.hint}>Not imported: {unused.join(', ')}.</p>}
      <Select label="If someone is already on your list" value={onMatch} hint={ON_MATCH[onMatch].hint} options={ON_MATCH_IDS.map((value) => ({ value, label: ON_MATCH[value].label }))} onChange={(event) => setOnMatch(event.target.value as OnMatch)} />
      <div className="row gap-2 wrap">
        <Button type="submit" loading={check.pending} disabled={missing.length > 0}>Check the file</Button>
        <Button variant="ghost" onClick={onDiscard}>Discard</Button>
      </div>
    </form>
  );
}
