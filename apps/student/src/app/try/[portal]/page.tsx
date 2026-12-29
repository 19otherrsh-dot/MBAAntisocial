import { PORTAL_IDS } from '@campus/core/portals';
import { describeTry, OpenTry } from './open';

type Props = { params: Promise<{ portal: string }> };

export const generateStaticParams = () => PORTAL_IDS.map((portal) => ({ portal }));
export const generateMetadata = async ({ params }: Props) => describeTry((await params).portal);

/** The first lesson of a field, for someone who has not signed up. */
export default async function TryPage({ params }: Props) {
  return <OpenTry portal={(await params).portal} />;
}
