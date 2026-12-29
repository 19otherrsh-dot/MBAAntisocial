import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APPS } from '@campus/core/apps';
import { courseOf, itemsOf } from '@campus/core/lessons/course';
import { isPortal, PORTALS } from '@campus/core/portals';
import TryLesson from './TryLesson';

/** One of a field's lessons, by its name, or else its first. */
function find(portal: string, id?: string) {
  if (!isPortal(portal)) return null;
  const lessons = courseOf(portal).flatMap((unit) => unit.lessons);
  const lesson = id === undefined ? lessons[0] : lessons.find((each) => each.id === id);
  return lesson ? { portal, lesson } : null;
}

export function describeTry(portal: string, id?: string): Metadata {
  const found = find(portal, id);
  if (!found) return {};
  return { title: `Try a lesson: ${id ? found.lesson.title : PORTALS[found.portal].name}`, description: `${found.lesson.exercises.length} quick questions from ${APPS.student.name}. No account needed.` };
}

/** For anyone. Nothing is kept, and nobody is asked who they are. */
export function OpenTry({ portal, id }: { portal: string; id?: string }) {
  const found = find(portal, id);
  if (!found) notFound();
  return <TryLesson portal={found.portal} field={PORTALS[found.portal].name} title={found.lesson.title} items={itemsOf(found.lesson)} />;
}
