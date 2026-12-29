'use client';

import { useState } from 'react';
import { fromLines } from '@campus/core/lessons/write';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import { useAction } from '@campus/ui/client/hooks';
import own from '../../teaching.module.css';
import type { Question } from './kinds';

const SAMPLE = 'How long is the first round? | 20 minutes | An hour | Five minutes | Two hours | It is short, so lead with your best project.\nYou can wear anything to the group discussion. | False';

/** Many at once, copied out of a spreadsheet. */
export default function PasteDialog({ room, onAdd, onClose }: { room: number; onAdd: (questions: Question[]) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState('');
  const { questions, trouble } = fromLines(text);
  const add = useAction(() => onAdd(questions));
  const tooMany = questions.length > room;
  return (
    <Dialog
      open wide onClose={onClose} title="Paste from a spreadsheet" description="One question to a row: the question, the right answer, up to three wrong ones, then why."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={add.pending} disabled={questions.length === 0 || tooMany} onClick={() => void add.run()}>{questions.length ? `Add ${pluralise(questions.length, 'question')}` : 'Add them'}</Button></>}
    >
      <div className="stack gap-4">
        {add.error && <Banner variant="danger">{add.error}</Banner>}
        <Textarea label="Your rows" rows={7} autoFocus hint="Copy the cells in Excel or Google Sheets and paste them here. Leave a cell empty if you have fewer wrong answers. For true or false, put that in the second column." value={text} onChange={(event) => setText(event.target.value)} />
        {!text && <div><p className={own.why}>Typing by hand? Put a bar between the columns:</p><p className={own.sample}>{SAMPLE}</p></div>}
        {tooMany && <Banner variant="warning">This lesson has room for {pluralise(room, 'more question')}. Put the rest in another lesson.</Banner>}
        {trouble.length > 0 && <Banner variant="warning" title={`${pluralise(trouble.length, 'row')} left out`}>{trouble.slice(0, 5).map(({ line, why }) => `Row ${line}: ${why}`).join(' ')}{trouble.length > 5 && ` And ${trouble.length - 5} more.`}</Banner>}
      </div>
    </Dialog>
  );
}
