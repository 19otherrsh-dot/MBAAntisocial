import type { Metadata } from 'next';
import { wordsHere } from '@campus/core/i18n/server';
import { auth } from '@campus/core/auth';
import Claim from '@/components/joining/Claim';
import ConfirmRequest from '@/components/joining/ConfirmRequest';

// The address holds a personal link, so it is not passed on to any site linked from here.
export const generateMetadata = async (): Promise<Metadata> => ({ title: (await wordsHere()).say('Join'), referrer: 'no-referrer', robots: { index: false } });

export default async function ClaimPage({ searchParams }: { searchParams: Promise<{ token?: string | string[]; request?: string | string[] }> }) {
  const { token, request } = await searchParams;
  if (typeof request === 'string') return <ConfirmRequest token={request} />;
  const session = await auth();
  return <Claim token={typeof token === 'string' ? token : ''} signedInAs={session?.user?.email ?? null} />;
}
