import { courseOf } from '@campus/core/lessons/course';
import { PORTAL_IDS } from '@campus/core/portals';
import { describeTry, OpenTry } from '../open';

type Props = { params: Promise<{ portal: string; lesson: string }> };

export const generateStaticParams = () => PORTAL_IDS.flatMap((portal) => courseOf(portal).flatMap(({ lessons }) => lessons.map(({ id }) => ({ portal, lesson: id }))));
export const generateMetadata = async ({ params }: Props) => { const { portal, lesson } = await params; return describeTry(portal, lesson); };

/** One particular lesson, which someone was sent as a challenge. */
export default async function ChallengePage({ params }: Props) {
  const { portal, lesson } = await params;
  return <OpenTry portal={portal} id={lesson} />;
}
