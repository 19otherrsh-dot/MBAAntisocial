'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Download, Upload } from 'lucide-react';
import { METRIC_META, type Metric } from '@campus/core/plans/registry';
import { pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, Progress, Stat } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import type { OfficeOverview } from '@/lib/records/service';
import styles from '@/app/(app)/app.module.css';
import CopyLink from './CopyLink';
import FirstSteps from './FirstSteps';
import Head from './Head';
import Openings from './Openings';

type Counts = OfficeOverview['counts'];
/** What needs a person, most pressing first. A new kind of work is a new entry. */
const TODO: ReadonlyArray<{ count: keyof Counts; href: string; text: (count: number) => string }> = [
  { count: 'waiting', href: '/office/approvals', text: (count) => `${pluralise(count, 'person', 'people')} waiting to be let in` },
  { count: 'reported', href: '/office/reports', text: (count) => `${pluralise(count, 'reported post')} to look at` },
  { count: 'looks', href: '/office/reports', text: (count) => `${pluralise(count, 'person', 'people')} asked for a second look at something hidden` },
  { count: 'askedToDelete', href: '/office/records?state=asked_to_delete', text: (count) => `${pluralise(count, 'person', 'people')} asked you to delete their record` },
  { count: 'wrongPerson', href: '/office/records?state=wrong_person', text: (count) => `${pluralise(count, 'address', 'addresses')} belong to someone else` },
];

/** The parts of the plan this office uses up. The rest is the college admin’s to watch. */
const OURS: readonly Metric[] = ['records', 'members', 'emails'];

const never = () => () => {};

export default function Overview() {
  const { data, error } = useApiQuery<OfficeOverview>('/api/office/overview');
  const origin = useSyncExternalStore(never, () => window.location.origin, () => '');
  if (error) return <LoadProblem error={error} />;
  if (!data) return <div className="skeleton" style={{ height: 420 }} />;
  const { counts } = data;
  const todo = TODO.filter((item) => counts[item.count] > 0);

  return (
    <>
      <Head title="Alumni office" body={`Everything ${data.college} needs to bring its alumni together.`}>
        <ButtonLink href="/office/import" icon={<Upload size={16} />}>Import a list</ButtonLink>
      </Head>
      <div className={styles.stack}>
        {!data.emailReady && <Banner variant="warning" title="Email is not set up">Invitations and news cannot be sent yet. You can still copy personal links, or share the QR code below. Ask the platform team to add email.</Banner>}
        {data.emailReady && !data.bouncesReady && <Banner variant="warning" title="Bounces are not being tracked">Emails go out, but addresses that do not work are not noticed. Ask the platform team to finish setting it up.</Banner>}
        {data.limited && <Banner variant="warning" title="Your college’s plan has ended">Everything is still here, and everyone can still sign in. Nobody new can join, and bulk email and uploads are off, until your college’s administrator renews it.</Banner>}
        <FirstSteps data={data} />
        {todo.length > 0 && (
          <section className={styles.card} aria-labelledby="todo">
            <h2 id="todo" className={styles.section}>Needs you</h2>
            {todo.map((item) => (
              <div key={item.count} className="row gap-3 wrap">
                <span className="grow">{item.text(counts[item.count])}</span>
                <ButtonLink href={item.href} size="sm" variant="secondary" aria-label={`Open: ${item.text(counts[item.count])}`}>Open</ButtonLink>
              </div>
            ))}
          </section>
        )}
        <div className={styles.stats}>
          <Stat value={counts.records} label="On your list" />
          <Stat value={counts.invited} label="Invited, not joined yet" meta={counts.noEmail ? `${counts.noEmail.toLocaleString('en-IN')} have no email` : undefined} />
          <Stat value={counts.members} label="Members" />
          <Stat value={counts.listed} label="In the directory" />
        </div>
        <section className={styles.card} aria-labelledby="help">
          <h2 id="help" className={styles.section}>Help for students</h2>
          <div className={styles.stats}>
            <Stat value={data.help.mentors} label="Taking requests" />
            <Stat value={data.help.sessions} label="Sessions held" />
            <Stat value={data.help.programmes} label="Programmes started" />
            <Stat value={data.help.referred} label="Referrals made" meta={data.help.offers ? `${pluralise(data.help.offers, 'offer')} came of them` : undefined} />
          </div>
          <Openings />
        </section>
        <section className={styles.card} aria-labelledby="qr">
          <h2 id="qr" className={styles.section}>Your join page</h2>
          {data.joinOpen ? (
            <div className="row gap-5 wrap" style={{ alignItems: 'flex-start' }}>
              {/* An SVG from our own API, so there is nothing for next/image to do. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.qr} src="/api/office/qr" alt="QR code for your join page" width={180} height={180} />
              <div className={`${styles.stack} grow`} style={{ minWidth: 220 }}>
                <p className={styles.hint}>Put it on a poster, a slide or an invitation. People on your list get their link by email; anyone else is confirmed by their batch or by you.</p>
                <CopyLink url={`${origin}/join/${data.slug}`} />
                <div><ButtonLink plain href="/api/office/qr" download="join-qr.svg" variant="secondary" icon={<Download size={16} />}>Download the code</ButtonLink></div>
              </div>
            </div>
          ) : (
            <p className={styles.hint}>It is closed, so only people with a personal link can join. You can open it in <Link href="/office/settings" style={{ textDecoration: 'underline' }}>Settings</Link>.</p>
          )}
        </section>
        {!data.limited && <section className={styles.card} aria-labelledby="plan">
          <h2 id="plan" className={styles.section}>What your plan includes</h2>
          {data.usage.filter((line) => OURS.includes(line.metric)).map((line) => (
            <div key={line.metric} className="stack gap-2">
              <div className="row gap-3"><span className="grow">{METRIC_META[line.metric].label} {METRIC_META[line.metric].period}</span><span className={styles.hint}>{line.used.toLocaleString('en-IN')} of {line.limit.toLocaleString('en-IN')}</span></div>
              <Progress value={line.used} max={line.limit} label={METRIC_META[line.metric].label} />
            </div>
          ))}
        </section>}
      </div>
    </>
  );
}
