import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api', '/auth', '/dashboard', '/my-trip', '/saved'],
    },
    sitemap: 'https://www.wherenextai.com/sitemap.xml',
  };
}
