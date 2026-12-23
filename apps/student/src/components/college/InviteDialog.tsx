'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ROLE_META, USER_ROLES, type UserRole } from '@campus/core/constants';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Banner } from '@campus/ui/Display';
import { Input, Select } from '@campus/ui/Field';
import { useAction } from '@campus/ui/client/hooks';
import styles from './college.module.css';

export interface InviteResult {
  delivered: boolean;
  url: string | null;
}

interface InviteDialogProps {
  college: string;
  defaultRole: UserRole;
  /** Who does the inviting differs: a college's admin, or the platform team. */
  send: (input: { email: string; role: UserRole }) => Promise<InviteResult>;
  onClose: () => void;
}

export default function InviteDialog({ college, defaultRole, send, onClose }: InviteDialogProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [sent, setSent] = useState<InviteResult | null>(null);
  const [copied, setCopied] = useState(false);
  const submit = useAction(async () => setSent(await send({ email: email.trim(), role })));

  if (sent) {
    return (
      <Dialog open onClose={onClose} title="Invitation ready" footer={<Button onClick={onClose}>Done</Button>}>
        {sent.url ? (
          <>
            <Banner variant="warning">
              Email is not set up here, so nothing was sent. Pass this link to {email} yourself. It is shown only once.
            </Banner>
            <div className={styles.link}>
              <Input label="Invitation link" value={sent.url} readOnly onFocus={(event) => event.target.select()} />
              <Button
                variant="secondary"
                icon={copied ? <Check size={15} /> : <Copy size={15} />}
                onClick={async () => {
                  // Clipboard access can be refused; the link is still there to select.
                  await navigator.clipboard.writeText(sent.url!).then(() => setCopied(true), () => {});
                }}
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </>
        ) : (
          <Banner variant="success">We emailed {email} a link that works for 14 days.</Banner>
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Invite someone to ${college}`}
      description="They get a link that works once, for 14 days."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>
            Cancel
          </Button>
          <Button onClick={() => submit.run()} loading={submit.pending} disabled={!email.includes('@')}>
            Send invitation
          </Button>
        </>
      }
    >
      {submit.error && !submit.fieldErrors.email && <Banner variant="danger">{submit.error}</Banner>}
      <Input label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} error={submit.fieldErrors.email} autoFocus />
      <Select
        label="Role"
        value={role}
        onChange={(event) => setRole(event.target.value as UserRole)}
        hint={ROLE_META[role].blurb}
        options={USER_ROLES.map((value) => ({ value, label: ROLE_META[value].label }))}
      />
    </Dialog>
  );
}
