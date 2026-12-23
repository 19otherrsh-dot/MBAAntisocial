import type { Metadata } from 'next';
import { verifyCard } from '@campus/core/dues/service';
import connectDB from '@campus/core/mongodb';
import { formatDate, formatDateTime } from '@campus/core/utils';
import Notice from '@campus/ui/Notice';
import { LogoMark } from '@/components/Logo';

export const metadata: Metadata = { title: 'Check a card', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** What scanning a membership card opens. For anyone: a shop giving a discount has no account here. */
export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  await connectDB();
  const card = await verifyCard((await params).code);
  if (!card) return <Notice logo={<LogoMark size={40} />} title="This card is not valid" body="It may have been replaced, or not be a real one. Ask to see the card in the app." />;
  const who = `${card.name}, class of ${card.gradYear}, ${card.college}. Member ${card.number}.`;
  return card.current ? (
    <Notice logo={<LogoMark size={40} />} title="Current member" body={`${who} ${card.lifetime ? 'Member for life.' : `Valid until ${formatDate(card.endsAt!)}.`} Checked ${formatDateTime(new Date())}.`} />
  ) : (
    <Notice logo={<LogoMark size={40} />} title="This membership has ended" body={`${who} ${card.endsAt ? `It ended on ${formatDate(card.endsAt)}.` : ''}`} />
  );
}
