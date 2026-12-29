'use client';

import LoadProblem from '@campus/ui/LoadProblem';
import { useMemo, useState } from 'react';
import { Download, ShieldAlert } from 'lucide-react';
import Button from '@campus/ui/Button';
import ButtonLink from '@campus/ui/ButtonLink';
import { Select } from '@campus/ui/Field';
import { EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import { OFFICE_ACTION_LABELS } from '@campus/core/alumni/audit-labels';
import { REPORT_REASON_META, ROLE_META, type ReportReason, type UserRole } from '@campus/core/constants';
import { formatDateTime, timeAgo } from '@campus/core/utils';
import styles from '../app.module.css';

const ACTION_LABEL: Record<string, string> = {
  ...OFFICE_ACTION_LABELS,
  'account.provisioned_sso': 'Joined via single sign-on',
  'account.password_reset': 'Reset their password',
  'account.deleted': 'Deleted their account',
  'studies.changed': 'Corrected what someone studies',
  'role.changed': 'Changed a role',
  'user.suspended': 'Suspended an account',
  'user.restored': 'Restored an account',
  'report.resolved': 'Resolved a report',
  'content.hidden': 'Hid content',
  'content.restored': 'Put content back',
  'content.upheld': 'Looked again, and kept it hidden',
  'lessons.published': 'Put lessons on the path',
  'lessons.withdrawn': 'Took lessons off the path',
  'lessons.deleted': 'Deleted lessons',
  'comp.created': 'Added a competition',
  'comp.updated': 'Edited a competition',
  'comp.archived': 'Archived a competition',
  'alumni.confirmed': 'Confirmed an alum',
  'season.saved': 'Set a season',
  'season.removed': 'Removed a season',
  'visit.created': 'Added a company visit',
  'visit.updated': 'Edited a company visit',
  'visit.cancelled': 'Cancelled a company visit',
  'security.two_factor_enabled': 'Turned on two-step verification',
  'security.two_factor_disabled': 'Turned off two-step verification',
  'security.two_factor_reset': 'Reset someone’s two-step verification',
  'sessions.revoked': 'Signed out everywhere',
  'member.invited': 'Invited someone',
  'member.joined': 'Joined by invitation',
  'invitation.cancelled': 'Cancelled an invitation',
  'college.created': 'Created the college',
  'college.updated': 'Changed the college’s settings',
  'college.branded': 'Changed the college’s look',
  'college.cv_format': 'Changed the CV format',
  'platform.feed': 'Changed who shares a feed',
  'college.pilot': 'Set the pilot’s goals',
  'college.plan': 'Started a paid plan',
  'college.plan_asked': 'Asked to pay by bank transfer',
  'college.plan_invoiced': 'Sent a tax invoice',
  'college.plan_paid': 'Matched the bank transfer',
  'college.plan_let_go': 'Cancelled an unpaid bill',
  'college.paused': 'Paused the college',
  'college.resumed': 'Resumed the college',
  'platform.granted': 'Gave platform access',
  'platform.revoked': 'Removed platform access',
};

/** Who acted: a member in their role, or the platform's own team and commands. */
const actorLabel = (role: string) =>
  ROLE_META[role as UserRole]?.label ?? { operator: 'Platform team', server: 'Server' }[role] ?? role;

interface AuditEntry {
  _id: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  targetLabel: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

const RESOLVED: Record<string, string> = { hide_content: 'Hid it', suspend_user: 'Suspended the account', dismiss: 'Left it as it was' };

function describeDetail(entry: AuditEntry): string {
  const d = entry.detail ?? {};
  if (entry.action === 'role.changed') {
    const from = ROLE_META[d.from as UserRole]?.label ?? d.from;
    const to = ROLE_META[d.to as UserRole]?.label ?? d.to;
    return `${from} → ${to}${d.reason ? ` · “${d.reason}”` : ''}`;
  }
  if (entry.action === 'studies.changed') return `${d.from} → ${d.to}`;
  if (typeof d.resolution === 'string') return [RESOLVED[d.resolution] ?? d.resolution, Number(d.reports) > 1 && `${d.reports} reports`].filter(Boolean).join(' · ');
  if (entry.action === 'content.hidden') return [REPORT_REASON_META[d.reason as ReportReason]?.label ?? d.reason, d.note && `“${d.note}”`].filter(Boolean).join(' · ');
  if (typeof d.reason === 'string' && d.reason) return `“${d.reason}”`;
  if (Array.isArray(d.fields) && d.fields.length) return `changed ${d.fields.join(', ')}`;
  if (typeof d.provider === 'string') return d.provider;
  return '';
}

export default function AuditTrail() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const query = useMemo(() => ({ action: action || undefined, page }), [action, page]);
  const { data, loading, error } = useApiQuery<{
    entries: AuditEntry[];
    pagination: { page: number; hasMore: boolean; total: number };
  }>('/api/admin/audit', query);

  const csvHref = `/api/admin/audit?format=csv${action ? `&action=${action}` : ''}`;

  return (
    <>
      <div className={styles.toolbar}>
        <Select
          aria-label="Filter by action"
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
          options={[{ value: '', label: 'All actions' }, ...Object.entries(ACTION_LABEL).map(([value, label]) => ({ value, label }))]}
        />
        <div className={styles.toolbarPush}>
          <ButtonLink plain href={csvHref} download variant="secondary" icon={<Download size={16} />}>
              Export CSV
            </ButtonLink>
        </div>
      </div>

      <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>
        Every privileged action on your campus, newest first. Entries cannot be edited or deleted.
      </p>

      <LoadProblem error={error} />

      {loading ? (
        <div className="skeleton" style={{ height: 320 }} />
      ) : !data || data.entries.length === 0 ? (
        <EmptyState art={<ShieldAlert size={36} strokeWidth={1.4} />} title="Nothing recorded yet" body="Role changes, suspensions, and moderation decisions appear here." />
      ) : (
        <div className={styles.board}>
          {data.entries.map((entry) => (
            <div key={entry._id} className={styles.boardRow} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
              <div style={{ minWidth: 0 }}>
                <div className={styles.boardName}>
                  {entry.actorName || 'Someone'} · {ACTION_LABEL[entry.action] ?? entry.action}
                  {entry.targetLabel && entry.targetLabel !== entry.actorName && <span className="dim"> — {entry.targetLabel}</span>}
                </div>
                <div className={styles.boardSub}>
                  {actorLabel(entry.actorRole)}
                  {describeDetail(entry) && ` · ${describeDetail(entry)}`}
                </div>
              </div>
              <span className="dim tnum" style={{ fontSize: 'var(--t-xs)', whiteSpace: 'nowrap' }} title={formatDateTime(entry.createdAt)}>
                {timeAgo(entry.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}

      {data && (data.pagination.page > 1 || data.pagination.hasMore) && (
        <div className="row gap-2" style={{ justifyContent: 'center' }}>
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="dim tnum" style={{ fontSize: 'var(--t-sm)' }}>
            Page {page} · {data.pagination.total.toLocaleString('en-IN')} entries
          </span>
          <Button size="sm" variant="ghost" disabled={!data.pagination.hasMore} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </>
  );
}
