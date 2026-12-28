import type { MetadataRoute } from 'next';
import { PORTAL_IDS } from '@campus/core/portals';

const base = process.env.APP_URL ?? 'http://localhost:3000';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/colleges', ...PORTAL_IDS.flatMap((id) => [`/for/${id}`, `/try/${id}`]), '/register', '/login', '/legal/privacy', '/legal/terms', '/legal/honor-code', '/legal/delete-account'].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : 0.5,
  }));
}
