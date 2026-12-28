'use client';

import { useState } from 'react';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import { useViewer } from '@/lib/client/viewer';
import type { ChapterView } from '@/lib/people/chapters';
import styles from '@/app/(app)/app.module.css';
import Head from './office/Head';
import PersonPicker, { type Picked } from './office/PersonPicker';

export default function ChapterPage({ id }: { id: string }) {
  const viewer = useViewer();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data: chapter, error, refetch } = useApiQuery<ChapterView>(`/api/chapters/${id}`);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  if (error) return <LoadProblem error={error} />;
  if (!chapter) return <div className="skeleton" style={{ height: 300 }} />;

  const attempt = (work: Promise<unknown>, done: string) => work.then(() => { toast.success(done); refetch(); }, (caught) => toast.error('That did not go through', errorMessage(caught)));
  const toggle = () => attempt(api.post('/api/chapters', { id, joined: !chapter.joined }), chapter.joined ? 'You have left' : 'You have joined');
  const removeLead = async (lead: ChapterView['leads'][number]) => {
    if (await confirm({ title: `Stop ${lead.name} leading ${chapter.name}?`, body: 'They stay a member of it, and can no longer run its events.', confirmLabel: 'Remove as lead', destructive: true })) await attempt(api.patch('/api/office/chapters', { id, user: lead.id, leads: false }), 'Removed');
  };

  return (
    <>
      <Head title={chapter.name} body={pluralise(chapter.members, 'member')}>
        {viewer.isAlum && <Button variant={chapter.joined ? 'secondary' : 'primary'} onClick={toggle}>{chapter.joined ? 'Leave' : 'Join'}</Button>}
        {chapter.canManage && <ButtonLink href="/organise" variant="secondary">Run events</ButtonLink>}
      </Head>
      <div className={styles.narrow}>
        <section className={styles.card} aria-labelledby="about">
          <div className={styles.cardHead}><h2 id="about" className={styles.section}>About</h2>{chapter.canManage && <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}</div>
          <p className={styles.hint}>{chapter.about || 'Nothing written yet.'}</p>
        </section>
        <section className={styles.card} aria-labelledby="leads">
          <div className={styles.cardHead}><h2 id="leads" className={styles.section}>Led by</h2>{viewer.isOffice && <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>Add a lead</Button>}</div>
          {chapter.leads.length === 0 && <p className={styles.hint}>{viewer.isOffice ? 'Nobody yet. A lead can describe the chapter and run free events for it, and nothing else.' : 'The alumni office looks after this one.'}</p>}
          {chapter.leads.map((lead) => (
            <div key={lead.id} className="row gap-3 wrap">
              <span className="grow">{lead.name} <span className={styles.hint}>class of {lead.gradYear}</span></span>
              {viewer.isOffice && <Button size="sm" variant="ghost" aria-label={`Stop ${lead.name} leading`} onClick={() => removeLead(lead)}>Remove</Button>}
            </div>
          ))}
        </section>
        <section className={styles.card} aria-labelledby="members">
          <h2 id="members" className={styles.section}>Members</h2>
          <p className={styles.hint}>{chapter.unlisted > 0 ? `${pluralise(chapter.unlisted, 'member')} chose not to be in the directory.` : 'Everyone here is in the directory.'}</p>
          <div><ButtonLink href={`/directory?chapter=${id}`} variant="secondary">See members</ButtonLink></div>
        </section>
      </div>
      {editing && <Describe id={id} about={chapter.about} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refetch(); }} />}
      {adding && <AddLead id={id} chapter={chapter.name} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); refetch(); }} />}
      {dialog}
    </>
  );
}

function Describe({ id, about: before, onClose, onSaved }: { id: string; about: string; onClose: () => void; onSaved: () => void }) {
  const [about, setAbout] = useState(before);
  const save = useAction(async () => { await api.patch(`/api/chapters/${id}`, { about }); onSaved(); });
  return (
    <Dialog open onClose={onClose} title="About this chapter" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={() => save.run()}>Save</Button></>}>
      {save.error && <Banner variant="danger">{save.error}</Banner>}
      <Textarea label="About" rows={4} maxLength={300} showCount value={about} onChange={(event) => setAbout(event.target.value)} />
    </Dialog>
  );
}

function AddLead({ id, chapter, onClose, onAdded }: { id: string; chapter: string; onClose: () => void; onAdded: () => void }) {
  const [person, setPerson] = useState<Picked | null>(null);
  const add = useAction(async () => { await api.patch('/api/office/chapters', { id, user: person!.id, leads: true }); onAdded(); });
  return (
    <Dialog open onClose={onClose} title={`Who leads ${chapter}?`} description="They can describe the chapter and run free events for its members. They see nothing of other chapters, payments, or your records." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={add.pending} disabled={!person} onClick={() => add.run()}>Make them a lead</Button></>}>
      {add.error && <Banner variant="danger">{add.error}</Banner>}
      <PersonPicker label="Find someone" value={person} onChange={setPerson} />
    </Dialog>
  );
}
