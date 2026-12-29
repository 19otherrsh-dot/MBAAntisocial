'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUp, ClipboardPaste, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { UnitPage } from '@campus/core/lessons/college';
import { LIMITS } from '@campus/core/lessons/write';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import Dialog from '@campus/ui/Dialog';
import { Banner, EmptyState } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import LoadProblem from '@campus/ui/LoadProblem';
import Menu from '@campus/ui/Menu';
import { api } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useConfirm } from '@campus/ui/useConfirm';
import { Figure, Row, Rows } from '@/components/rows/Rows';
import styles from '../../../app.module.css';
import { sayShare } from '../../shares';
import own from '../../teaching.module.css';
import { inShort, KINDS, type Kind, type Question } from './kinds';
import PasteDialog from './PasteDialog';
import QuestionDialog from './QuestionDialog';

type Lesson = UnitPage['lessons'][number];

export default function LessonEditor({ params }: { params: Promise<{ id: string; lesson: string }> }) {
  const { id, lesson: key } = use(params);
  const { data, error, refetch } = useApiQuery<UnitPage>(`/api/teaching/${id}`);
  if (!data) return error ? <><LoadProblem error={error} /><ButtonLink href="/teaching" variant="secondary">Back to lessons</ButtonLink></> : <div className="skeleton" style={{ height: 420 }} />;
  const lesson = data.lessons.find((each) => each.key === key);
  if (!lesson) return <EmptyState title="That lesson does not exist" body="Someone may have deleted it." action={<ButtonLink href={`/teaching/${id}`}>Back to the unit</ButtonLink>} />;
  return <Editor unit={data} lesson={lesson} onChanged={refetch} />;
}

type Open = { kind: 'pick' } | { kind: 'paste' } | { kind: 'name' } | { kind: 'question'; question: Question; at: number | null } | null;

/** Every change is saved as it is made, so there is nothing to forget. */
function Editor({ unit, lesson, onChanged }: { unit: UnitPage; lesson: Lesson; onChanged: () => void }) {
  const [open, setOpen] = useState<Open>(null);
  const { confirm, dialog } = useConfirm();
  const questions = lesson.exercises as Question[];
  const room = LIMITS.questions - questions.length;

  const save = async (change: { title?: string; exercises?: Question[] }) => {
    await api.put(`/api/teaching/${unit._id}/lessons/${lesson.key}`, { title: lesson.title, exercises: questions, ...change });
    setOpen(null);
    onChanged();
  };
  const now = useButtonAction((exercises: Question[]) => save({ exercises }));
  const move = (from: number, by: -1 | 1) => { const next = [...questions]; [next[from], next[from + by]] = [next[from + by], next[from]]; void now.run(next); };
  const remove = async (at: number) => { if (await confirm({ title: 'Delete this question?', body: inShort(questions[at]), confirmLabel: 'Delete', destructive: true })) void now.run(questions.filter((_, index) => index !== at)); };

  return (
    <>
      <Link href={`/teaching/${unit._id}`} className={own.back}><ArrowLeft size={15} aria-hidden /> {unit.title}</Link>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>{lesson.title}</h2>
          <p className={styles.pageSubtitle}>{pluralise(questions.length, 'question')}{unit.live && lesson.ready ? '. Students see every change within a minute.' : ''}</p>
        </div>
        <div className="row gap-2 wrap">
          <Button variant="secondary" icon={<Pencil size={15} />} onClick={() => setOpen({ kind: 'name' })}>Rename</Button>
          {questions.length > 0 && <ButtonLink icon={<Play size={16} />} href={`/learn/try/${unit._id}/${lesson.key}`}>Try it</ButtonLink>}
        </div>
      </div>

      {questions.length === 0 ? <Picker onPick={(kind) => setOpen({ kind: 'question', question: KINDS[kind].blank(), at: null })} /> : (
        <Rows label="Questions">
          {questions.map((question, at) => {
            const share = question.key ? lesson.figures?.right[question.key] : undefined;
            return (
              <Row
                key={question.key ?? at} lead={<span className={own.number} aria-hidden>{at + 1}</span>} name={inShort(question)} title={inShort(question)} meta={KINDS[question.kind].label}
                aside={(
                  <div className="row gap-2">
                    {share !== undefined && <Figure value={sayShare(share)} note="right first time" />}
                    <Button size="sm" variant="secondary" aria-label={`Change question ${at + 1}`} onClick={() => setOpen({ kind: 'question', question, at })}>Change</Button>
                    <Menu label={`More for question ${at + 1}`} items={[
                      ...(at > 0 ? [{ label: 'Move up', icon: <ArrowUp size={15} />, onSelect: () => move(at, -1) }] : []),
                      ...(at < questions.length - 1 ? [{ label: 'Move down', icon: <ArrowDown size={15} />, onSelect: () => move(at, 1) }] : []),
                      { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onSelect: () => void remove(at) },
                    ]} />
                  </div>
                )}
              >
                {question.why && <p className={own.why}>{question.why}</p>}
              </Row>
            );
          })}
        </Rows>
      )}
      {room > 0 && (
        <div className="row gap-2 wrap">
          {questions.length > 0 && <Button icon={<Plus size={16} />} onClick={() => setOpen({ kind: 'pick' })}>Add a question</Button>}
          <Button variant="secondary" icon={<ClipboardPaste size={16} />} onClick={() => setOpen({ kind: 'paste' })}>Paste from a spreadsheet</Button>
        </div>
      )}

      {open?.kind === 'pick' && <Dialog open wide onClose={() => setOpen(null)} title="What kind of question?"><Picker onPick={(kind) => setOpen({ kind: 'question', question: KINDS[kind].blank(), at: null })} /></Dialog>}
      {open?.kind === 'question' && <QuestionDialog key={open.question.key ?? 'new'} question={open.question} onClose={() => setOpen(null)} onSave={(question) => save({ exercises: open.at === null ? [...questions, question] : questions.map((each, index) => (index === open.at ? question : each)) })} />}
      {open?.kind === 'paste' && <PasteDialog room={room} onClose={() => setOpen(null)} onAdd={(more) => save({ exercises: [...questions, ...more] })} />}
      {open?.kind === 'name' && <Rename title={lesson.title} onClose={() => setOpen(null)} onSave={(title) => save({ title })} />}
      {dialog}
    </>
  );
}

function Picker({ onPick }: { onPick: (kind: Kind) => void }) {
  return (
    <div className={own.kinds}>
      {(Object.keys(KINDS) as Kind[]).map((kind) => { const { label, hint, icon: Icon } = KINDS[kind]; return <button key={kind} type="button" className={own.kind} onClick={() => onPick(kind)}><Icon size={22} aria-hidden /><strong>{label}</strong><span>{hint}</span></button>; })}
    </div>
  );
}

function Rename({ title, onSave, onClose }: { title: string; onSave: (title: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(title);
  const save = useAction(() => onSave(name));
  return (
    <Dialog open onClose={onClose} title="Rename the lesson" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} disabled={!name.trim()} onClick={() => void save.run()}>Save</Button></>}>
      <div className="stack gap-4">{save.error && <Banner variant="danger">{save.error}</Banner>}<Input label="Name" autoFocus maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></div>
    </Dialog>
  );
}
