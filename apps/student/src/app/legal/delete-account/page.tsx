import type { Metadata } from 'next';
import DeleteAccount from '@campus/ui/legal/DeleteAccount';
import styles from '../../(app)/app.module.css';
import { APPS } from '@campus/core/apps';

export const metadata: Metadata = { title: 'Delete your account' };

export default function DeleteAccountPage() {
  return (
    <div className={styles.prose}>
      <DeleteAccount
        app={APPS.student.name} where="Profile, then Your data"
        goes={[
          'Your profile, tasks, applications, contacts, CVs, flashcards, points and settings.',
          'Your messages, posts, comments, uploads and course reviews, for everyone.',
          'Your sessions, programmes and referral requests. Whoever you had one booked with is told it is cancelled.',
          'Your devices, calendar connection and permissions.',
        ]}
        stays={[
          'Interview questions you logged, without your name, because the next batch practises with them.',
          'Offer reports, which were never linked to you.',
          'Your institute’s log of actions such as a role being changed, with the name at the time, so that it can show what was done.',
          'Which choices about your data you made and when, no longer linked to your name.',
        ]}
      />
    </div>
  );
}
