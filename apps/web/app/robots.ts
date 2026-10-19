import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://provotica.com.br';

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/painel', '/painel/', '/api', '/api/', '/loja-site', '/loja-site/'],
    },
    sitemap: `${siteUrl.replace(/\/$/, '')}/sitemap.xml`,
  };
}
