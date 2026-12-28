'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Ghost } from 'lucide-react';
import ShowMore from '@campus/ui/ShowMore';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select } from '@campus/ui/Field';
import { EmptyState, Chip, Stat, Banner, Explain } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { nextPage, useAction, useApiQuery } from '@campus/ui/client/hooks';
import { api } from '@campus/ui/client/api';
import { ROLE_TRACKS, ROLE_TRACK_META, type RoleTrack } from '@campus/core/constants';
import { formatInr, formatBand } from '@campus/core/money';
import { Figure, Row, Rows } from '@/components/rows/Rows';
import { formatDate } from '@campus/core/utils';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';

interface OfferStat {
  track: RoleTrack;
  offerType: 'internship' | 'full_time';
  avgBase: number;
  topBand: { low: number; high: number };
  avgBonus: number;
  count: number;
}

interface Offer {
  _id: string;
  company: string;
  role: string;
  location: string;
  /** A band, not the exact figure — see the API for why. */
  baseBand: { low: number; high: number };
  hasBonus: boolean;
  offerType: 'internship' | 'full_time';
  track: RoleTrack;
  reportedMonth: string;
}

interface OffersResponse {
  stats: OfferStat[];
  recent: Offer[];
  totalReports: number;
  pagination: { page: number; hasMore: boolean };
  minCohort: number;
  suppressedTracks: boolean;
}

const KIND = {
  full_time: { label: 'Full-time', per: 'a year' },
  internship: { label: 'Internship', per: 'a month' },
} as const;

/** "2026-12" as "Dec 2026". */
const monthName = (month: string) => formatDate(`${month}-15`, { day: undefined });

export default function OfferIntelPage() {
  // `useSearchParams` needs a Suspense boundary to keep the route prerenderable.
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
      <OfferIntel />
    </Suspense>
  );
}

function OfferIntel() {
  const params = useSearchParams();
  // `?report=1&company=…` arrives from the pipeline's offer celebration.
  const [showModal, setShowModal] = useState(params.get('report') === '1');
  const preset = {
    company: params.get('company') ?? '',
    role: params.get('role') ?? '',
    track: (ROLE_TRACKS as readonly string[]).includes(params.get('track') ?? '')
      ? (params.get('track') as RoleTrack)
      : undefined,
  };
  const { data, error, refetch, mutate } = useApiQuery<OffersResponse>('/api/offers');

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>Offer intel</h2>
          <p className={styles.pageSubtitle}>
            What your campus is actually being paid, reported anonymously.
          </p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setShowModal(true)}>
          Report an offer
        </Button>
      </div>

      <Explain title="How this stays anonymous">
        Nothing here stores who submitted what. There is no user field on the record at all, only a count on your account so nobody can file more
        than six. Each report shows a band rather than an exact figure, and only the month. A benchmark waits until {data?.minCohort ?? 5} people
        have reported for that track, because one exact salary at a named firm identifies a person on a campus this size.
      </Explain>

      <LoadProblem error={error} />

      {!data && !error && <div className="skeleton" style={{ height: 400 }} />}
      {data && (
        <>
          {data.totalReports > 0 && <section className={styles.section}>
            <h3 className={styles.sectionHead}>Benchmarks</h3>
            {data.stats.length > 0 ? (
              <div className={styles.statStrip}>
                {data.stats.map((stat) => (
                  <Stat
                    key={`${stat.track}-${stat.offerType}`}
                    label={`${ROLE_TRACK_META[stat.track].label}, ${KIND[stat.offerType].label.toLowerCase()}`}
                    value={formatInr(stat.avgBase)}
                    meta={`${KIND[stat.offerType].per}, top ${formatBand(stat.topBand)}, ${stat.count} reports`}
                  />
                ))}
              </div>
            ) : (
              <p className="dim" style={{ fontSize: 'var(--t-sm)' }}>
                {data.suppressedTracks
                  ? `Not enough reports yet. A benchmark appears once ${data.minCohort} people have reported for a track, so that no single figure points at anyone.`
                  : 'No offers reported yet.'}
              </p>
            )}
          </section>}

          <section className={styles.section}>
            {data.recent.length > 0 && <h3 className={styles.sectionHead}>Recent reports</h3>}
            {data.recent.length === 0 ? (
              <EmptyState
                art={<Ghost size={40} strokeWidth={1.4} />}
                title="It's quiet in here"
                body="Be the first to break the taboo and report an offer. Nobody sees that it was you."
                action={<Button onClick={() => setShowModal(true)}>Report an offer</Button>}
              />
            ) : (
              <Rows label="Recent reports">
                {data.recent.map((offer) => (
                  <Row
                    key={offer._id}
                    title={
                      <>
                        {offer.role}, {offer.company}
                        {offer.offerType === 'internship' && <Chip tone="amber">Internship</Chip>}
                      </>
                    }
                    meta={[offer.location, ROLE_TRACK_META[offer.track].label, monthName(offer.reportedMonth)].filter(Boolean).join(' · ')}
                    aside={<Figure value={formatBand(offer.baseBand)} note={`${KIND[offer.offerType].per}${offer.hasBonus ? ', plus a signing bonus' : ''}`} />}
                  />
                ))}
              </Rows>
            )}
            <ShowMore {...nextPage('/api/offers', {}, { data, mutate }, 'recent')} />
          </section>
        </>
      )}

      {showModal && (
        <DropOfferDialog
          preset={preset}
          onClose={() => setShowModal(false)}
          onDone={() => {
            setShowModal(false);
            refetch();
          }}
        />
      )}
    </>
  );
}

function DropOfferDialog({
  preset,
  onClose,
  onDone,
}: {
  preset: { company: string; role: string; track?: RoleTrack };
  onClose: () => void;
  onDone: () => void;
}) {
  const portal = usePortal();
  const toast = useToast();
  const [company, setCompany] = useState(preset.company);
  const [role, setRole] = useState(preset.role);
  const [location, setLocation] = useState('');
  const [baseSalary, setBaseSalary] = useState('');
  const [signingBonus, setSigningBonus] = useState('');
  const [offerType, setOfferType] = useState<'internship' | 'full_time'>('full_time');
  // Worked out as it is drawn, because the account, and so the field, may still be loading.
  const [chosenTrack, setTrack] = useState<RoleTrack | null>(preset.track ?? null);
  const track = chosenTrack ?? portal.tracks[0];

  const submit = useAction(async () => {
    await api.post('/api/offers', {
      company: company.trim(),
      role: role.trim(),
      location: location.trim(),
      baseSalary: parseInt(baseSalary, 10),
      signingBonus: parseInt(signingBonus, 10) || 0,
      offerType,
      track,
    });
    toast.success('Offer dropped', 'Thanks for paying it forward.');
    onDone();
  });

  const canSubmit = company && role && location && baseSalary && !isNaN(Number(baseSalary));

  return (
    <Dialog
      open
      onClose={onClose}
      title="Report an offer"
      description="Your account is never recorded against this. It publishes as a band, not an exact figure, so it cannot be traced back to you by elimination either."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submit.pending}>Cancel</Button>
          <Button variant="primary" onClick={() => submit.run()} loading={submit.pending} disabled={!canSubmit}>
            Report it anonymously
          </Button>
        </>
      }
    >
      {submit.error && <Banner variant="danger">{submit.error}</Banner>}

      <div className={styles.checkGrid}>
        <Input label="Company" placeholder="McKinsey & Company" value={company} onChange={(e) => setCompany(e.target.value)} autoFocus />
        <Input label="Role" placeholder="Associate" value={role} onChange={(e) => setRole(e.target.value)} />
      </div>

      <div className={styles.checkGrid}>
        <Select
          label="Type"
          value={offerType}
          onChange={(e) => setOfferType(e.target.value as 'internship' | 'full_time')}
          options={[
            { value: 'full_time', label: 'Full-time' },
            { value: 'internship', label: 'Internship' },
          ]}
        />
        <Select
          label="Track"
          value={track}
          onChange={(e) => setTrack(e.target.value as RoleTrack)}
          options={offered(portal.tracks, ROLE_TRACK_META, track)}
        />
      </div>

      <Input label="Location" placeholder="Mumbai" value={location} onChange={(e) => setLocation(e.target.value)} />

      <div className={styles.checkGrid}>
        <Input
          label={offerType === 'internship' ? 'Monthly stipend (₹)' : 'Fixed pay per year (₹)'}
          type="number"
          inputMode="numeric"
          placeholder={offerType === 'internship' ? '150000' : '2500000'}
          hint={Number(baseSalary) >= 1000 ? formatInr(Number(baseSalary)) : 'In rupees, no commas'}
          value={baseSalary}
          onChange={(e) => setBaseSalary(e.target.value)}
        />
        <Input
          label="Joining bonus (₹)"
          type="number"
          inputMode="numeric"
          placeholder="300000"
          value={signingBonus}
          onChange={(e) => setSigningBonus(e.target.value)}
          optional
        />
      </div>
    </Dialog>
  );
}
