'use client';

import { useToast } from '@campus/ui/Toast';
import { api } from '@campus/ui/client/api';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { useMe, type Me } from '@/lib/client/me';

/** Changes something about the account, here and on the server. */
export function useSave() {
  const { patch } = useMe();
  const toast = useToast();
  return useButtonAction(async (changes: Partial<Me>) => {
    await api.patch('/api/me', changes);
    patch(changes);
    toast.success('Saved');
  });
}
