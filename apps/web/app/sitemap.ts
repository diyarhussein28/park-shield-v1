import type { MetadataRoute } from 'next';
import { noindex, SITEMAP_PATHS, siteOrigin } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  if (noindex()) return [];
  const origin = siteOrigin();
  return SITEMAP_PATHS.map((path) => ({
    url: `${origin}${path === '/' ? '/' : path}`,
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : path === '/app' || path === '/hilfe' ? 0.8 : 0.5,
  }));
}
