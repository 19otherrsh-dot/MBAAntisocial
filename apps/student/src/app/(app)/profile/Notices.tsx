'use client';

import { useState } from 'react';
import { api } from '@campus/ui/client/api';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { Select, Switch } from '@campus/ui/Field';
import { REMINDER_HOURS, sayHour } from '@campus/core/lessons/hours';
import { useToast } from '@campus/ui/Toast';
import PushSettings from '@/components/push/PushSettings';
import { useMe, type Me, type NotificationPrefs } from '@/lib/client/me';
import styles from '../app.module.css';

interface Notice {
  key: keyof NotificationPrefs;
  label: string;
  hint: string;
  /** About what only someone who studies here has. */
  studentOnly?: boolean;
}
const NOTICES: readonly Notice[] = [
  { key: 'sessionReminders', label: 'Session activity', hint: 'Bookings, cancellations, and reschedules.', studentOnly: true },
  { key: 'deadlineReminders', label: 'Deadlines', hint: 'Tasks and competition registrations closing soon.', studentOnly: true },
  { key: 'feedComments', label: 'Replies', hint: 'When someone replies to something you posted.' },
  { key: 'email', label: 'Email me the important ones', hint: 'Session bookings, reminders, and deadlines — with calendar invites.' },
  { key: 'digest', label: 'Weekly summary', hint: 'One email a week. Off by default.', studentOnly: true },
];

/** What someone is told about, and where. */
export default function Notices({ me, isStaff }: { me: Me; isStaff: boolean }) {
  const { patch } = useMe();
  const toast = useToast();
  const [prefs, setPrefs] = useState(me.notificationPrefs);
  const save = useButtonAction(async (key: keyof NotificationPrefs, on: boolean) => {
    // Only the one that changed, so that two pressed quickly do not undo each other.
    await api.patch('/api/me', { notificationPrefs: { [key]: on } });
    toast.success('Saved');
  });
  const remind = useButtonAction(async (practiceAt: number | null) => { await api.patch('/api/me', { practiceAt }); toast.success('Saved'); });
  return (
    <section className={styles.settingsGroup}>
      <div>
        <h3 className={styles.settingsTitle}>Notifications</h3>
        <p className={styles.settingsHint}>Everything here tells you something happened. Nothing tells you what you are missing.</p>
      </div>
      {NOTICES.filter(({ studentOnly }) => !studentOnly || !isStaff).map(({ key, label, hint }) => (
        <Switch
          key={key}
          label={label}
          hint={isStaff && key === 'email' ? 'Reports, replies, and anything about your account.' : hint}
          checked={prefs?.[key] ?? key === 'email'}
          onChange={(on) => {
            const next = { ...prefs, [key]: on };
            setPrefs(next);
            patch({ notificationPrefs: next });
            void save.run(key, on);
          }}
        />
      ))}
      {!isStaff && (
        <Select
          label="Remind me of a lesson"
          hint="Once a day, and not if you have done one already. It reaches you on devices you turned on below."
          value={me.practiceAt === null ? 'never' : String(me.practiceAt)}
          options={[{ value: 'never', label: 'Never' }, ...REMINDER_HOURS.map((hour) => ({ value: String(hour), label: `At ${sayHour(hour)}` }))]}
          onChange={(event) => { const practiceAt = event.target.value === 'never' ? null : Number(event.target.value); patch({ practiceAt }); void remind.run(practiceAt); }}
        />
      )}
      <PushSettings />
    </section>
  );
}
