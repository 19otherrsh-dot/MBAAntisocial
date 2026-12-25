import { manifestFor } from '@campus/core/app-manifest';
import { APPS } from '@campus/core/apps';

export default function manifest() {
  return manifestFor({
    name: APPS.alumni.name, shortName: 'Alumni',
    description: 'Your batch and your college, in one place.',
    // Its picture already keeps clear of the edges.
    maskable: '/icon-512x512.png',
    shortcuts: [{ name: 'Find people', url: '/directory' }, { name: 'Events', url: '/events' }, { name: 'Membership', url: '/membership' }],
  });
}
