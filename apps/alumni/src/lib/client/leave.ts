'use client';

import { signOut } from 'next-auth/react';

/** The one way out of the app. */
export const leave = async (callbackUrl: string): Promise<void> => {
  await signOut({ callbackUrl });
};
