import { urlSite } from '@provotica/shared';

export const linksEmpresas = {
  inicio: '/empresas',
  api: '/empresas/api',
  embed: '/empresas/embed',
  precos: '/empresas/precos',
  casos: '/empresas/casos',
  seguranca: '/empresas/seguranca',
  status: '/empresas/status',
  vendas: '/empresas/vendas',
  docs: '/docs',
  docsApi: '/docs/api',
  docsEmbed: '/docs/embed',
  docsIntegracoes: '/docs/integracoes',
  docsLimites: '/docs/limites',
  console: '/console',
  consoleSandbox: '/console/sandbox',
  paraOticas: () => urlSite('/'),
  demo: () => urlSite('/demo'),
};
