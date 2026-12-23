'use client';

import { signOut } from 'next-auth/react';
import { forgetKept } from './offline';

/** The one way out of the app. Takes what was kept for offline with it. */
export const leave = async (callbackUrl: string): Promise<void> => {
  await forgetKept();
  await signOut({ callbackUrl });
};
