import type { MetadataRoute } from 'next';
import { DISALLOWED_PATHS, noindex, siteOrigin } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  if (noindex()) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: DISALLOWED_PATHS },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
