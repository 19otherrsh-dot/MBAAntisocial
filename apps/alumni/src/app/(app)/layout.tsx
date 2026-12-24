import { brandForMember } from '@campus/core/branding/resolve';
import { confirmFromList, profileOf } from '@campus/core/alumni/members';
import { currentViewer } from '@campus/core/membership/viewer';
import { isRaising } from '@campus/core/giving/read';
import BrandStyle from '@campus/ui/BrandStyle';
import Notice from '@campus/ui/Notice';
import { LogoMark } from '@/components/Logo';
import Shell from '@/components/Shell';
import SignOutButton, { SessionEnded } from '@/components/SignOut';
import Waiting from '@/components/Waiting';
import { ledBy } from '@/lib/organiser';
import { ViewerProvider } from '@/lib/client/viewer';

/** The front door. Everyone past it is a confirmed alum or staff of the college they are looking at. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer();
  if (viewer.status === 'signed-out') return <SessionEnded />;
  if (viewer.status === 'no-college') {
    return (
      <Notice
        logo={<LogoMark size={40} />}
        title="Nothing here for you yet"
        body="This is for alumni and staff of colleges that have opened it. If your college has, ask it for a link to join."
      >
        <SignOutButton />
      </Notice>
    );
  }

  const { actor, colleges } = viewer;
  const brand = await brandForMember(actor.id, actor.membershipId);
  // Someone who signed up as an alum before their college uploaded its list may be on it by now.
  const confirmed = actor.isVerified || (await confirmFromList(actor.id, actor.campus));
  const [profile, leads, hasAppeals] = confirmed ? await Promise.all([profileOf(actor.id, actor.campus), ledBy(actor), isRaising(actor.campus)]) : [null, [], false];

  return (
    <ViewerProvider
      viewer={{
        id: actor.id, name: actor.name, email: actor.email, college: actor.campusName ?? actor.campus,
        isOffice: Boolean(actor.isAlumniOffice), isAdmin: actor.isAdmin, hasAppeals, isAlum: Boolean(profile), gradYear: profile?.gradYear ?? null, canOrganise: Boolean(actor.isAlumniOffice) || leads.length > 0,
      }}
    >
      <BrandStyle css={brand?.css} />
      {confirmed ? <Shell brand={brand} colleges={colleges}>{children}</Shell> : <Waiting brand={brand} colleges={colleges} />}
    </ViewerProvider>
  );
}
