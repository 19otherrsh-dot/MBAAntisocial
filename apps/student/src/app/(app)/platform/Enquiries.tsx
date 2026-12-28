'use client';

import { useState } from 'react';
import { Building2, Mail, Phone, Trash2 } from 'lucide-react';
import { COLLEGE_SIZES, ENQUIRY_ROLES, ENQUIRY_STATES, ENQUIRY_WANTS, SETTLED, type EnquiryState } from '@campus/core/enquiries/form';
import type { EnquiryList, EnquiryRow } from '@campus/core/enquiries/service';
import { formatDate } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner, Chip, EmptyState } from '@campus/ui/Display';
import { Select, Textarea } from '@campus/ui/Field';
import LoadProblem from '@campus/ui/LoadProblem';
import Menu from '@campus/ui/Menu';
import ShowMore from '@campus/ui/ShowMore';
import { useToast } from '@campus/ui/Toast';
import { api, errorMessage } from '@campus/ui/client/api';
import { nextPage, useAction, useApiQuery } from '@campus/ui/client/hooks';
import { useConfirm } from '@campus/ui/useConfirm';
import { Row, Rows } from '@/components/rows/Rows';
import styles from './platform.module.css';

const PATH = '/api/platform/enquiries';
const OPEN = 'open';

/** Colleges that asked, newest first, and how far each talk has got. */
export default function Enquiries({ onCreate }: { onCreate: (name: string) => void }) {
  const [show, setShow] = useState<EnquiryState | typeof OPEN>(OPEN);
  const query = { state: show === OPEN ? undefined : show };
  const list = useApiQuery<EnquiryList>(PATH, query);
  const [open, setOpen] = useState<EnquiryRow | null>(null);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data, error, refetch } = list;

  const forget = async ({ _id, college }: EnquiryRow) => {
    if (!(await confirm({ title: `Delete ${college}’s enquiry?`, body: 'What they wrote and your notes go for good.', confirmLabel: 'Delete', destructive: true }))) return;
    await api.delete(`${PATH}?id=${_id}`).then(refetch, (caught) => toast.error('That did not work', errorMessage(caught)));
  };
  const counts = data?.counts;
  const openCount = counts ? counts.new + counts.talking + counts.pilot : 0;

  return (
    <>
      <LoadProblem error={error} />
      {!data ? !error && <div className="skeleton" style={{ height: 320 }} /> : (
        <>
          <Select
            aria-label="Which enquiries" value={show} onChange={(event) => setShow(event.target.value as typeof show)}
            options={[{ value: OPEN, label: `Still open (${openCount})` }, ...Object.entries(ENQUIRY_STATES).map(([value, { label }]) => ({ value, label: `${label} (${counts![value as EnquiryState]})` }))]}
          />
          {data.enquiries.length === 0 ? <EmptyState art={<Building2 size={40} strokeWidth={1.4} />} title="Nobody here" body="Colleges that ask for a demo on the page for colleges show up here, and you get an email." /> : (
            <Rows label="Enquiries">
              {data.enquiries.map((row) => (
                <Row
                  key={row._id} name={row.college}
                  title={<>{row.college} <Chip tone={ENQUIRY_STATES[row.state].tone}>{ENQUIRY_STATES[row.state].label}</Chip></>}
                  meta={[row.name, ENQUIRY_ROLES[row.role], `${COLLEGE_SIZES[row.size]} students`, ENQUIRY_WANTS[row.wants], formatDate(row.createdAt)].join(' · ')}
                  aside={(
                    <div className="row gap-1">
                      <Button size="sm" variant={row.state === 'new' ? 'primary' : 'secondary'} onClick={() => setOpen(row)} aria-label={`Follow up with ${row.college}`}>Follow up</Button>
                      <Menu label={`More for ${row.college}`} items={[
                        ...(SETTLED.includes(row.state) ? [] : [{ label: 'Set up their college', icon: <Building2 size={15} />, onSelect: () => onCreate(row.college) }]),
                        { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onSelect: () => void forget(row) },
                      ]} />
                    </div>
                  )}
                >
                  {row.message && <p className={styles.note}>{row.message}</p>}
                  <p className={styles.reach}>
                    <a href={`mailto:${row.email}`}><Mail size={14} aria-hidden /> {row.email}</a>
                    {row.phone && <a href={`tel:${row.phone.replace(/[^+\d]/g, '')}`}><Phone size={14} aria-hidden /> {row.phone}</a>}
                  </p>
                  {row.note && <p className={styles.ownNote}>{row.note}</p>}
                </Row>
              ))}
            </Rows>
          )}
          <ShowMore {...nextPage(PATH, query, list, 'enquiries')} />
        </>
      )}
      {open && <FollowUp row={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); refetch(); }} />}
      {dialog}
    </>
  );
}

function FollowUp({ row, onClose, onDone }: { row: EnquiryRow; onClose: () => void; onDone: () => void }) {
  // Opened because someone is about to talk to them.
  const [state, setState] = useState<EnquiryState>(row.state === 'new' ? 'talking' : row.state);
  const [note, setNote] = useState(row.note);
  const save = useAction(async () => { await api.patch(PATH, { id: row._id, state, note }); onDone(); });
  return (
    <Dialog open onClose={onClose} title={row.college} description={`${row.name}, ${row.email}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.pending} onClick={() => void save.run()}>Save</Button></>}>
      <div className="stack gap-4">
        {save.error && <Banner variant="danger">{save.error}</Banner>}
        <Select label="How far is it?" value={state} onChange={(event) => setState(event.target.value as EnquiryState)} options={Object.entries(ENQUIRY_STATES).map(([value, { label }]) => ({ value, label }))} />
        <Textarea label="Notes" optional hint="Only the platform team sees these. The next step, and when." rows={4} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
    </Dialog>
  );
}
