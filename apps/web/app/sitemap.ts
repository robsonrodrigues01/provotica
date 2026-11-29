import type { MetadataRoute } from 'next';
import { urlSite } from '@provotica/shared';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = urlSite();
  const dataAtual = new Date();

  return [
    {
      url: `${siteUrl}`,
      lastModified: dataAtual,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/termos`,
      lastModified: dataAtual,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${siteUrl}/privacidade`,
      lastModified: dataAtual,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${siteUrl}/reembolso`,
      lastModified: dataAtual,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
  ];
}
