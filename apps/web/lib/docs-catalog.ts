export interface DocItem {
  id: string;
  href: string;
  grupo: 'Começar' | 'API' | 'Embed' | 'Exemplos';
  titulo: string;
  resumo: string;
  palavrasChave: string[];
}

export interface GrupoDocs {
  titulo: DocItem['grupo'];
  itens: DocItem[];
}

export const PAGINAS_DOCS: DocItem[] = [
  {
    id: 'intro',
    href: '/docs',
    grupo: 'Começar',
    titulo: 'Introdução',
    resumo:
      'Sua primeira chamada em 5 minutos: crie uma chave de teste, envie as fotos de uma armação e acompanhe o job até o GLB ficar pronto.',
    palavrasChave: [
      'primeiros passos',
      'quickstart',
      'sk_test_',
      'POST /frames',
      'GET /jobs',
      'glb_url',
      'sandbox',
      'curl',
    ],
  },
  {
    id: 'autenticacao',
    href: '/docs/autenticacao',
    grupo: 'Começar',
    titulo: 'Autenticação',
    resumo:
      'Separação entre chaves secretas (sk_live_, sk_test_) para a API e chaves publicáveis (pk_live_, pk_test_) para o Embed.',
    palavrasChave: [
      'auth',
      'bearer',
      'Authorization',
      'sk_live_',
      'sk_test_',
      'pk_live_',
      'pk_test_',
      'secreta',
      'publicavel',
      'dominios autorizados',
      'revogar',
      'sandbox',
    ],
  },
  {
    id: 'api',
    href: '/docs/api',
    grupo: 'API',
    titulo: 'Referência da API',
    resumo:
      'Todos os 5 endpoints em https://api.provotica.com.br/v1 e máquina de estados do job 3D (queued, processing, review, done, failed).',
    palavrasChave: [
      '/v1/frames',
      '/v1/jobs/{id}',
      '/v1/frames/{sku}/model',
      'POST /frames',
      'GET /jobs',
      'GET /frames',
      'DELETE /frames',
      'queued',
      'processing',
      'review',
      'done',
      'failed',
      'glb_url',
      'sku',
    ],
  },
  {
    id: 'webhooks',
    href: '/docs/webhooks',
    grupo: 'API',
    titulo: 'Webhooks',
    resumo:
      'Eventos job.done e job.failed, verificação HMAC do cabeçalho Provotica-Signature com segredo whsec_ e política de retentativas.',
    palavrasChave: [
      'job.done',
      'job.failed',
      'Provotica-Signature',
      'hmac',
      'sha256',
      'whsec_',
      'retentativas',
      'reenviar',
      'glb_url',
    ],
  },
  {
    id: 'fotos',
    href: '/docs/fotos',
    grupo: 'API',
    titulo: 'Requisitos das fotos',
    resumo:
      'Os 3 ângulos obrigatórios (Frente, Lateral, Três quartos), download da folha de captura A4 em PDF e critérios de aprovação.',
    palavrasChave: [
      'frente',
      'lateral',
      'tres quartos',
      '45 graus',
      'folha de captura',
      'pdf',
      'a4',
      'folha-de-captura.pdf',
      'reprovacao',
      'fundo branco',
    ],
  },
  {
    id: 'limites',
    href: '/docs/limites',
    grupo: 'API',
    titulo: 'Limites, erros e versões',
    resumo:
      'Rate limit com HTTP 429 e Retry-After, códigos de erro 400, 401, 402, 404, 422 e 429, e versionamento v1.',
    palavrasChave: [
      'rate limit',
      'Retry-After',
      '400',
      '401',
      '402',
      '404',
      '422',
      '429',
      'changelog',
      'v1',
      'erros',
    ],
  },
  {
    id: 'embed',
    href: '/docs/embed',
    grupo: 'Embed',
    titulo: 'Guia do embed',
    resumo:
      'Snippet https://embed.provotica.com.br/v1.js, atributos data-key, data-sku, data-lang, data-target e eventos provotica:tried e provotica:buy.',
    palavrasChave: [
      'v1.js',
      'embed.provotica.com.br',
      'pk_live_',
      'pk_test_',
      'data-key',
      'data-sku',
      'data-lang',
      'data-target',
      'provotica:tried',
      'provotica:buy',
      'camera',
      'photo',
      'gtag',
    ],
  },
  {
    id: 'integracoes',
    href: '/docs/integracoes',
    grupo: 'Embed',
    titulo: 'Integrações prontas',
    resumo:
      'Guias de integração para Shopify, VTEX, Nuvemshop, WooCommerce, Tray e qualquer outra plataforma via snippet manual.',
    palavrasChave: [
      'Shopify',
      'VTEX',
      'Nuvemshop',
      'WooCommerce',
      'Tray',
      'snippet manual',
      'ecommerce',
      'plataforma',
    ],
  },
  {
    id: 'sdks',
    href: '/docs/sdks',
    grupo: 'Exemplos',
    titulo: 'SDKs e exemplos',
    resumo:
      'Exemplos completos em Node (@provotica/sdk), PHP e curl para enviar armações, aguardar jobs 3D e validar webhooks.',
    palavrasChave: [
      'Node',
      'PHP',
      'curl',
      '@provotica/sdk',
      'sk_test_',
      'sk_live_',
      'whsec_',
      'Provotica-Signature',
      'webhook',
    ],
  },
];

const ORDEM_GRUPOS: DocItem['grupo'][] = ['Começar', 'API', 'Embed', 'Exemplos'];

export const GRUPOS_DOCS: GrupoDocs[] = ORDEM_GRUPOS.map((titulo) => ({
  titulo,
  itens: PAGINAS_DOCS.filter((pagina) => pagina.grupo === titulo),
}));

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function buscarDocumentacao(termo: string): DocItem[] {
  const consulta = normalizar(termo);
  if (!consulta) return [];

  const tokens = consulta.split(/\s+/).filter(Boolean);

  return PAGINAS_DOCS.filter((pagina) => {
    const corpo = normalizar(
      [
        pagina.titulo,
        pagina.grupo,
        pagina.resumo,
        pagina.href,
        ...pagina.palavrasChave,
      ].join(' '),
    );
    return tokens.every((token) => corpo.includes(token));
  });
}
