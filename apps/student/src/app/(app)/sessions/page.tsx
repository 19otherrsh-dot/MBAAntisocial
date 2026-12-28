'use client';

import { Suspense, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarPlus, CalendarClock, Inbox } from 'lucide-react';
import LoadProblem from '@campus/ui/LoadProblem';
import Button from '@campus/ui/Button';
import Dialog from '@campus/ui/Dialog';
import { Input, Select, Textarea } from '@campus/ui/Field';
import { Banner, EmptyState, Segmented, Chip } from '@campus/ui/Display';
import { useToast } from '@campus/ui/Toast';
import { nextPage, useApiQuery, useAction } from '@campus/ui/client/hooks';
import { useMe } from '@/lib/client/me';
import { api } from '@campus/ui/client/api';
import SessionList, { type Slot } from '@campus/ui/sessions/SessionList';
import {
  SESSION_TYPES,
  SESSION_TYPE_META,
  CANCELLATION_NOTICE_HOURS,
  MAX_ACTIVE_BOOKINGS_PER_MENTEE,
  type SessionType,
} from '@campus/core/constants';
import { toDateTimeLocalValue, formatDateTime } from '@campus/core/utils';
import styles from '../app.module.css';
import { offered, usePortal } from '@/lib/client/portal';
import ShowMore from '@campus/ui/ShowMore';

type View = 'open' | 'bookings' | 'hosting';

const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'open', label: 'Open slots' },
  { value: 'bookings', label: 'My bookings' },
  { value: 'hosting', label: 'Hosting' },
];

export default function SessionsPage() {
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 300 }} />}>
      <SessionsView />
    </Suspense>
  );
}

function SessionsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { me } = useMe();
  const portal = usePortal();

  const viewParam = searchParams.get('view');
  const view: View =
    viewParam === 'bookings' || viewParam === 'hosting' ? viewParam : 'open';

  // `?sessionType=` lets other pages link straight to, say, resume reviews.
  const [typeFilter, setTypeFilter] = useState<SessionType | ''>(() => {
    const requested = searchParams.get('sessionType');
    return (SESSION_TYPES as readonly string[]).includes(requested ?? '') ? (requested as SessionType) : '';
  });
  const [publishOpen, setPublishOpen] = useState(false);
  const [bookingSlot, setBookingSlot] = useState<Slot | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useMemo(
    () => ({ view, ...(typeFilter ? { sessionType: typeFilter } : {}) }),
    [view, typeFilter]
  );

  const { data, loading, error, refetch, mutate } = useApiQuery<{ slots: Slot[]; pagination: { page: number; hasMore: boolean } }>('/api/sessions', query);
  const slots = data?.slots ?? [];

  const setView = (next: View) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', next);
    router.replace(`/sessions?${params.toString()}`, { scroll: false });
  };

  const act = useCallback(
    async (slotId: string, body: Record<string, unknown>, successMessage: string) => {
      setBusyId(slotId);
      try {
        await api.patch(`/api/sessions/${slotId}`, body);
        toast.success(successMessage);
        refetch();
      } catch (caught) {
        toast.error('That did not go through', caught instanceof Error ? caught.message : undefined);
      } finally {
        setBusyId(null);
      }
    },
    [refetch, toast]
  );

  const activeBookings = view === 'bookings' ? slots.filter((s) => s.status === 'booked').length : 0;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h2 className={styles.pageTitle}>{portal.words.mocks}</h2>
          <p className={styles.pageSubtitle}>
            {view === 'open'
              ? `Open slots at ${me?.campus ?? 'your campus'}. Book up to ${MAX_ACTIVE_BOOKINGS_PER_MENTEE} at a time.`
              : view === 'bookings'
                ? 'Sessions you have booked, and the feedback from them.'
                : 'Slots you have published and the people who took them.'}
          </p>
        </div>

        {me?.canMentor && (
          <Button icon={<CalendarPlus size={16} />} onClick={() => setPublishOpen(true)}>
            Publish a slot
          </Button>
        )}
      </div>

      <div className={styles.toolbar}>
        <Segmented options={VIEWS} value={view} onChange={setView} ariaLabel="Session view" />

        {(loading || slots.length > 0 || typeFilter) && (
          <div className={styles.toolbarPush}>
            <Select
              aria-label="Filter by session type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as SessionType | '')}
              options={[
                { value: '', label: 'All types' },
                ...offered([...portal.sessions, 'career_chat', 'check_in'], SESSION_TYPE_META, typeFilter || undefined),
              ]}
            />
          </div>
        )}
      </div>

      {view === 'bookings' && activeBookings >= MAX_ACTIVE_BOOKINGS_PER_MENTEE && (
        <Banner variant="info" icon={<Inbox size={16} />} title="You are at your booking limit">
          {MAX_ACTIVE_BOOKINGS_PER_MENTEE} live sessions is the cap. It exists so seniors are not
          flooded — finish one and the next slot opens up.
        </Banner>
      )}

      {me?.canMentor && view === 'hosting' && !me.mentorProfile.acceptingBookings && (
        <Banner variant="warning" title="Hosting is switched off">
          Slots you publish will not be bookable until you turn on “accepting bookings”.{' '}
          <Link href="/profile" style={{ textDecoration: 'underline' }}>
            Set it up
          </Link>
          .
        </Banner>
      )}

      <LoadProblem error={error} />

      {loading ? (
        <div className={styles.cardList}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton" style={{ height: 132 }} />
          ))}
        </div>
      ) : slots.length === 0 ? (
        <EmptyState
          art={<CalendarClock size={40} strokeWidth={1.4} />}
          title={
            view === 'open'
              ? 'No open slots right now'
              : view === 'bookings'
                ? 'You have not booked anything yet'
                : 'You have not published any slots'
          }
          body={
            view === 'open'
              ? 'Seniors publish availability in bursts. Check back, or ask in the feed.'
              : view === 'bookings'
                ? 'Open slots are on the first tab. Book one — a bad mock now is cheaper than a bad interview later.'
                : 'Publish a window or two. You set the cap, and requests stop there.'
          }
          action={
            view === 'bookings' ? (
              <Button variant="secondary" onClick={() => setView('open')}>
                Browse open slots
              </Button>
            ) : view === 'hosting' && me?.canMentor ? (
              <Button onClick={() => setPublishOpen(true)}>Publish a slot</Button>
            ) : undefined
          }
        />
      ) : (
        <SessionList slots={slots} view={view} onChanged={refetch} onBook={setBookingSlot} messageHref={(person) => `/messages?peer=${person._id}`} />
      )}

      <ShowMore {...nextPage('/api/sessions', query, { data, mutate }, 'slots')} />

      <PublishDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onDone={() => {
          setPublishOpen(false);
          setView('hosting');
          refetch();
        }}
      />

      <BookDialog
        slot={bookingSlot}
        onClose={() => setBookingSlot(null)}
        onConfirm={async (slot, note) => {
          await act(slot._id, { action: 'book', bookingNote: note }, 'Slot booked');
          setBookingSlot(null);
          setView('bookings');
        }}
        busy={busyId !== null}
      />

    </>
  );
}

/* ───────────────────────── Publish ───────────────────────── */

function PublishDialog({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const { me } = useMe();

  // Defaults to a sensible next-day evening slot rather than an empty field.
  const defaultStart = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(19, 0, 0, 0);
    return toDateTimeLocalValue(start);
  }, []);

  const portal = usePortal();
  const offers = me?.mentorProfile.offers ?? [];
  const allowedTypes = offers.length > 0 ? offers : [...portal.sessions];
  const [chosenType, setSessionType] = useState<SessionType | null>(null);
  const sessionType = chosenType ?? allowedTypes[0];
  const [startAt, setStartAt] = useState(defaultStart);
  const [chosenMinutes, setMinutes] = useState<string | null>(null);
  const minutes = chosenMinutes ?? String(SESSION_TYPE_META[sessionType].defaultMinutes);
  const [notes, setNotes] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const publish = useAction(async () => {
    setFieldErrors({});
    const start = new Date(startAt);
    const end = new Date(start.getTime() + Number(minutes) * 60_000);

    const { clashes } = await api.post<{ clashes: boolean }>('/api/sessions', {
      sessionType,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      notes,
      meetingLink,
    });

    toast.success('Slot published', clashes ? 'Heads up: something in your calendar overlaps it.' : 'Juniors on your campus can book it now.');
    setNotes('');
    onDone();
  });


  if (!open) return null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Publish a slot"
      description="One window, one booking. Juniors see it the moment you save."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={publish.pending}>
            Cancel
          </Button>
          <Button onClick={() => publish.run()} loading={publish.pending}>
            Publish
          </Button>
        </>
      }
    >
      {publish.error && <Banner variant="danger">{publish.error}</Banner>}

      <Select
        label="Session type"
        value={sessionType}
        onChange={(event) => {
          const next = event.target.value as SessionType;
          setSessionType(next);
          setMinutes(String(SESSION_TYPE_META[next].defaultMinutes));
        }}
        options={allowedTypes.map((type) => ({
          value: type,
          label: SESSION_TYPE_META[type].label,
        }))}
        hint={SESSION_TYPE_META[sessionType].blurb}
      />

      <Input
        label="Starts at"
        type="datetime-local"
        value={startAt}
        onChange={(event) => setStartAt(event.target.value)}
        error={fieldErrors.startAt}
      />

      <Select
        label="Length"
        value={minutes}
        onChange={(event) => setMinutes(event.target.value)}
        options={[15, 20, 30, 45, 60, 90].map((value) => ({
          value: String(value),
          label: `${value} minutes`,
        }))}
      />

      <Input
        label="Meeting link"
        type="url"
        placeholder="https://meet.google.com/…"
        value={meetingLink}
        onChange={(event) => setMeetingLink(event.target.value)}
        optional
        hint="Your standing room works fine. Without one, whoever books cannot join."
        error={fieldErrors.meetingLink}
      />

      <Textarea
        label="Anything they should bring"
        placeholder={portal.examples.hostNote}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        maxLength={500}
        showCount
        rows={3}
        optional
      />
    </Dialog>
  );
}

/* ───────────────────────── Book ───────────────────────── */

function BookDialog({
  slot,
  onClose,
  onConfirm,
  busy,
}: {
  slot: Slot | null;
  onClose: () => void;
  onConfirm: (slot: Slot, note: string) => Promise<void>;
  busy: boolean;
}) {
  const usual = usePortal();
  const [note, setNote] = useState('');

  if (!slot) return null;

  const meta = SESSION_TYPE_META[slot.sessionType];

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Book ${meta.label.toLowerCase()} with ${slot.mentor.name}`}
      description={formatDateTime(slot.startAt)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              await onConfirm(slot, note.trim());
              setNote('');
            }}
            loading={busy}
          >
            Confirm booking
          </Button>
        </>
      }
    >
      <div className="row gap-2 wrap">
        <Chip tone={meta.tone}>{meta.label}</Chip>
      </div>

      {slot.notes && <p className={styles.slotNote}>{slot.notes}</p>}

      <Textarea
        label="What do you want out of this?"
        placeholder={usual.examples.ask}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={500}
        showCount
        rows={4}
        hint="Only your mentor sees this. A specific ask gets you a much better session."
        optional
      />

      <Banner variant="info">
        Cancelling within {CANCELLATION_NOTICE_HOURS} hours is recorded as a late cancellation. Not a
        punishment — just so hosts can see who reliably turns up.
      </Banner>
    </Dialog>
  );
}
