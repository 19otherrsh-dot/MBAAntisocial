'use client';

import { useState } from 'react';
import { FileText, Handshake, Plus } from 'lucide-react';
import { ROLE_TRACK_META, ROLE_TRACKS, type RoleTrack } from '@campus/core/constants';
import type { MyOpening } from '@campus/core/referrals/service';
import { REFERRAL_STATUS_META } from '@campus/core/referrals/states';
import { formatDate, pluralise, timeAgo } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import BlockPerson from '@campus/ui/security/BlockPerson';
import { Avatar, Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery } from '@campus/ui/client/hooks';
import ReferralMoves from '@campus/ui/help/ReferralMoves';
import { useConfirm } from '@campus/ui/useConfirm';
import styles from '@/app/(app)/app.module.css';
import Head from '../office/Head';

export default function Referrals() {
  const { data, error, refetch } = useApiQuery<{ openings: MyOpening[] }>('/api/openings');
  const [posting, setPosting] = useState(false);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const close = async (opening: MyOpening) => {
    if (!(await confirm({ title: `Close ${opening.title}?`, body: 'Nobody else can ask. The requests you have stay here.', confirmLabel: 'Close it' }))) return;
    await api.delete(`/api/openings/${opening._id}`).then(() => { toast.success('Closed'); refetch(); }, (caught) => toast.error('Could not close it', errorMessage(caught)));
  };
  return (
    <>
      <Head title="Referrals" body="Post a job where you work, or know someone who does. Students send a CV, and you choose who to put forward.">
        <Button icon={<Plus size={16} />} onClick={() => setPosting(true)}>Post an opening</Button>
      </Head>
      <LoadProblem error={error} />
      {!data && !error && <div className="skeleton" style={{ height: 200 }} />}
      {data?.openings.length === 0 && <EmptyState art={<Handshake size={32} strokeWidth={1.4} />} title="Nothing posted yet" body="It takes two minutes, and you decide how many requests you want to read." />}
      <div className={styles.stack}>
        {data?.openings.map((opening) => (
          <section key={opening._id} className={styles.card} aria-label={`${opening.title} at ${opening.company}`}>
            <div className={styles.cardHead}>
              <div style={{ minWidth: 0 }}>
                <h2 className={styles.section}>{opening.title}</h2>
                <p className={styles.hint}>{[opening.company, opening.location, ROLE_TRACK_META[opening.track].label].filter(Boolean).join(', ')}</p>
              </div>
              <Chip tone={opening.open ? 'teal' : 'slate'}>{opening.open ? `Open until ${formatDate(opening.closesAt, { year: undefined })}` : 'Closed'}</Chip>
            </div>
            <div className="row gap-3 wrap">
              <span className={`${styles.hint} grow`}>{opening.requests.length === 0 ? (opening.open ? 'Nobody has asked yet.' : 'Nobody asked.') : `${opening.asked} of ${pluralise(opening.limit, 'request')}`}</span>
              {opening.open && <Button size="sm" variant="ghost" aria-label={`Close ${opening.title}`} onClick={() => close(opening)}>Close</Button>}
            </div>
            {opening.requests.map((request) => <Request key={request._id} request={request} onDone={refetch} />)}
          </section>
        ))}
      </div>
      {posting && <PostDialog onClose={() => setPosting(false)} onPosted={() => { setPosting(false); toast.success('Posted', 'Students at your college can see it now.'); refetch(); }} />}
      {dialog}
    </>
  );
}

function Request({ request, onDone }: { request: MyOpening['requests'][number]; onDone: () => void }) {
  const { student } = request;
  const meta = REFERRAL_STATUS_META[request.status];
  const last = request.history.at(-1)!;
  return (
    <article className={styles.replies} aria-label={student.name}>
      <div className={styles.byline}>
        <Avatar name={student.name} image={student.image} seed={student._id} size={36} />
        <div className={`${styles.bylineText} grow`}>
          <span className={styles.personName}>{student.name}</span>
          <span>{[student.batch && `Batch ${student.batch}`, `asked ${timeAgo(request.createdAt)}`].filter(Boolean).join(', ')}</span>
        </div>
        <Chip tone={meta.tone}>{meta.label}</Chip>
      </div>
      <p className={styles.postText}>{request.note}</p>
      {request.history.length > 1 && last.note && <p className={styles.hint}>Latest: {last.note}</p>}
      <div className="row gap-2 wrap">
        {request.cv && <a href={`/api/cvs/${request.cv._id}`} className={styles.postLink}><span className="row gap-1"><FileText size={14} aria-hidden /> {request.cv.name}</span></a>}
      </div>
      <ReferralMoves id={request._id} side="author" next={request.next} other={student.name} onDone={onDone} />
      {request.next.length === 0 && <div><BlockPerson person={{ id: student._id, name: student.name }} onBlocked={onDone} /></div>}
    </article>
  );
}

const inThreeWeeks = () => new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);

function PostDialog({ onClose, onPosted }: { onClose: () => void; onPosted: () => void }) {
  const [form, setForm] = useState(() => ({ title: '', company: '', track: 'general_management' satisfies RoleTrack as RoleTrack, location: '', description: '', link: '', closesAt: inThreeWeeks(), limit: '10' }));
  const post = useAction(async () => {
    await api.post('/api/openings', { ...form, limit: Number(form.limit) });
    onPosted();
  });
  const bind = (field: keyof typeof form) => ({
    value: form[field], onChange: (event: { target: { value: string } }) => setForm({ ...form, [field]: event.target.value }), error: post.fieldErrors[field],
  });
  return (
    <Dialog
      open onClose={onClose} title="Post an opening" description="Students at your college see it. Nobody else does."
      footer={<><Button variant="ghost" onClick={onClose} disabled={post.pending}>Cancel</Button><Button onClick={() => post.run()} loading={post.pending}>Post it</Button></>}
    >
      {post.error && Object.keys(post.fieldErrors).length === 0 && <Banner variant="danger">{post.error}</Banner>}
      <Input label="Job title" maxLength={120} {...bind('title')} />
      <div className={styles.two}>
        <Input label="Company" maxLength={80} {...bind('company')} />
        <Input label="Location" optional maxLength={80} {...bind('location')} />
        <Select label="Kind of role" {...bind('track')} options={ROLE_TRACKS.map((track) => ({ value: track, label: ROLE_TRACK_META[track].label }))} />
        <Input label="Last day to ask" type="date" {...bind('closesAt')} />
      </div>
      <Textarea label="Who would do well at it?" rows={5} maxLength={2000} showCount {...bind('description')} />
      <Input label="Link to the job" optional type="url" placeholder="https://" {...bind('link')} />
      <Input label="How many requests do you want?" type="number" min={1} max={50} inputMode="numeric" {...bind('limit')} hint="Once you have that many, nobody else can ask." />
    </Dialog>
  );
}
