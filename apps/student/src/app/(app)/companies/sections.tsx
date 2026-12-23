import Link from 'next/link';
import { ArrowRight, BookOpen, BookUser, Briefcase, CalendarClock, CalendarDays, Target, TrendingUp, type LucideIcon } from 'lucide-react';
import { Avatar, Chip } from '@campus/ui/Display';
import { APPLICATION_STAGE_META, ROLE_META, ROUND_TYPE_META, SESSION_TYPE_META, VISIT_KIND_META, type Tone } from '@campus/core/constants';
import { formatBand, formatInr } from '@campus/core/money';
import { cn, formatDate, formatDateTime, pluralise, timeAgo } from '@campus/core/utils';
import type { CompanyHub } from './types';
import styles from '../app.module.css';
import hub from './companies.module.css';

/**
 * The sections of a company page. Each takes only the slice it draws, and each
 * says what to do when it is empty — an empty section is an invitation, not a
 * dead end.
 */
interface PanelProps {
  title: string;
  icon: LucideIcon;
  tone: Tone;
  link?: { href: string; label: string };
  children: React.ReactNode;
}

function Panel({ title, icon: Icon, tone, link, children }: PanelProps) {
  return (
    <section className={styles.panel} aria-label={title}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          <Icon size={16} style={{ color: `var(--${tone})` }} />
          {title}
        </h3>
        {link && (
          <Link href={link.href} className={styles.panelLink}>
            {link.label} <ArrowRight size={12} />
          </Link>
        )}
      </div>
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className={styles.miniEmpty}>{children}</p>;

export function Questions({ company, questions }: { company: string; questions: CompanyHub['questions'] }) {
  return (
    <Panel
      title="What they asked here"
      icon={BookOpen}
      tone="violet"
      link={{ href: `/intel?company=${encodeURIComponent(company)}`, label: questions.total > 0 ? `All ${questions.total}` : 'Log one' }}
    >
      {questions.total === 0 ? (
        <Empty>No questions logged yet. After your round, add what they asked: the next batch will thank you.</Empty>
      ) : (
        <>
          <div className={hub.rounds}>
            {questions.rounds.map((round) => (
              <Chip key={round.type} tone={ROUND_TYPE_META[round.type].tone}>
                {ROUND_TYPE_META[round.type].label} · {round.count}
              </Chip>
            ))}
          </div>
          {questions.items.map((item) => (
            <div key={item._id} className={hub.entry}>
              <p className={hub.entryText}>{item.question}</p>
              <div className={hub.entryMeta}>
                <span>{ROUND_TYPE_META[item.roundType].label}</span>
                <span>{item.role}</span>
                <span>{formatDate(item.askedAt, { month: 'short', year: 'numeric' })}</span>
                {item.upvoteCount > 0 && <span>useful to {item.upvoteCount}</span>}
                {item.verified && <span>from a tracked round</span>}
              </div>
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}

export function Offers({ offers }: { offers: CompanyHub['offers'] }) {
  return (
    <Panel title="Offers reported" icon={TrendingUp} tone="teal" link={{ href: '/offer-intel', label: 'Offer Intel' }}>
      {offers.total === 0 ? (
        <Empty>No offers reported yet. Reports are anonymous and shown as a range.</Empty>
      ) : (
        <>
          <div className={hub.entry}>
            {offers.averageBase !== null ? (
              <p className={hub.entryText}>
                <span className={hub.money}>{formatInr(offers.averageBase)}</span> average full-time base, across{' '}
                {pluralise(offers.total, 'report')}.
              </p>
            ) : (
              <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>
                {pluralise(offers.total, 'report')} so far. An average appears at {offers.minCohort} full-time reports, so it
                can never point to one person.
              </p>
            )}
          </div>
          {offers.items.map((offer) => (
            <div key={offer._id} className={hub.entry}>
              <p className={hub.entryText}>
                {offer.role} · <span className={hub.money}>{formatBand(offer.baseBand)}</span>
              </p>
              <div className={hub.entryMeta}>
                <span>{offer.offerType === 'internship' ? 'Internship' : 'Full-time'}</span>
                <span>{offer.location}</span>
                <span>{formatDate(`${offer.reportedMonth}-15`, { month: 'short', year: 'numeric' })}</span>
              </div>
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}

export function Visits({ visits }: { visits: CompanyHub['visits'] }) {
  if (visits.length === 0) return null;
  return (
    <Panel title="On campus" icon={CalendarDays} tone="amber" link={{ href: '/season', label: 'Season' }}>
      {visits.map((visit) => (
        <div key={visit._id} className={styles.miniRow}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className={styles.miniTitle} style={visit.cancelled ? { textDecoration: 'line-through' } : undefined}>
              {VISIT_KIND_META[visit.kind].label}
            </div>
            <div className={styles.miniMeta}>{[formatDateTime(visit.startsAt), visit.venue].filter(Boolean).join(' · ')}</div>
            {visit.note && <div className={styles.miniMeta}>{visit.note}</div>}
          </div>
          {visit.cancelled && <Chip tone="rose">Cancelled</Chip>}
        </div>
      ))}
    </Panel>
  );
}

export function Process({ company, pipeline }: { company: string; pipeline: CompanyHub['pipeline'] }) {
  return (
    <Panel title="Your process" icon={Target} tone="violet" link={{ href: '/pipeline', label: 'Pipeline' }}>
      {pipeline.length === 0 ? (
        <Empty>
          Not on your list.{' '}
          <Link href={`/pipeline?add=${encodeURIComponent(company)}`} style={{ textDecoration: 'underline' }}>
            Track it
          </Link>{' '}
          to get reminders before rounds and visits. Only you see this.
        </Empty>
      ) : (
        pipeline.map((application) => {
          const next = application.rounds.find((round) => round.outcome === 'pending' && round.scheduledAt);
          return (
            <Link key={application._id} href="/pipeline" className={styles.miniRow}>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className={cn(styles.miniTitle, 'truncate')}>{application.role}</div>
                <div className={styles.miniMeta}>
                  {next
                    ? `${next.label || ROUND_TYPE_META[next.type].label}, ${formatDateTime(next.scheduledAt!)}`
                    : 'No round scheduled'}
                </div>
              </div>
              <Chip tone={APPLICATION_STAGE_META[application.stage].tone}>{APPLICATION_STAGE_META[application.stage].label}</Chip>
            </Link>
          );
        })
      )}
    </Panel>
  );
}

export function Mentors({ company, mentors }: { company: string; mentors: CompanyHub['mentors'] }) {
  return (
    <Panel title="Mock sessions" icon={CalendarClock} tone="blue" link={{ href: '/sessions', label: 'All slots' }}>
      {mentors.length === 0 ? (
        <Empty>No host has listed {company} yet. Any senior can still run you through a mock.</Empty>
      ) : (
        mentors.map((mentor) => (
          <Link key={mentor._id} href="/sessions" className={styles.miniRow}>
            <Avatar name={mentor.name} image={mentor.image} seed={mentor._id} size={32} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className={cn(styles.miniTitle, 'truncate')}>
                {mentor.name}
                <span className="dim">
                  {' '}
                  · {ROLE_META[mentor.role].label}
                  {mentor.rating !== null && ` · ${mentor.rating}/5`}
                </span>
              </div>
              <div className={styles.miniMeta}>
                {mentor.nextSlot
                  ? `${SESSION_TYPE_META[mentor.nextSlot.sessionType].label}, ${formatDateTime(mentor.nextSlot.startAt)}`
                  : mentor.headline || 'No open slots right now'}
              </div>
            </div>
            {mentor.openSlots > 0 && <Chip tone="teal">{pluralise(mentor.openSlots, 'slot')}</Chip>}
          </Link>
        ))
      )}
    </Panel>
  );
}

export function Contacts({ contacts }: { contacts: CompanyHub['contacts'] }) {
  return (
    <Panel title="Your contacts" icon={BookUser} tone="amber" link={{ href: '/black-book', label: 'Black Book' }}>
      {contacts.length === 0 ? (
        <Empty>Nobody in your Black Book works here. Contacts you add stay private to you.</Empty>
      ) : (
        contacts.map((contact) => (
          <Link key={contact._id} href="/black-book" className={styles.miniRow}>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className={cn(styles.miniTitle, 'truncate')}>{contact.name}</div>
              <div className={styles.miniMeta}>
                {contact.role} · last spoke {timeAgo(contact.lastContactedAt)}
              </div>
            </div>
          </Link>
        ))
      )}
    </Panel>
  );
}

export function Opportunities({ opportunities }: { opportunities: CompanyHub['opportunities'] }) {
  if (opportunities.length === 0) return null;
  return (
    <Panel title="Open now" icon={Briefcase} tone="rose">
      {opportunities.map((item) => (
        <Link key={item._id} href={item.href} className={styles.miniRow}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className={cn(styles.miniTitle, 'truncate')}>{item.title}</div>
            <div className={styles.miniMeta}>
              {item.kind === 'competition' ? 'Competition' : 'Opportunity'}
              {item.closesAt && ` · closes ${formatDate(item.closesAt)}`}
            </div>
          </div>
        </Link>
      ))}
    </Panel>
  );
}
