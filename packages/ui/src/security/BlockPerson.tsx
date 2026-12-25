'use client';

import { Ban } from 'lucide-react';
import Button from '../Button';
import { useToast } from '../Toast';
import { api, errorMessage } from '../client/api';
import { useConfirm } from '../useConfirm';

/** Stops two people from reaching or seeing each other. Undone under "People you blocked". */
export default function BlockPerson({ person, onBlocked, iconOnly }: { person: { id: string; name: string }; onBlocked: () => void; iconOnly?: boolean }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const block = async () => {
    const sure = await confirm({
      title: `Block ${person.name}?`,
      body: `You will not see each other’s posts or messages, and neither of you can book or ask the other for anything. ${person.name} is not told. You may still meet in a group, such as a study room, and sessions already booked stay until one of you cancels.`,
      confirmLabel: 'Block', destructive: true,
    });
    if (!sure) return;
    try {
      await api.post('/api/blocks', { person: person.id });
      toast.success(`${person.name} is blocked`, 'You can undo this in your profile.');
      onBlocked();
    } catch (error) {
      toast.error('Could not block them', errorMessage(error));
    }
  };
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Ban size={14} />} aria-label={`Block ${person.name}`} title={iconOnly ? 'Block' : undefined} onClick={() => void block()}>{!iconOnly && 'Block'}</Button>
      {dialog}
    </>
  );
}
