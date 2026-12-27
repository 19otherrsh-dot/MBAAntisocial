'use client';

import { Ban } from 'lucide-react';
import Button from '../Button';
import { useBlock } from './useBlock';

/** Stops two people from reaching or seeing each other. Undone under "People you blocked". */
export default function BlockPerson({ person, onBlocked, iconOnly }: { person: { id: string; name: string }; onBlocked: () => void; iconOnly?: boolean }) {
  const { block, dialog } = useBlock(onBlocked);
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Ban size={14} />} aria-label={`Block ${person.name}`} title={iconOnly ? 'Block' : undefined} onClick={() => void block(person)}>{!iconOnly && 'Block'}</Button>
      {dialog}
    </>
  );
}
