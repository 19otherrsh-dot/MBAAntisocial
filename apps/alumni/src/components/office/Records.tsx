'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Link2, Mail, Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-react';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { api, errorMessage } from '@campus/ui/client/api';
import { useAction, useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import type { RecordRow } from '@/lib/records/service';
import type { SegmentRow } from '@/lib/records/segments';
import styles from '@/app/(app)/app.module.css';
import CopyLink from './CopyLink';
import CriteriaFields, { EVERYONE, toCriteria, toText } from './CriteriaFields';
import Head from './Head';

const STATES = [
  ['', 'Everyone'], ['joined', 'Joined'], ['not_joined', 'Not joined'], ['invited', 'Invited, not joined'], ['no_email', 'No email'], ['wrong_person', 'Wrong address'], ['asked_to_delete', 'Asked to be deleted'],
].map(([value, label]) => ({ value, label }));

export default function RecordsPage() {
  // The filter can arrive in the address, from the overview.
  return <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}><Records /></Suspense>;
}

interface Results {
  records: RecordRow[];
  pagination: { page: number; total: number; hasMore: boolean };
}

function Records() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const params = useSearchParams();
  const [state, setState] = useState(params.get('state') ?? '');
  const [q, setQ] = useState('');
  const [text, setText] = useState(() => ({ ...EVERYONE, gradFrom: params.get('gradFrom') ?? '', gradTo: params.get('gradTo') ?? '' }));
  const [narrowing, setNarrowing] = useState(params.has('gradFrom'));
  const [editing, setEditing] = useState<RecordRow | 'new' | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [naming, setNaming] = useState(false);

  const criteria = toCriteria(useDebounced(text));
  const query = { ...criteria, q: useDebounced(q.trim()), state, limit: 30 };
  const { data, error, refetch, mutate } = useApiQuery<Results>('/api/office/records', query);
  const segments = useApiQuery<{ segments: SegmentRow[] }>('/api/office/segments');
  const more = useButtonAction(async () => {
    const next = await api.get<Results>('/api/office/records', { ...query, page: data!.pagination.page + 1 });
    mutate((current) => ({ records: [...current.records, ...next.records], pagination: next.pagination }));
  });

  const attempt = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (caught) {
      toast.error('That did not go through', errorMessage(caught));
    }
  };
  const remove = async (record: RecordRow) => {
    const body = record.joined ? 'They have joined, and keep their account. Only your own record of them goes. This cannot be undone.' : 'This cannot be undone.';
    if (!(await confirm({ title: `Delete ${record.name}?`, body, confirmLabel: 'Delete', destructive: true }))) return;
    await attempt(async () => {
      await api.delete(`/api/office/records/${record.id}`);
      refetch();
    });
  };
  const send = (record: RecordRow) => attempt(async () => {
    await api.post(`/api/office/records/${record.id}`, { send: true });
    toast.success(`Emailed ${record.name}`);
    refetch();
  });
  const copy = (record: RecordRow) => attempt(async () => setLink({ name: record.name, url: (await api.post<{ url: string }>(`/api/office/records/${record.id}`, { send: false })).url }));
  const dropSegment = (segment: SegmentRow) => attempt(async () => {
    await api.delete('/api/office/segments', { id: segment.id });
    segments.refetch();
  });
  const narrowed = Object.keys(criteria).length > 0;

  return (
    <>
      <Head title="Records" body="Your college’s own list of who graduated. Members do not see it.">
        <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>Add someone</Button>
      </Head>
      <div className={styles.stack}>
        <div className="row gap-3 wrap" style={{ alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 240px' }}><Input label="Search" type="search" icon={<Search size={15} />} placeholder="Name, email or roll number" value={q} onChange={(event) => setQ(event.target.value)} /></div>
          <div style={{ flex: '1 1 180px' }}><Select label="Show" value={state} onChange={(event) => setState(event.target.value)} options={STATES} /></div>
          <Button variant="secondary" aria-expanded={narrowing} onClick={() => setNarrowing(!narrowing)}>{narrowing ? 'Hide filters' : 'More filters'}</Button>
        </div>
        {(narrowing || Boolean(segments.data?.segments.length)) && (
          <section className={styles.card} aria-label="Filters and segments">
            {narrowing && <CriteriaFields value={text} onChange={setText} />}
            {narrowing && (
              <div className="row gap-2 wrap">
                <Button size="sm" variant="secondary" disabled={!narrowed} onClick={() => setNaming(true)}>Save as a segment</Button>
                <Button size="sm" variant="ghost" disabled={!narrowed} onClick={() => setText(EVERYONE)}>Clear</Button>
              </div>
            )}
            {Boolean(segments.data?.segments.length) && (
              <div className="row gap-2 wrap">
                <span className={styles.hint}>Segments:</span>
                {segments.data!.segments.map((segment) => (
                  <span key={segment.id} className="row">
                    <Button size="sm" variant="soft" title={segment.summary} onClick={() => { setText(toText(segment.criteria)); setNarrowing(true); }}>{segment.name} ({segment.records.toLocaleString('en-IN')})</Button>
                    <Button size="sm" variant="ghost" aria-label={`Delete the segment ${segment.name}`} icon={<Trash2 size={13} />} onClick={() => dropSegment(segment)} />
                  </span>
                ))}
              </div>
            )}
          </section>
        )}
        <p className={styles.hint} role="status">{data ? pluralise(data.pagination.total, 'record') : ' '}</p>
        <LoadProblem error={error} />
        {!data && !error && <div className="skeleton" style={{ height: 320 }} />}
        {data?.records.length === 0 && <EmptyState art={<UsersRound size={28} />} title="Nobody here" body={q || state || narrowed ? 'Nobody matches that.' : 'Import your list, or add people one at a time.'} />}
        {data && data.records.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.cards}`}>
              <thead><tr><th>Name</th><th>Batch</th><th>Email</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {data.records.map((record) => (
                  <tr key={record.id}>
                    <td><strong>{record.name}</strong>{record.rollNumber && <div className="dim">{record.rollNumber}</div>}</td>
                    <td>{[record.programme, record.gradYear].filter(Boolean).join(', ')}</td>
                    <td>{record.email}</td>
                    <td><Status record={record} /></td>
                    <td>
                      <div className={styles.rowActions}>
                        {!record.joined && !record.askedToDelete && record.email && <Button size="sm" variant="ghost" aria-label={`Email ${record.name} their link`} title="Email their link" icon={<Mail size={15} />} onClick={() => send(record)} />}
                        {!record.joined && !record.askedToDelete && <Button size="sm" variant="ghost" aria-label={`Get a link for ${record.name}`} title="Get a link to pass on" icon={<Link2 size={15} />} onClick={() => copy(record)} />}
                        <Button size="sm" variant="ghost" aria-label={`Edit ${record.name}`} title="Edit" icon={<Pencil size={15} />} onClick={() => setEditing(record)} />
                        <Button size="sm" variant="ghost" aria-label={`Delete ${record.name}`} title="Delete" icon={<Trash2 size={15} />} onClick={() => remove(record)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data?.pagination.hasMore && <div className="row" style={{ justifyContent: 'center' }}><Button variant="secondary" loading={more.pending} onClick={() => more.run()}>Show more</Button></div>}
      </div>
      {editing && <Editor record={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refetch(); }} />}
      {naming && <NameSegment criteria={criteria} onClose={() => setNaming(false)} onSaved={() => { setNaming(false); segments.refetch(); }} />}
      {link && (
        <Dialog open onClose={() => setLink(null)} title={`A link for ${link.name}`} description="Give it to them and nobody else: whoever opens it joins as them. It works for 60 days.">
          <CopyLink url={link.url} />
        </Dialog>
      )}
      {dialog}
    </>
  );
}

function Status({ record }: { record: RecordRow }) {
  if (record.askedToDelete) return <Chip tone="rose">Asked to be deleted</Chip>;
  if (record.joined) return <Chip tone="teal">Joined</Chip>;
  if (record.wrongPerson) return <Chip tone="amber">Wrong address</Chip>;
  if (record.invited) return <Chip>Invited</Chip>;
  return <Chip outline>{record.email ? 'Not invited' : 'No email'}</Chip>;
}

const FIELDS = [
  ['name', 'Name', 80], ['gradYear', 'Year graduated', 4], ['email', 'Email', 200], ['phone', 'Phone', 30], ['rollNumber', 'Roll number', 60], ['programme', 'Programme', 120],
  ['department', 'Department', 120], ['employer', 'Employer', 160], ['jobTitle', 'Job title', 160], ['industry', 'Industry', 80], ['city', 'City', 80],
] as const;
type Form = Record<(typeof FIELDS)[number][0], string>;

function Editor({ record, onClose, onSaved }: { record: RecordRow | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(([field]) => [field, String(record?.[field] ?? '')])) as Form);
  const save = useAction(async () => {
    if (record) await api.patch(`/api/office/records/${record.id}`, form);
    else await api.post('/api/office/records', form);
    onSaved();
  });
  return (
    <Dialog
      open wide onClose={onClose} title={record ? `Edit ${record.name}` : 'Add someone'}
      description={record?.joined ? 'They have joined. This changes your record, not what they say about themselves on their profile.' : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="record" loading={save.pending}>Save</Button></>}
    >
      <form id="record" className={styles.stack} noValidate onSubmit={(event) => { event.preventDefault(); void save.run(); }}>
        {save.error && Object.keys(save.fieldErrors).length === 0 && <Banner variant="danger">{save.error}</Banner>}
        <div className={styles.two}>
          {FIELDS.map(([field, label, max]) => (
            <Input key={field} label={label} optional={field !== 'name' && field !== 'gradYear'} maxLength={max} inputMode={field === 'gradYear' ? 'numeric' : undefined} value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })} error={save.fieldErrors[field]} />
          ))}
        </div>
      </form>
    </Dialog>
  );
}

function NameSegment({ criteria, onClose, onSaved }: { criteria: object; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const save = useAction(async () => {
    await api.post('/api/office/segments', { name, criteria });
    onSaved();
  });
  return (
    <Dialog open onClose={onClose} title="Save as a segment" description="Pick it again here, or when you send an email. It always holds whoever matches at the time." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} disabled={name.trim().length < 2} onClick={() => save.run()}>Save</Button></>}>
      {save.error && !save.fieldErrors.name && <Banner variant="danger">{save.error}</Banner>}
      <Input label="Name" placeholder="MBA in Pune" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} error={save.fieldErrors.name} />
    </Dialog>
  );
}
