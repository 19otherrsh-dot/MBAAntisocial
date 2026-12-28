'use client';

import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { ROLE_META, type UserRole } from '@campus/core/constants';
import { formatDate, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import { Chip } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useApiQuery } from '@campus/ui/client/hooks';
import InviteDialog, { type InviteResult } from '@/components/college/InviteDialog';
import styles from '../app.module.css';

interface Pending {
  _id: string;
  email: string;
  role: UserRole;
  delivered: boolean;
  expiresAt: string;
}

/** Inviting people to this college, and the invitations nobody has used yet. */
export default function Invitations({ college }: { college: string }) {
  const { data, error, refetch } = useApiQuery<{ invitations: Pending[] }>('/api/admin/invitations');
  const [inviting, setInviting] = useState(false);
  const toast = useToast();
  const waiting = data?.invitations ?? [];

  const cancel = async (invitation: Pending) => {
    try {
      await api.delete('/api/admin/invitations', { id: invitation._id });
      toast.success('Invitation cancelled', 'The link no longer works.');
    } catch (caught) {
      toast.error('Could not cancel', caught instanceof Error ? caught.message : undefined);
    }
    refetch();
  };

  return (
    <>
      <div className="row between wrap gap-3">
        <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>
          {waiting.length > 0 ? `${pluralise(waiting.length, 'invitation')} not used yet.` : 'Invite staff, alumni, or anyone who cannot sign up on their own.'}
        </p>
        <Button size="sm" icon={<UserPlus size={15} />} onClick={() => setInviting(true)}>
          Invite
        </Button>
      </div>

      {!data && <LoadProblem error={error} />}
      {waiting.length > 0 && (
        <div className={styles.board} role="list" aria-label="Invitations not used yet">
          {waiting.map((invitation) => (
            <div key={invitation._id} role="listitem" className={styles.boardRow} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
              <div style={{ minWidth: 0 }}>
                <div className={styles.boardName}>{invitation.email}</div>
                <div className={`${styles.boardSub} row gap-2 wrap`}>
                  <Chip>{ROLE_META[invitation.role].label}</Chip>
                  <span>
                    {invitation.delivered ? 'emailed' : 'link not emailed'} · works until {formatDate(invitation.expiresAt)}
                  </span>
                </div>
              </div>
              <Button size="sm" variant="ghost" aria-label={`Cancel the invitation for ${invitation.email}`} onClick={() => cancel(invitation)}>
                Cancel
              </Button>
            </div>
          ))}
        </div>
      )}

      {inviting && (
        <InviteDialog
          college={college}
          defaultRole="student"
          send={(input) => api.post<InviteResult>('/api/admin/invitations', input)}
          onClose={() => {
            setInviting(false);
            refetch();
          }}
        />
      )}
    </>
  );
}
