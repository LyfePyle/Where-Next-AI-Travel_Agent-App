import type { MetadataRoute } from 'next';

const BASE = 'https://www.wherenextai.com';

/** Public pages only. Private hubs and the old placeholder pages stay out. */
const PATHS = ['/', '/plan-trip', '/walking-tour', '/privacy', '/terms'] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({
    url: `${BASE}${path === '/' ? '' : path}`,
    lastModified: new Date(),
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }));
}
