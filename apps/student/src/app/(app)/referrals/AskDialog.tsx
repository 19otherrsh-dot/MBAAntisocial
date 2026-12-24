'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { BoardOpening } from '@campus/core/referrals/service';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Select, Textarea } from '@campus/ui/Field';
import { api } from '@campus/ui/client/api';
import { useAction } from '@campus/ui/client/hooks';
import { useCv } from '../cv/useCv';
import { UploadCv, useCvs } from './Cvs';

/** What can go with a request: a version from the studio, printed as it is now, or a PDF they uploaded. */
interface Choice {
  value: string;
  label: string;
  send: { version: string } | { cv: string };
}

export default function AskDialog({ opening, onClose, onAsked }: { opening: BoardOpening; onClose: () => void; onAsked: () => void }) {
  const { data: uploaded, mutate } = useCvs();
  const { data: studio } = useCv();
  const [picked, setPicked] = useState('');
  const [note, setNote] = useState('');
  const loaded = uploaded && studio;
  const versions: Choice[] = (studio?.content.entries.length ? studio.versions : [])
    // The one made for this kind of role goes first.
    .toSorted((a, b) => Number(b.track === opening.track) - Number(a.track === opening.track))
    .map((version) => ({ value: version._id, label: `${version.name}, from your CV studio`, send: { version: version._id } }));
  const choices: Choice[] = [...versions, ...(uploaded?.cvs ?? []).map((cv) => ({ value: cv._id, label: cv.name, send: { cv: cv._id } }))];
  const choice = choices.find(({ value }) => value === picked) ?? choices[0];
  const ask = useAction(async () => {
    await api.post('/api/referrals', { opening: opening._id, note, ...choice.send });
    onAsked();
  });
  return (
    <Dialog
      open onClose={onClose} title="Ask for a referral" description={`${opening.title} at ${opening.company}, through ${opening.author.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={ask.pending}>Cancel</Button>
          <Button onClick={() => ask.run()} loading={ask.pending} disabled={!choice || note.trim().length < 40}>Send request</Button>
        </>
      }
    >
      {ask.error && Object.keys(ask.fieldErrors).length === 0 && <Banner variant="danger">{ask.error}</Banner>}
      <Textarea
        label="Why are you right for this?" rows={5} maxLength={1000} showCount value={note} onChange={(event) => setNote(event.target.value)} error={ask.fieldErrors.note}
        hint="They are putting their name to it. Two or three facts beat enthusiasm."
      />
      {!loaded ? <div className="skeleton" style={{ height: 60 }} /> : choice && (
        <Select label="CV to send" value={choice.value} onChange={(event) => setPicked(event.target.value)} options={choices} error={ask.fieldErrors.cv} />
      )}
      {loaded && uploaded.cvs.length < 3 && <UploadCv variant="secondary" onUploaded={(added) => { mutate((current) => ({ cvs: [added, ...current.cvs] })); setPicked(added._id); }} />}
      {loaded && versions.length === 0 && <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>Or write one in the <Link href="/cv" style={{ textDecoration: 'underline' }}>CV studio</Link>.</p>}
      <p className="dim" style={{ fontSize: 'var(--t-xs)' }}>{opening.author.name} can open your CV until this request is over.</p>
    </Dialog>
  );
}
