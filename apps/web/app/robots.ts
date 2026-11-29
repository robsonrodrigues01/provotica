import type { MetadataRoute } from 'next';
import { urlSite } from '@provotica/shared';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/painel', '/painel/', '/api', '/api/', '/loja-site', '/loja-site/'],
    },
    sitemap: urlSite('/sitemap.xml'),
  };
}
