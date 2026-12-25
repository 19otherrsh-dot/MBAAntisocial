import type { MetadataRoute } from 'next';

interface AppDetails {
  name: string;
  /** Under the icon, where there is room for about twelve letters. */
  shortName: string;
  description: string;
  /** The icon with room around it, for phones that cut icons to a shape of their own. */
  maskable: string;
  /** Straight to a page, from a long press on the icon. */
  shortcuts: ReadonlyArray<{ name: string; url: string }>;
}

/** Opens on the page built to be seen first. */
const START = '/home';

/** What makes an app installable on a phone, and what an app store reads about it. */
export function manifestFor({ name, shortName, description, maskable, shortcuts }: AppDetails): MetadataRoute.Manifest {
  return {
    // What an installed app is known by. It must never change, or everyone who has the app gets a second one.
    id: START,
    name, short_name: shortName, description,
    lang: 'en-IN', dir: 'ltr',
    start_url: START, scope: '/', display: 'standalone',
    background_color: '#faf9f6', theme_color: '#faf9f6',
    categories: ['education', 'social', 'productivity'],
    icons: [
      { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: maskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: shortcuts.map((shortcut) => ({ ...shortcut, icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }] })),
  };
}
