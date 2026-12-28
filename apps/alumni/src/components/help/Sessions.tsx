'use client';

import { CalendarClock } from 'lucide-react';
import type { PortalId } from '@campus/core/portals';
import type { OfferInput } from '@campus/core/mentoring/offers';
import { formatDate, pluralise } from '@campus/core/utils';
import LoadProblem from '@campus/ui/LoadProblem';
import ButtonLink from '@campus/ui/ButtonLink';
import { Banner, EmptyState } from '@campus/ui/Display';
import { useApiQuery } from '@campus/ui/client/hooks';
import SessionList, { type Slot } from '@campus/ui/sessions/SessionList';
import styles from '@/app/(app)/app.module.css';
import Head from '../office/Head';

export interface OwnOffer {
  offer: OfferInput;
  isNew: boolean;
  usedThisMonth: number;
  field: PortalId;
}

const settle = (label: string) => <ButtonLink href="/help/settings" size="sm">{label}</ButtonLink>;

export default function Sessions() {
  const { data: own } = useApiQuery<OwnOffer>('/api/offer');
  const { data, error, refetch } = useApiQuery<{ slots: Slot[] }>('/api/sessions', { limit: 50 });
  // What is still to come, soonest first; then what is over, latest first, which is how the API sends it.
  const ahead = (data?.slots ?? []).filter((slot) => slot.status === 'booked').reverse();
  const past = (data?.slots ?? []).filter((slot) => slot.status !== 'booked');

  return (
    <>
      <Head title="Help students" body="Fifteen minutes from someone who has been there is worth a term of guessing." />
      <div className={styles.stack}>
        {own && !own.offer.active && (
          <Banner variant="info" title={own.isNew ? 'Students cannot find you yet' : 'You are not taking requests'} action={settle(own.isNew ? 'Set it up' : 'Your offer')}>
            {own.isNew ? 'Say what you do and when you are free. You set how many requests you take in a month, and can switch it off whenever you like.' : 'Switch it back on when you have time. Anything already booked still stands.'}
          </Banner>
        )}
        {own?.offer.active && (
          <p className={styles.hint} role="status">
            {own.usedThisMonth >= own.offer.monthlyLimit
              ? `You have had all ${pluralise(own.offer.monthlyLimit, 'request')} you take in a month, so nobody else can ask until ${nextMonth()}.`
              : `${own.usedThisMonth} of ${pluralise(own.offer.monthlyLimit, 'request')} this month.`}
          </p>
        )}
        <LoadProblem error={error} />
        {!data && !error && <div className="skeleton" style={{ height: 200 }} />}
        {data?.slots.length === 0 && <EmptyState art={<CalendarClock size={32} strokeWidth={1.4} />} title="Nothing booked" body="When a student picks a time, it appears here and you get an email." />}
        {ahead.length > 0 && <SessionList slots={ahead} view="hosting" onChanged={refetch} />}
        {past.length > 0 && <section className={styles.stack} aria-labelledby="past"><h2 id="past" className={styles.section}>Earlier</h2><SessionList slots={past} view="hosting" onChanged={refetch} /></section>}
      </div>
    </>
  );
}

function nextMonth(): string {
  const now = new Date();
  return formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 1), { year: undefined });
}
