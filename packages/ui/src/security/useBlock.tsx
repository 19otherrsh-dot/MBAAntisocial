'use client';

import { useToast } from '../Toast';
import { api, errorMessage } from '../client/api';
import { useConfirm } from '../useConfirm';

/** Asks, blocks, and says so. Render `dialog` wherever this is used. */
export function useBlock(onBlocked: () => void) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const block = async (person: { id: string; name: string }) => {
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
  return { block, dialog };
}
