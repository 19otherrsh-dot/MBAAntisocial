'use client';

import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { GAP } from '@campus/core/lessons/types';
import { exerciseSchema, LIMITS } from '@campus/core/lessons/write';
import { cn } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Segmented } from '@campus/ui/Display';
import { Input, Textarea } from '@campus/ui/Field';
import { useAction } from '@campus/ui/client/hooks';
import own from '../../teaching.module.css';
import { KINDS, type Question } from './kinds';

type Problems = Record<string, string>;

const swap = <T,>(all: readonly T[], at: number, value: T): T[] => all.map((each, index) => (index === at ? value : each));
/** Empty lines at the end are lines nobody needed. */
const filled = (question: Question): Question => {
  if (question.kind === 'match') return { ...question, pairs: question.pairs.filter(([left, right]) => left.trim() || right.trim()) };
  if (question.kind === 'order') return { ...question, steps: question.steps.filter((step) => step.trim()) };
  return question.kind === 'judge' ? question : { ...question, options: question.options.filter((option, index) => index === 0 || option.trim()) };
};

interface LinesProps { legend: string; lines: readonly string[]; most: number; least: number; label: (index: number) => string; mark: (index: number) => React.ReactNode; right?: (index: number) => boolean; add: string; onChange: (lines: string[]) => void }
/** So many short answers, one to a line. */
function Lines({ legend, lines, most, least, label, mark, right, add, onChange }: LinesProps) {
  return (
    <fieldset className={own.lines}>
      <legend>{legend}</legend>
      {lines.map((line, index) => (
        <div key={index} className={own.lineRow}>
          <span className={cn(own.mark, right?.(index) && own.markRight)} aria-hidden>{mark(index)}</span>
          <Input aria-label={label(index)} maxLength={120} value={line} onChange={(event) => onChange(swap(lines, index, event.target.value))} />
          {lines.length > least && index > 0 && <Button variant="ghost" size="sm" icon={<X size={16} />} aria-label={`Take away ${label(index).toLowerCase()}`} onClick={() => onChange(lines.filter((_, each) => each !== index))} />}
        </div>
      ))}
      {lines.length < most && <div><Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => onChange([...lines, ''])}>{add}</Button></div>}
    </fieldset>
  );
}

const Answers = ({ options, onChange }: { options: string[]; onChange: (options: string[]) => void }) => (
  <Lines
    legend="Answers" lines={options} most={LIMITS.options} least={2} add="Another wrong answer" onChange={onChange}
    label={(index) => (index === 0 ? 'The right answer' : `Wrong answer ${index}`)} mark={(index) => (index === 0 ? <Check size={15} strokeWidth={3} /> : <X size={14} />)} right={(index) => index === 0}
  />
);

/** Writes one question. The form follows the kind. */
export default function QuestionDialog({ question, onSave, onClose }: { question: Question; onSave: (question: Question) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState(question);
  const [problems, setProblems] = useState<Problems>({});
  const save = useAction(async (checked: Question) => onSave(checked));
  const isNew = !question.key;
  const { label, hint } = KINDS[draft.kind];

  const submit = () => {
    const read = exerciseSchema.safeParse(filled(draft));
    if (read.success) { setProblems({}); return void save.run(read.data); }
    setProblems(Object.fromEntries(read.error.issues.map(({ path, message }) => [String(path[0] ?? ''), message])));
  };
  const under = (name: string) => problems[name] && <p className={own.wrong} role="alert">{problems[name]}</p>;

  return (
    <Dialog
      open wide onClose={onClose} title={isNew ? label : `Change: ${label.toLowerCase()}`} description={hint}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={submit}>{isNew ? 'Add it' : 'Save'}</Button></>}
    >
      <div className="stack gap-4">
        {save.error && <Banner variant="danger">{save.error}</Banner>}
        {draft.kind === 'judge' ? (
          <>
            <Textarea label="The statement" rows={2} maxLength={240} autoFocus value={draft.say} error={problems.say} onChange={(event) => setDraft({ ...draft, say: event.target.value })} />
            <Segmented ariaLabel="Whether it is true" value={draft.so ? 'true' : 'false'} onChange={(so) => setDraft({ ...draft, so: so === 'true' })} options={[{ value: 'true', label: 'It is true' }, { value: 'false', label: 'It is false' }]} />
          </>
        ) : draft.kind === 'fill' ? (
          <>
            <Textarea label="The sentence" rows={2} maxLength={240} autoFocus hint={`Write ${GAP} (three underscores) where the word is missing.`} value={draft.text} error={problems.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
            <Answers options={draft.options} onChange={(options) => setDraft({ ...draft, options })} />
            {under('options')}
          </>
        ) : (
          <Textarea label={draft.kind === 'choose' ? 'The question' : 'What to do'} rows={2} maxLength={240} autoFocus placeholder={draft.kind === 'match' ? 'Match each round to what it tests.' : draft.kind === 'order' ? 'Put the season in order.' : undefined} value={draft.ask} error={problems.ask} onChange={(event) => setDraft({ ...draft, ask: event.target.value })} />
        )}
        {draft.kind === 'choose' && <><Answers options={draft.options} onChange={(options) => setDraft({ ...draft, options })} />{under('options')}</>}
        {draft.kind === 'order' && (
          <>
            <Lines legend="Steps, in the right order" lines={draft.steps} most={LIMITS.steps} least={3} add="Another step" label={(index) => `Step ${index + 1}`} mark={(index) => index + 1} onChange={(steps) => setDraft({ ...draft, steps })} />
            {under('steps')}
          </>
        )}
        {draft.kind === 'match' && (
          <fieldset className={own.lines}>
            <legend>Pairs</legend>
            {draft.pairs.map(([left, right], index) => (
              <div key={index} className={own.pairRow}>
                <Input aria-label={`Pair ${index + 1}, first half`} maxLength={120} value={left} onChange={(event) => setDraft({ ...draft, pairs: swap(draft.pairs, index, [event.target.value, right]) })} />
                <Input aria-label={`Pair ${index + 1}, second half`} maxLength={120} value={right} onChange={(event) => setDraft({ ...draft, pairs: swap(draft.pairs, index, [left, event.target.value]) })} />
                <Button variant="ghost" size="sm" icon={<X size={16} />} aria-label={`Take away pair ${index + 1}`} disabled={draft.pairs.length <= 3} onClick={() => setDraft({ ...draft, pairs: draft.pairs.filter((_, each) => each !== index) })} />
              </div>
            ))}
            {draft.pairs.length < LIMITS.pairs && <div><Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => setDraft({ ...draft, pairs: [...draft.pairs, ['', '']] })}>Another pair</Button></div>}
            {under('pairs')}
          </fieldset>
        )}
        <Textarea label="Why" optional rows={2} maxLength={300} hint="Shown after they answer, right or wrong. One or two sentences they will remember." value={draft.why} error={problems.why} onChange={(event) => setDraft({ ...draft, why: event.target.value })} />
      </div>
    </Dialog>
  );
}
