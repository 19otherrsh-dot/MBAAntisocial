'use client';

import { useState } from 'react';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Select, Textarea } from '@campus/ui/Field';
import { Banner } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { useAction } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import { ROLE_META, USER_ROLES, type UserRole } from '@campus/core/constants';
import type { Person, PersonAction } from './types';

/**
 * Sign-in security for someone else: end all their sessions, or clear their
 * two-step verification when they have lost their phone.
 */
export function PersonSecurityDialog({ person, onClose, onDone }: { person: Person; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const submit = useAction(async (action: 'revoke_sessions' | 'reset_two_factor') => {
    await api.patch('/api/admin/users', { userId: person._id, action, reason: reason.trim() });
    toast.success(
      action === 'revoke_sessions' ? 'Signed out everywhere' : 'Two-step verification reset',
      'Recorded in the audit log.'
    );
    onDone();
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Sign-in security · ${person.name}`}
      description={
        person.twoFactor
          ? 'Two-step verification is on for this account.'
          : 'Two-step verification is off for this account.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>
            Cancel
          </Button>
          {person.twoFactor && (
            <Button
              variant="dangerGhost"
              onClick={() => submit.run('reset_two_factor')}
              loading={submit.pending}
              disabled={!reason.trim()}
            >
              Reset two-step
            </Button>
          )}
          <Button variant="danger" onClick={() => submit.run('revoke_sessions')} loading={submit.pending}>
            Sign out everywhere
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}
      <p className="dim" style={{ fontSize: 'var(--t-sm)', lineHeight: 1.55 }}>
        <strong>Sign out everywhere</strong> ends every session they have, on every device — use it
        for a lost laptop or a shared password. <strong>Reset two-step</strong> is for a lost phone: it
        removes their authenticator so they can set it up again, and signs them out too. Check it is
        really them first.
      </p>
      <Textarea
        label="Reason"
        placeholder="Why. Future admins will read it."
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={500}
        rows={2}
        optional={!person.twoFactor}
      />
    </Dialog>
  );
}

export function PersonDialog({ action, onClose, onDone }: { action: PersonAction; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { person } = action;
  const kind = action.kind as 'role' | 'suspend' | 'restore' | 'confirm';
  const [role, setRole] = useState<UserRole>(person.role);
  const [reason, setReason] = useState('');

  const copy = {
    role: {
      title: `Change ${person.name}'s role`,
      confirm: 'Save role',
      done: 'Role updated',
      danger: false,
      body: 'Takes effect on their next click. Every change is kept in the audit log.',
    },
    suspend: {
      title: `Suspend ${person.name}?`,
      confirm: 'Suspend',
      done: 'Account suspended',
      danger: true,
      body: 'They are signed out at once and cannot sign back in. Their content stays.',
    },
    restore: {
      title: `Restore ${person.name}?`,
      confirm: 'Restore',
      done: 'Account restored',
      danger: false,
      body: `They can sign in again.${person.suspensionReason ? ` Suspended for: “${person.suspensionReason}”.` : ''}`,
    },
    confirm: {
      title: `Confirm ${person.name} as an alum?`,
      confirm: 'Confirm',
      done: 'Alum confirmed',
      danger: false,
      body: 'Check they really graduated from here. Once confirmed they can post job referrals that students will trust.',
    },
  }[kind];

  const submit = useAction(async () => {
    await api.patch('/api/admin/users', {
      userId: person._id,
      action: kind === 'role' ? 'set_role' : kind === 'confirm' ? 'confirm_alumni' : kind,
      ...(kind === 'role' ? { role } : {}),
      reason: reason.trim(),
    });
    toast.success(copy.done, 'Recorded in the audit log.');
    onDone();
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={copy.title}
      description={copy.body}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>
            Cancel
          </Button>
          <Button
            variant={copy.danger ? 'danger' : 'primary'}
            onClick={() => submit.run()}
            loading={submit.pending}
            disabled={(kind === 'suspend' && !reason.trim()) || (kind === 'role' && role === person.role)}
          >
            {copy.confirm}
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}
      {kind === 'role' && (
        <Select
          label="Role"
          value={role}
          onChange={(event) => setRole(event.target.value as UserRole)}
          hint={ROLE_META[role].blurb}
          options={USER_ROLES.map((value) => ({ value, label: ROLE_META[value].label }))}
        />
      )}
      <Textarea
        label={kind === 'suspend' ? 'Reason' : 'Note for the record'}
        placeholder="Why. Future admins will read it."
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={500}
        rows={3}
        optional={kind !== 'suspend'}
      />
    </Dialog>
  );
}
