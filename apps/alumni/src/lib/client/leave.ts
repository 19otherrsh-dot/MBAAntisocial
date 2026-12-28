'use client';

import { signOut } from 'next-auth/react';
import { forgetDrafts } from '@campus/ui/client/useDraft';
import { forgetKept } from './offline';

/** The one way out of the app. Takes what was kept for offline with it. */
export const leave = async (callbackUrl: string): Promise<void> => {
  forgetDrafts();
  await forgetKept();
  await signOut({ callbackUrl });
};
