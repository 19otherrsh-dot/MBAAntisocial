'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { pluralise } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner } from '@campus/ui/Display';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useDraft } from '@campus/ui/client/useDraft';
import { useViewer } from '@/lib/client/viewer';
import { MAIL_KIND_COPY } from '@/lib/mail/kinds';
import type { SegmentRow } from '@/lib/records/segments';
import styles from '@/app/(app)/app.module.css';
import CriteriaFields, { EVERYONE, toCriteria, toText } from './CriteriaFields';
import Head from './Head';

type Kind = keyof typeof MAIL_KIND_COPY;
const starter = (college: string): Record<Kind, { subject: string; body: string }> => ({
  invite: { subject: `Your batch is on ${college} alumni`, body: `Hi {first name},\n\nWe have opened a place for everyone who graduated from ${college}: find your batch, hear what people are doing, and help the students who came after you.\n\nIt takes about a minute to join. Your details are already filled in, and you choose what others can see.` },
  news: { subject: '', body: 'Hi {first name},\n\n' },
});

export default function EmailEditor({ onLeave }: { onLeave: (sent: boolean) => void }) {
  const viewer = useViewer();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [kind, setKind] = useState<Kind>('invite');
  const [text, setText] = useState(EVERYONE);
  const segments = useApiQuery<{ segments: SegmentRow[] }>('/api/office/segments');
  // Kept while someone goes to look something up. A long email is no fun to write twice.
  const usual = starter(viewer.college)[kind];
  const [subject, setSubject] = useDraft(`email:${kind}:subject`, usual.subject);
  const [body, setBody] = useDraft(`email:${kind}:body`, usual.body);
  const draft = { subject, body };
  const written = subject !== usual.subject || body !== usual.body;
  const startAgain = () => { setSubject(usual.subject); setBody(usual.body); };

  const asked = useDebounced(JSON.stringify({ kind, criteria: toCriteria(text) }), 400);
  const [reach, setReach] = useState<{ asked: string; people?: number; error?: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    api
      .post<{ people: number }>('/api/office/emails', { action: 'count', ...JSON.parse(asked) })
      .then(({ people }) => { if (!cancelled) setReach({ asked, people }); })
      .catch((caught: unknown) => { if (!cancelled) setReach({ asked, error: errorMessage(caught) }); });
    return () => { cancelled = true; };
  }, [asked]);
  // A count for an earlier choice is not shown, or sent to.
  const current = reach?.asked === JSON.stringify({ kind, criteria: toCriteria(text) }) ? reach : null;

  const send = useAction(async () => {
    if (!(await confirm({ title: `Send to ${pluralise(current!.people!, 'person', 'people')}?`, body: 'You can stop it part way, but not take back what has gone.', confirmLabel: 'Send it' }))) return;
    await api.post('/api/office/emails', { action: 'send', kind, ...draft, criteria: toCriteria(text) });
    startAgain();
    onLeave(true);
  });
  const test = useAction(async () => {
    const { to } = await api.post<{ to: string }>('/api/office/emails', { action: 'test', kind, ...draft, criteria: {} });
    toast.success('Test sent', to);
  });
  const error = send.error ?? test.error;
  const fieldErrors = { ...test.fieldErrors, ...send.fieldErrors };

  return (
    <>
      <Head title="Write an email" body={MAIL_KIND_COPY[kind].hint}>
        <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={() => onLeave(false)}>Back</Button>
      </Head>
      <form className={styles.stack} noValidate onSubmit={(event) => { event.preventDefault(); void send.run(); }}>
        {error && Object.keys(fieldErrors).length === 0 && <Banner variant="danger">{error}</Banner>}
        <section className={styles.card}>
          <h2 className={styles.section}>Who gets it</h2>
          <div className={styles.two}>
            <Select label="Kind of email" value={kind} onChange={(event) => setKind(event.target.value as Kind)} options={Object.entries(MAIL_KIND_COPY).map(([value, { label }]) => ({ value, label }))} />
            {Boolean(segments.data?.segments.length) && (
              <Select label="Start from a segment" value="" onChange={(event) => { const found = segments.data!.segments.find((segment) => segment.id === event.target.value); if (found) setText(toText(found.criteria)); }} options={[{ value: '', label: 'Choose one' }, ...segments.data!.segments.map(({ id, name }) => ({ value: id, label: name }))]} />
            )}
          </div>
          <CriteriaFields value={text} onChange={setText} />
          <p role="status" style={{ fontWeight: 560 }}>{current?.error ?? (current ? `Reaches ${pluralise(current.people!, 'person', 'people')}` : 'Counting')}</p>
          <p className={styles.hint}>People who unsubscribed, whose address does not work, or who have had four emails from you this month are skipped when it is sent.</p>
        </section>
        <section className={styles.card}>
          <h2 className={styles.section}>What it says</h2>
          <Input label="Subject" maxLength={150} value={draft.subject} onChange={(event) => setSubject(event.target.value)} error={fieldErrors.subject} />
          <Textarea label="Message" rows={10} maxLength={10_000} hint="Write {first name} or {name} where theirs should go. Leave an empty line between paragraphs. The button and the unsubscribe link are added for you." value={draft.body} onChange={(event) => setBody(event.target.value)} error={fieldErrors.body} />
          <div className="row gap-2 wrap">
            <Button type="submit" loading={send.pending} disabled={!current?.people}>Send</Button>
            <Button variant="secondary" loading={test.pending} onClick={() => test.run()}>Send a test to me</Button>
            {written && <Button variant="ghost" onClick={async () => { if (await confirm({ title: 'Start again?', body: 'What you wrote is replaced by our wording.', confirmLabel: 'Start again', cancelLabel: 'Keep writing', destructive: true })) startAgain(); }}>Start again</Button>}
          </div>
        </section>
      </form>
      {dialog}
    </>
  );
}
