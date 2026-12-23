import type { MetadataRoute } from 'next';

/** Nothing here is for search engines until the platform launches under its own name. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
