'use client';

import { useParams } from 'next/navigation';
import Programme from '@campus/ui/help/Programme';

export default function ProgrammePage() {
  const { id } = useParams<{ id: string }>();
  return <Programme id={id} back={{ href: '/mentors?view=programmes', label: 'My programmes' }} />;
}
