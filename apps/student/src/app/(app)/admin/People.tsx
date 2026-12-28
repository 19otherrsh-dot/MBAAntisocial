'use client';

import LoadProblem from '@campus/ui/LoadProblem';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { GraduationCap, KeyRound, Search, UserCheck, UserCog, UserX } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Input, Select } from '@campus/ui/Field';
import Menu from '@campus/ui/Menu';
import { Avatar, Chip, EmptyState, Segmented } from '@campus/ui/Display';
import { useApiQuery, useDebounced } from '@campus/ui/client/hooks';
import { ROLE_META, USER_ROLES, type UserRole } from '@campus/core/constants';
import { formatDate, timeAgo } from '@campus/core/utils';
import { Row, Rows } from '@/components/rows/Rows';
import styles from '../app.module.css';
import { studiesLine } from '@campus/core/portals/studies';
import StudiesDialog from './StudiesDialog';
import type { Person, PersonAction } from './types';
import { PersonDialog, PersonSecurityDialog } from './PersonDialogs';

export default function People() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<UserRole | ''>('');
  // Today sends an admin straight to those who are waiting.
  const asked = useSearchParams().get('who');
  const [status, setStatus] = useState<'all' | 'active' | 'suspended' | 'unconfirmed'>(asked === 'unconfirmed' ? asked : 'all');
  const [page, setPage] = useState(1);
  const [acting, setActing] = useState<PersonAction | null>(null);
  const debounced = useDebounced(search, 250);

  const query = useMemo(
    () => ({ search: debounced || undefined, role: role || undefined, status, page }),
    [debounced, role, status, page]
  );
  const { data, loading, error, refetch } = useApiQuery<{
    users: Person[];
    roleCounts: Record<string, number>;
    pagination: { page: number; hasMore: boolean; total: number };
  }>('/api/admin/users', query);

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.searchBox}>
          <Input
            aria-label="Search people"
            placeholder="Search by name or email"
            icon={<Search size={15} />}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          aria-label="Filter by role"
          value={role}
          onChange={(event) => {
            setRole(event.target.value as UserRole | '');
            setPage(1);
          }}
          options={[
            { value: '', label: 'All roles' },
            ...USER_ROLES.map((value) => ({
              value,
              label: `${ROLE_META[value].label}${data?.roleCounts[value] ? ` (${data.roleCounts[value]})` : ''}`,
            })),
          ]}
        />
        <Segmented
          ariaLabel="Account status"
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: 'all' as const, label: 'All' },
            { value: 'active' as const, label: 'Active' },
            { value: 'suspended' as const, label: 'Suspended' },
            { value: 'unconfirmed' as const, label: 'Unconfirmed alumni' },
          ]}
        />
      </div>

      <LoadProblem error={error} />

      {loading ? (
        <div className="skeleton" style={{ height: 320 }} />
      ) : !data || data.users.length === 0 ? (
        <EmptyState art={<Search size={36} strokeWidth={1.4} />} title="Nobody matches" body="Try a different name, role, or status." />
      ) : (
        <Rows label="People">
          {data.users.map((person) => {
            const studies = person.role === 'student' || person.role === 'mentor';
            const act = (kind: PersonAction['kind']) => () => setActing({ person, kind });
            return (
              <Row
                key={person._id}
                lead={<Avatar name={person.name} image={person.image} seed={person._id} size={36} />}
                title={
                  <>
                    <span>
                      {person.name}
                      {person.isYou && <span className="dim"> · you</span>}
                    </span>
                    {person.role !== 'student' && <Chip tone={person.role === 'admin' ? 'rose' : person.role === 'moderator' ? 'violet' : 'slate'}>{ROLE_META[person.role].label}</Chip>}
                    {person.unconfirmedAlum && <Chip tone="amber">Not confirmed</Chip>}
                    {person.suspended && <Chip tone="rose">Suspended</Chip>}
                  </>
                }
                meta={[
                  person.email,
                  studies && studiesLine(person),
                  person.sso.length > 0 && 'signs in with the college',
                  person.twoFactor && 'two-step on',
                  person.lastActiveAt ? `active ${timeAgo(person.lastActiveAt)}` : `joined ${formatDate(person.joinedAt)}`,
                ].filter(Boolean).join(' · ')}
                aside={
                  !person.isYou && (
                    <>
                      {person.unconfirmedAlum && !person.suspended && (
                        <Button size="sm" variant="soft" icon={<UserCheck size={14} />} aria-label={`Confirm ${person.name} as an alum`} onClick={act('confirm')}>
                          Confirm
                        </Button>
                      )}
                      <Menu
                        label={`Actions for ${person.name}`}
                        items={[
                          { label: 'Change role', icon: <UserCog size={15} />, onSelect: act('role') },
                          ...(studies ? [{ label: 'Correct their course', icon: <GraduationCap size={15} />, onSelect: act('studies') }] : []),
                          { label: 'Sign-in security', icon: <KeyRound size={15} />, onSelect: act('security') },
                          person.suspended
                            ? { label: 'Restore account', icon: <UserCheck size={15} />, onSelect: act('restore') }
                            : { label: 'Suspend account', icon: <UserX size={15} />, danger: true, onSelect: act('suspend') },
                        ]}
                      />
                    </>
                  )
                }
              />
            );
          })}
        </Rows>
      )}

      {data && (data.pagination.page > 1 || data.pagination.hasMore) && (
        <div className="row gap-2" style={{ justifyContent: 'center' }}>
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="dim tnum" style={{ fontSize: 'var(--t-sm)' }}>
            Page {page} · {data.pagination.total} people
          </span>
          <Button size="sm" variant="ghost" disabled={!data.pagination.hasMore} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}

      {acting?.kind === 'security' && (
        <PersonSecurityDialog
          person={acting.person}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null);
            refetch();
          }}
        />
      )}
      {acting?.kind === 'studies' && (
        <StudiesDialog
          person={acting.person}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null);
            refetch();
          }}
        />
      )}
      {acting && acting.kind !== 'security' && acting.kind !== 'studies' && (
        <PersonDialog
          action={acting}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null);
            refetch();
          }}
        />
      )}
    </>
  );
}
