import type { Metadata } from 'next';
import { APPS } from '@campus/core/apps';
import DeleteAccount from '@campus/ui/legal/DeleteAccount';

export const metadata: Metadata = { title: 'Delete your account' };

export default function DeleteAccountPage() {
  return (
    <DeleteAccount
      app={APPS.alumni.name} where="You"
      goes={[
        'Your profile, photo, posts, replies and choices.',
        'Your sessions, programmes, openings and what you offered to help with. Whoever you had one booked with is told it is cancelled.',
        'Your membership card. A regular gift is stopped with your bank first.',
        'Your name on bookings for events.',
      ]}
      stays={[
        'Receipts for what you paid and gave, with the details you gave for tax, because tax law makes your college keep them. They are no longer linked to an account.',
        'Your college’s own record that you graduated. It belongs to the college. When you delete your account you can tick a box that asks it to delete that too.',
        'Your college’s log of actions such as someone joining, with the name at the time, so that it can show what was done.',
        'What you agreed to and when, no longer linked to your name.',
      ]}
    />
  );
}
