'use client';

import { Flag, Pause, Pencil, Play, UserPlus } from 'lucide-react';
import Button from '@campus/ui/Button';
import { Chip } from '@campus/ui/Display';
import Menu, { type MenuItem } from '@campus/ui/Menu';
import { PLANS, type PlanId } from '@campus/core/plans/registry';
import { pluralise } from '@campus/core/utils';
import UsageBars, { type UsageLine } from '@/components/college/UsageBars';
import { Row } from '@/components/rows/Rows';
import type { CollegeRow } from './college-form';
import styles from './platform.module.css';

export type CollegeAction = 'edit' | 'invite' | 'pause' | 'pilot';

interface CollegeLineProps {
  college: CollegeRow;
  onOpen: (action: CollegeAction) => void;
  onResume: () => void;
}

const appsOf = ({ student, alumni }: CollegeRow['apps']) => (student && alumni ? 'both apps' : alumni ? 'alumni app' : 'student app');
const whoMayJoin = ({ emailDomains, openSignup }: CollegeRow) => (emailDomains.length > 0 ? emailDomains.join(', ') : openSignup ? 'open sign-up' : 'by invitation');
/** Past this much of a limit, someone should know before the college runs into it. */
const NEARLY = 0.8;
const isNearlyFull = ({ used, limit }: UsageLine) => used >= limit * NEARLY;

/** A college in the list: what it is and how many are there. The rest is a press away, since most of it is seldom looked at. */
export default function CollegeLine({ college, onOpen, onResume }: CollegeLineProps) {
  const { name, status, usage } = college;
  const paused = status === 'paused';
  const members = usage.find(({ metric }) => metric === 'members')?.used ?? 0;
  const used = usage.some((line) => line.used > 0);
  const rest: MenuItem[] = [
    { label: 'Invite someone', icon: <UserPlus size={15} />, onSelect: () => onOpen('invite') },
    ...(college.apps.alumni ? [{ label: 'Pilot', icon: <Flag size={15} />, onSelect: () => onOpen('pilot') }] : []),
    ...(paused ? [] : [{ label: 'Pause', icon: <Pause size={15} />, danger: true, onSelect: () => onOpen('pause') }]),
  ];
  return (
    <Row
      name={name}
      title={
        <>
          {name} {college.demo && <Chip tone="violet">Demo</Chip>} {paused && <Chip tone="amber">Paused</Chip>} {usage.some(isNearlyFull) && <Chip tone="rose">Near a limit</Chip>}
        </>
      }
      meta={[PLANS[college.plan as PlanId]?.label ?? college.plan, appsOf(college.apps), whoMayJoin(college), ...college.hosts, !used && 'nobody there yet'].filter(Boolean).join(' · ')}
      aside={
        college.id === null ? null : (
          <div className="row gap-1">
            {paused
              ? <Button size="sm" variant="soft" icon={<Play size={14} />} aria-label={`Resume ${name}`} onClick={onResume}>Resume</Button>
              : <Button size="sm" variant="secondary" icon={<Pencil size={14} />} aria-label={`Edit ${name}`} onClick={() => onOpen('edit')}>Edit</Button>}
            <Menu label={`More for ${name}`} items={rest} />
          </div>
        )
      }
    >
      {college.id === null && <p className={styles.note}>Built in. Run the latest migration to manage it here.</p>}
      {used && (
        <details className={styles.usage} open={usage.some(isNearlyFull) || undefined}>
          <summary>{pluralise(members, 'member')}</summary>
          <UsageBars usage={usage} />
        </details>
      )}
    </Row>
  );
}
