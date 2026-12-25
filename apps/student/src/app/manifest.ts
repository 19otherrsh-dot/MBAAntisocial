import { manifestFor } from '@campus/core/app-manifest';
import { APPS } from '@campus/core/apps';

export default function manifest() {
  return manifestFor({
    name: APPS.student.name, shortName: 'Antisocial',
    description: 'The day-to-day operating layer for a B-school student.',
    maskable: '/icon-maskable-512x512.png',
    shortcuts: [{ name: 'Tasks', url: '/tasks' }, { name: 'Sessions', url: '/sessions' }, { name: 'Messages', url: '/messages' }],
  });
}
