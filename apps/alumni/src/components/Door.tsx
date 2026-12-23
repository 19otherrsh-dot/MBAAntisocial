'use client';

import { useCallback, useEffect, useState } from 'react';
import { Camera, CameraOff, Search } from 'lucide-react';
import { formatTime } from '@campus/core/utils';
import Button from '@campus/ui/Button';
import { Banner, Chip } from '@campus/ui/Display';
import { Input } from '@campus/ui/Field';
import StepUpGate from '@campus/ui/security/StepUpGate';
import { hashOf, matching, type Guest } from '@/lib/door/list';
import { useDoor } from '@/lib/door/useDoor';
import { useScanner } from '@/lib/door/useScanner';
import appStyles from '@/app/(app)/app.module.css';
import styles from './events/events.module.css';
import KeepOffline from './KeepOffline';

type Answer = { tone: 'in' | 'again' | 'no'; title: string; detail: string; guest?: Guest };
const MOST_SHOWN = 60;
const about = ({ type, with: host }: Guest) => (!host ? type : /^guest$/i.test(type) ? `Guest of ${host}` : `${type}, guest of ${host}`);

/** Checking people in. Everything here works with no signal, once the list has been on this phone. */
export default function Door({ eventId }: { eventId: string }) {
  const { event, people, unsent, trouble, stored, loaded, mark, sync } = useDoor(eventId);
  const [scanning, setScanning] = useState(false);
  const [typed, setTyped] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);

  const checkIn = useCallback((guest: Guest) => {
    if (guest.inAt) return setAnswer({ tone: 'again', title: guest.name, detail: `Already came in at ${formatTime(guest.inAt)}. ${about(guest)}`, guest });
    void mark(guest, true);
    setAnswer({ tone: 'in', title: guest.name, detail: about(guest), guest });
    navigator.vibrate?.(60);
  }, [mark]);
  const { video, problem } = useScanner(scanning, (code) => void (async () => {
    const hash = await hashOf(code);
    const guest = hash && people.find((each) => each.hash === hash);
    if (guest) return checkIn(guest);
    setAnswer({ tone: 'no', title: 'Not on the list', detail: 'It may be for something else, or cancelled. Try their name.' });
    navigator.vibrate?.([60, 60, 60]);
  })());
  const undo = (guest: Guest) => { void mark(guest, false); setAnswer(null); };

  if (trouble?.kind === 'code') {
    return <main className={appStyles.stack} style={{ padding: 'var(--s-5)' }}>{unsent > 0 && <Banner variant="warning">{unsent} waiting to be sent. They are safe on this phone.</Banner>}<StepUpGate setupHref="/me#security"><Again sync={sync} /></StepUpGate></main>;
  }
  if (!event || trouble?.kind === 'refused') {
    return (
      <main className={appStyles.stack} style={{ maxWidth: 460, margin: '0 auto', padding: 'var(--s-6) var(--s-4)' }}>
        <h1 className={appStyles.section}>Check people in</h1>
        {trouble?.kind === 'refused' && <Banner variant="danger">{trouble.message}</Banner>}
        {trouble?.kind === 'signal' && <Banner variant="warning" title="The list is not on this phone yet">It needs a connection once. After that, it works without.</Banner>}
        {!trouble && !loaded && <div className="skeleton" style={{ height: 240 }} />}
        {trouble && <div><Button variant="secondary" onClick={() => void sync()}>Try again</Button></div>}
      </main>
    );
  }

  const inside = people.filter((guest) => guest.inAt).length;
  const shown = matching(people, typed);
  return (
    <main className={appStyles.stack} style={{ maxWidth: 980, margin: '0 auto', padding: 'var(--s-4)' }}>
      <div className={appStyles.cardHead}>
        <div>
          <h1 className={appStyles.section}>{event.title}</h1>
          <p className={appStyles.hint}>{inside} of {people.length} are in</p>
        </div>
        {/* A full load: this page may have come from the phone. */}
        <a href={`/organise/${eventId}`} className={appStyles.postLink}>Done</a>
      </div>
      <div role="status" className={appStyles.stack} style={{ gap: 'var(--s-1)' }}>
        {trouble?.kind === 'signal' ? <Banner variant="warning">No signal. Carry on, {unsent > 0 ? `${unsent} will be sent` : 'everything will be sent'} when it is back.</Banner> : unsent > 0 && <p className={appStyles.hint}>Sending {unsent}</p>}
        {!stored && <Banner variant="warning">This browser is not letting us save anything, perhaps because it is private. Keep this page open until everything is sent.</Banner>}
      </div>
      {stored && <KeepOffline ready="Ready to work without a signal." />}
      <div className={styles.door}>
        <div className={appStyles.stack}>
          <div className={`${styles.answer} ${answer ? styles[answer.tone] : ''}`} role="alert">
            {answer ? <><strong>{answer.tone === 'in' ? `${answer.title} is in` : answer.title}</strong>{answer.detail}</> : <span className={appStyles.hint}>Scan a ticket, or tap a name.</span>}
          </div>
          {answer?.guest && answer.tone !== 'no' && <div><Button size="sm" variant="ghost" onClick={() => undo(answer.guest!)}>{answer.tone === 'in' ? 'Undo' : 'They have not come in yet'}</Button></div>}
          {scanning && <div className={styles.camera} hidden={problem !== ''}><video ref={video} muted playsInline aria-label="Camera" /></div>}
          {problem && <Banner variant="warning">{problem}</Banner>}
          <Button size="lg" variant={scanning ? 'secondary' : 'primary'} icon={scanning ? <CameraOff size={18} /> : <Camera size={18} />} onClick={() => setScanning(!scanning)}>{scanning ? 'Stop the camera' : 'Scan tickets'}</Button>
        </div>
        <section className={appStyles.stack} aria-label="Guest list">
          <Input label="Find by name" type="search" autoComplete="off" icon={<Search size={15} />} value={typed} onChange={(change) => setTyped(change.target.value)} />
          <div className={styles.names}>
            {shown.length === 0 && <p className={appStyles.hint}>{people.length ? 'Nobody by that name.' : 'Nobody has booked.'}</p>}
            {shown.slice(0, MOST_SHOWN).map((guest) => (
              <div key={guest.id} className={styles.name}>
                <span>{guest.name}<br /><span className={appStyles.hint}>{about(guest)}</span></span>
                {guest.inAt ? <span className="row gap-2"><Chip tone="teal">{formatTime(guest.inAt)}</Chip><Button size="sm" variant="ghost" aria-label={`Undo ${guest.name}`} onClick={() => undo(guest)}>Undo</Button></span> : <Button size="sm" aria-label={`Let ${guest.name} in`} onClick={() => checkIn(guest)}>Let in</Button>}
              </div>
            ))}
            {shown.length > MOST_SHOWN && <p className={appStyles.hint}>{shown.length - MOST_SHOWN} more. Type a name.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}

/** Carries on as soon as the code has been accepted. */
function Again({ sync }: { sync: () => Promise<void> }) {
  useEffect(() => void sync(), [sync]);
  return <div className="skeleton" style={{ height: 240 }} />;
}
