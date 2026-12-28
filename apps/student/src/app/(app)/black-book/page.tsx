'use client';

import { useState } from 'react';
import { BookUser, Flame, Pencil, Plus, Snowflake, Star, Trash2 } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { Avatar, Banner, EmptyState, Chip } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useConfirm } from '@campus/ui/useConfirm';
import { useApiQuery, useAction, useNow } from '@campus/ui/client/hooks';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { api } from '@campus/ui/client/api';
import { timeAgo } from '@campus/core/utils';
import { Row, Rows } from '@/components/rows/Rows';
import styles from '../app.module.css';
import { usePortal } from '@/lib/client/portal';

type ContactStatus = 'cold' | 'warm' | 'advocate';

interface Contact {
  _id: string;
  name: string;
  company: string;
  role: string;
  status: ContactStatus;
  lastContactedAt: string;
  notes: string;
}

const STATUS = {
  cold: { label: 'Cold', tone: 'slate', icon: Snowflake },
  warm: { label: 'Warm', tone: 'amber', icon: Flame },
  advocate: { label: 'Advocate', tone: 'teal', icon: Star },
} as const;

export default function BlackBookPage() {
  const now = useNow();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const { data, loading, error, refetch } = useApiQuery<{ contacts: Contact[] }>('/api/network');
  const toast = useToast();

  const bumpAction = useButtonAction(async (contactId: string) => {
    await api.patch('/api/network', { contactId, bumpLastContacted: true });
    toast.success('Noted', 'Last in touch: today.');
    refetch();
  });

  // `now` comes from the clock hook rather than `Date.now()` during render, so
  // the staleness flag stays idempotent and re-evaluates on its own each minute.
  const isStale = (dateStr: string) =>
    now - new Date(dateStr).getTime() > 14 * 24 * 60 * 60 * 1000;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Black book</h2>
          <p className={styles.pageSubtitle}>The people you have met, and who to write to next. Only you see this.</p>
        </div>
        <Button variant="primary" icon={<Plus size={16} />} onClick={() => setShowAdd(true)}>
          Add a contact
        </Button>
      </div>

      <LoadProblem error={error} />

      {loading ? (
        <div className="skeleton" style={{ height: 400 }} />
      ) : data?.contacts.length === 0 ? (
        <EmptyState
          art={<BookUser size={40} strokeWidth={1.4} />}
          title="Your network is empty"
          body="Log your coffee chats here instead of in a spreadsheet, and it will tell you when someone has gone quiet."
          action={<Button variant="primary" onClick={() => setShowAdd(true)}>Add your first contact</Button>}
        />
      ) : (
        <Rows label="Contacts">
          {data?.contacts.map((contact) => {
            const status = STATUS[contact.status];
            return (
              <Row
                key={contact._id}
                lead={<Avatar name={contact.name} seed={contact._id} size={36} />}
                title={
                  <>
                    {contact.name}
                    <Chip tone={status.tone} icon={<status.icon size={11} />}>{status.label}</Chip>
                    {isStale(contact.lastContactedAt) && <Chip tone="rose">Time to write</Chip>}
                  </>
                }
                meta={`${[contact.role, contact.company].filter(Boolean).join(', ')} · in touch ${timeAgo(contact.lastContactedAt)}`}
                wide
                aside={
                  <>
                    <Button size="sm" variant="secondary" loading={bumpAction.pending} onClick={() => bumpAction.run(contact._id)}>
                      We talked
                    </Button>
                    <Button size="sm" variant="ghost" icon={<Pencil size={15} />} aria-label={`Edit ${contact.name}`} onClick={() => setEditing(contact)} />
                  </>
                }
              >
                {contact.notes && <p className={styles.slotNote} style={{ marginTop: 'var(--s-2)' }}>{contact.notes}</p>}
              </Row>
            );
          })}
        </Rows>
      )}

      {showAdd && (
        <ContactDialog onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); refetch(); }} />
      )}
      {editing && (
        <ContactDialog existing={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); refetch(); }} />
      )}
    </>
  );
}

function ContactDialog({ onClose, onDone, existing }: { onClose: () => void; onDone: () => void; existing?: Contact }) {
  const portal = usePortal();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [name, setName] = useState(existing?.name || '');
  const [company, setCompany] = useState(existing?.company || '');
  const [role, setRole] = useState(existing?.role || '');
  const [status, setStatus] = useState<'cold' | 'warm' | 'advocate'>(existing?.status || 'cold');
  const [notes, setNotes] = useState(existing?.notes || '');

  const submit = useAction(async () => {
    if (existing) {
      await api.patch('/api/network', {
        contactId: existing._id,
        name: name.trim(),
        company: company.trim(),
        role: role.trim(),
        status,
        notes: notes.trim(),
      });
      toast.success('Contact updated');
    } else {
      await api.post('/api/network', {
        name: name.trim(),
        company: company.trim(),
        role: role.trim(),
        status,
        notes: notes.trim(),
      });
      toast.success('Contact added');
    }
    onDone();
  });

  const remove = useButtonAction(async () => {
    if (!(await confirm({ title: `Remove ${existing!.name}?`, body: 'Your notes about them go too.', confirmLabel: 'Remove', destructive: true }))) return;
    await api.delete('/api/network', { id: existing!._id });
    toast.success('Removed');
    onDone();
  });

  const canSubmit = name && company && role;

  return (
    <Dialog
      open
      onClose={onClose}
      title={existing ? 'Edit contact' : 'Add a contact'}
      description={existing ? undefined : 'Who did you just have coffee with?'}
      footer={
        <>
          {existing && (
            <Button variant="dangerGhost" icon={<Trash2 size={15} />} style={{ marginRight: 'auto' }} loading={remove.pending} onClick={() => remove.run()}>
              Remove
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>Cancel</Button>
          <Button variant="primary" onClick={() => submit.run()} loading={submit.pending} disabled={!canSubmit}>
            {existing ? 'Save changes' : 'Save contact'}
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}

      <Input label="Name" placeholder="Rhea Kapoor" value={name} onChange={(e) => setName(e.target.value)} autoFocus />

      <div className={styles.checkGrid}>
        <Input label={portal.words.employer} placeholder={portal.examples.employer} value={company} onChange={(e) => setCompany(e.target.value)} />
        <Input label="Role" placeholder="Partner" value={role} onChange={(e) => setRole(e.target.value)} />
      </div>

      <Select
        label="Where things stand"
        value={status}
        onChange={(e) => setStatus(e.target.value as ContactStatus)}
        options={[
          { value: 'cold', label: 'Cold: no answer yet' },
          { value: 'warm', label: 'Warm: you have talked' },
          { value: 'advocate', label: 'Advocate: speaks up for you' }
        ]}
      />

      <Textarea
        label="Notes"
        placeholder="Spoke about their transition from tech. Follow up in two weeks."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={3}
        optional
      />
      {dialog}
    </Dialog>
  );
}
