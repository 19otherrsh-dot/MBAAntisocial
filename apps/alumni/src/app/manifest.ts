import type { MetadataRoute } from 'next';
import { APPS } from '@campus/core/apps';

/** What makes it installable on a phone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APPS.alumni.name,
    short_name: 'Alumni',
    description: 'Your batch and your college, in one place.',
    start_url: '/home',
    scope: '/',
    display: 'standalone',
    background_color: '#faf9f6',
    theme_color: '#faf9f6',
    icons: [
      { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
