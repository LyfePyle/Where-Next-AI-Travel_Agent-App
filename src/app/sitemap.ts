import type { MetadataRoute } from 'next';
import { sampleItineraries } from '@/content/sample-itineraries';

const BASE = 'https://www.wherenextai.com';

/** Public pages only. Private hubs and the old placeholder pages stay out. */
const PATHS = ['/', '/plan-trip', '/itineraries', '/walking-tour', '/privacy', '/terms'] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = PATHS.map((path) => ({
    url: `${BASE}${path === '/' ? '' : path}`,
    lastModified: new Date(),
    changeFrequency: path === '/' ? 'weekly' as const : 'monthly' as const,
    priority: path === '/' ? 1 : 0.7,
  }));
  const itineraries = sampleItineraries.map((trip) => ({
    url: `${BASE}/itineraries/${trip.slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }));
  return [...pages, ...itineraries];
}
