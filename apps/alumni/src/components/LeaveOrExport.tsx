'use client';

import YourData from '@campus/ui/security/YourData';

/** Kept in one place, because people who are still waiting to be let in need it as much as members do. */
export default function LeaveOrExport({ onDeleted }: { onDeleted: () => Promise<void> }) {
  return (
    <YourData
      body="Download a copy of everything stored about you, or delete your account. One account covers every college and both apps, so deleting it removes you from all of them."
      whatGoes="Your profile, posts and replies are deleted, and college emails stop."
      onDeleted={onDeleted}
      askColleges={{
        label: 'Ask my college to delete its own record of me too',
        hint: 'Your college keeps its own list of who graduated. This asks it to remove you. The decision is the college’s.',
      }}
    />
  );
}
