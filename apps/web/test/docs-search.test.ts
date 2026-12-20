import { describe, expect, it } from 'vitest';
import {
  GRUPOS_DOCS,
  PAGINAS_DOCS,
  buscarDocumentacao,
} from '../lib/docs-catalog';

describe('Catálogo e busca da Documentação v1', () => {
  it('expõe exatamente os 4 grupos da sidebar e as 9 páginas v1', () => {
    expect(GRUPOS_DOCS.map((g) => g.titulo)).toEqual([
      'Começar',
      'API',
      'Embed',
      'Exemplos',
    ]);
    expect(PAGINAS_DOCS).toHaveLength(9);

    const caminhos = PAGINAS_DOCS.map((p) => p.href);
    expect(caminhos).toEqual([
      '/docs',
      '/docs/autenticacao',
      '/docs/api',
      '/docs/webhooks',
      '/docs/fotos',
      '/docs/limites',
      '/docs/embed',
      '/docs/integracoes',
      '/docs/sdks',
    ]);
  });

  it('encontra páginas por título, endpoint, código de erro ou evento sem diferenciar acentos', () => {
    expect(buscarDocumentacao('autenticacao').map((p) => p.href)).toContain(
      '/docs/autenticacao',
    );
    expect(buscarDocumentacao('Provotica-Signature').map((p) => p.href)).toContain(
      '/docs/webhooks',
    );
    expect(buscarDocumentacao('Retry-After').map((p) => p.href)).toContain(
      '/docs/limites',
    );
    expect(buscarDocumentacao('429').map((p) => p.href)).toContain(
      '/docs/limites',
    );
    expect(buscarDocumentacao('provotica:tried').map((p) => p.href)).toContain(
      '/docs/embed',
    );
    expect(buscarDocumentacao('folha de captura').map((p) => p.href)).toContain(
      '/docs/fotos',
    );
    expect(buscarDocumentacao('Shopify').map((p) => p.href)).toContain(
      '/docs/integracoes',
    );
    expect(buscarDocumentacao('curl').map((p) => p.href)).toContain('/docs/sdks');
  });

  it('retorna lista vazia quando a busca está em branco ou sem correspondência', () => {
    expect(buscarDocumentacao('')).toEqual([]);
    expect(buscarDocumentacao('   ')).toEqual([]);
    expect(buscarDocumentacao('termo-inexistente-xyz-999')).toEqual([]);
  });
});
