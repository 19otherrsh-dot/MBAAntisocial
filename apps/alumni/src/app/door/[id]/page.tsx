import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { brandForMember } from '@campus/core/branding/resolve';
import BrandStyle from '@campus/ui/BrandStyle';
import Door from '@/components/Door';
import { ledBy } from '@/lib/organiser';
import { pageMember } from '@/lib/page-member';

export const metadata: Metadata = { title: 'Check people in' };

/** Carries no names itself, because phones keep a copy of it. The list comes separately, from a route that checks properly. */
export default async function DoorPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await pageMember();
  if (!actor.isAlumniOffice && (await ledBy(actor)).length === 0) notFound();
  const brand = await brandForMember(actor.id, actor.membershipId);
  return <><BrandStyle css={brand?.css} /><Door eventId={(await params).id} /></>;
}
