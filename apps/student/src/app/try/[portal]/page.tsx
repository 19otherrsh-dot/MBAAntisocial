import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APPS } from '@campus/core/apps';
import { courseOf, itemsOf } from '@campus/core/lessons/course';
import { isPortal, PORTAL_IDS, PORTALS } from '@campus/core/portals';
import TryLesson from './TryLesson';

type Props = { params: Promise<{ portal: string }> };

export const generateStaticParams = () => PORTAL_IDS.map((portal) => ({ portal }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { portal } = await params;
  if (!isPortal(portal)) return {};
  return { title: `Try a lesson: ${PORTALS[portal].name}`, description: `Six quick questions from ${APPS.student.name}. No account needed.` };
}

/** The first lesson of a field, for anyone. Nothing is kept, and nobody is asked who they are. */
export default async function TryPage({ params }: Props) {
  const { portal } = await params;
  if (!isPortal(portal)) notFound();
  const [unit] = courseOf(portal);
  const [lesson] = unit.lessons;
  return <TryLesson portal={portal} field={PORTALS[portal].name} title={lesson.title} items={itemsOf(lesson)} />;
}
