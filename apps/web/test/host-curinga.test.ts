import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { resolverDestinoHost } from '../lib/host';
import { middleware } from '../middleware';

describe('Roteamento curinga e previa Vercel (host-curinga)', () => {
  describe('Subdominios em producao (*.provotica.com.br)', () => {
    it('deve direcionar qualquer slug valido para loja', () => {
      expect(resolverDestinoHost('otica-visao.provotica.com.br')).toEqual({
        tipo: 'loja',
        slug: 'otica-visao',
      });
      expect(resolverDestinoHost('qualquerslug.provotica.com.br')).toEqual({
        tipo: 'loja',
        slug: 'qualquerslug',
      });
      expect(resolverDestinoHost('otica123.provotica.com.br:443')).toEqual({
        tipo: 'loja',
        slug: 'otica123',
      });
    });

    it('deve direcionar app.provotica.com.br para painel', () => {
      expect(resolverDestinoHost('app.provotica.com.br')).toEqual({
        tipo: 'painel',
      });
      expect(resolverDestinoHost('app.provotica.com.br:443')).toEqual({
        tipo: 'painel',
      });
    });

    it('deve direcionar provotica.com.br e www.provotica.com.br para marketing', () => {
      expect(resolverDestinoHost('provotica.com.br')).toEqual({
        tipo: 'marketing',
      });
      expect(resolverDestinoHost('www.provotica.com.br')).toEqual({
        tipo: 'marketing',
      });
    });

    it('deve redirecionar painel.provotica.com.br para app', () => {
      expect(resolverDestinoHost('painel.provotica.com.br')).toEqual({
        tipo: 'redirecionar_app',
      });
    });

    it('nunca deve transformar slugs reservados em loja', () => {
      const reservados = [
        'www',
        'app',
        'admin',
        'api',
        'painel',
        'billing',
        'loja',
        'suporte',
        'config',
        'empresas',
        'docs',
        'console',
        'embed',
        'interno',
      ];
      for (const slug of reservados) {
        const destino = resolverDestinoHost(`${slug}.provotica.com.br`);
        expect(destino.tipo).not.toBe('loja');
      }
    });
  });

  describe('Hosts de previa Vercel (*.vercel.app)', () => {
    it('deve direcionar hosts *.vercel.app para marketing por padrao (nunca loja por engano)', () => {
      expect(resolverDestinoHost('provotica-git-feat-x.vercel.app')).toEqual({
        tipo: 'marketing',
      });
      expect(resolverDestinoHost('minha-preview-123.vercel.app:443')).toEqual({
        tipo: 'marketing',
      });
      expect(resolverDestinoHost('vercel.app')).toEqual({
        tipo: 'marketing',
      });
    });

    it('deve reconhecer painel em app.*.vercel.app', () => {
      expect(resolverDestinoHost('app.provotica-preview.vercel.app')).toEqual({
        tipo: 'painel',
      });
    });

    it('deve reconhecer painel no host exato quando PREVIEW_HOST_PAINEL estiver configurado', () => {
      const prev = process.env.PREVIEW_HOST_PAINEL;
      try {
        process.env.PREVIEW_HOST_PAINEL = 'painel-teste.vercel.app';
        expect(resolverDestinoHost('painel-teste.vercel.app')).toEqual({
          tipo: 'painel',
        });
        expect(resolverDestinoHost('outro-teste.vercel.app')).toEqual({
          tipo: 'marketing',
        });
      } finally {
        if (prev === undefined) {
          delete process.env.PREVIEW_HOST_PAINEL;
        } else {
          process.env.PREVIEW_HOST_PAINEL = prev;
        }
      }
    });

    it('permite ver loja por ?loja=<slug> SOMENTE quando PREVIEW_LOJA_PARAM=1, NODE_ENV=production e VERCEL_ENV=preview', () => {
      const envOriginal = {
        PREVIEW_LOJA_PARAM: process.env.PREVIEW_LOJA_PARAM,
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
      };

      try {
        process.env.PREVIEW_LOJA_PARAM = '1';
        (process.env as any).NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'preview';

        // Com searchParams URLSearchParams
        const searchParams = new URLSearchParams('loja=otica-modelo');
        expect(
          resolverDestinoHost('minha-preview.vercel.app', searchParams)
        ).toEqual({
          tipo: 'loja',
          slug: 'otica-modelo',
        });

        // Com query embutida no host
        expect(
          resolverDestinoHost('minha-preview.vercel.app?loja=otica-modelo')
        ).toEqual({
          tipo: 'loja',
          slug: 'otica-modelo',
        });

        // Com objeto searchParams
        expect(
          resolverDestinoHost('minha-preview.vercel.app', { loja: 'otica-modelo' })
        ).toEqual({
          tipo: 'loja',
          slug: 'otica-modelo',
        });
      } finally {
        for (const [k, v] of Object.entries(envOriginal)) {
          if (v === undefined) {
            delete (process.env as any)[k];
          } else {
            (process.env as any)[k] = v;
          }
        }
      }
    });

    it('IGNORA parametro ?loja em producao real (VERCEL_ENV=production)', () => {
      const envOriginal = {
        PREVIEW_LOJA_PARAM: process.env.PREVIEW_LOJA_PARAM,
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
      };

      try {
        process.env.PREVIEW_LOJA_PARAM = '1';
        (process.env as any).NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'production';

        const searchParams = new URLSearchParams('loja=otica-modelo');
        expect(
          resolverDestinoHost('minha-preview.vercel.app', searchParams)
        ).toEqual({
          tipo: 'marketing',
        });
      } finally {
        for (const [k, v] of Object.entries(envOriginal)) {
          if (v === undefined) {
            delete (process.env as any)[k];
          } else {
            (process.env as any)[k] = v;
          }
        }
      }
    });

    it('IGNORA parametro ?loja quando PREVIEW_LOJA_PARAM nao for 1', () => {
      const envOriginal = {
        PREVIEW_LOJA_PARAM: process.env.PREVIEW_LOJA_PARAM,
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
      };

      try {
        delete process.env.PREVIEW_LOJA_PARAM;
        (process.env as any).NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'preview';

        const searchParams = new URLSearchParams('loja=otica-modelo');
        expect(
          resolverDestinoHost('minha-preview.vercel.app', searchParams)
        ).toEqual({
          tipo: 'marketing',
        });
      } finally {
        for (const [k, v] of Object.entries(envOriginal)) {
          if (v === undefined) {
            delete (process.env as any)[k];
          } else {
            (process.env as any)[k] = v;
          }
        }
      }
    });

    it('IGNORA parametro ?loja se o slug for reservado', () => {
      const envOriginal = {
        PREVIEW_LOJA_PARAM: process.env.PREVIEW_LOJA_PARAM,
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
      };

      try {
        process.env.PREVIEW_LOJA_PARAM = '1';
        (process.env as any).NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'preview';

        const searchParams = new URLSearchParams('loja=admin');
        expect(
          resolverDestinoHost('minha-preview.vercel.app', searchParams)
        ).toEqual({
          tipo: 'marketing',
        });
      } finally {
        for (const [k, v] of Object.entries(envOriginal)) {
          if (v === undefined) {
            delete (process.env as any)[k];
          } else {
            (process.env as any)[k] = v;
          }
        }
      }
    });
  });

  describe('Integracao com middleware em memoria', () => {
    it('encaminha o catálogo público por caminho na Vercel sem usar parâmetros de prévia', () => {
      const req = new NextRequest('https://provotica.vercel.app/lojas/otica-demo');
      const res = middleware(req);
      expect(res.headers.get('x-middleware-rewrite')).toBe('https://provotica.vercel.app/loja-site/otica-demo');
      expect(res.headers.get('x-middleware-request-x-catalogo-prefixo')).toBe('/lojas/otica-demo');
    });

    it('preserva o caminho do painel quando ele abre no mesmo host Vercel do site', () => {
      const req = new NextRequest('https://provotica.vercel.app/painel/contratar', {
        headers: { host: 'provotica.vercel.app' },
      });

      const res = middleware(req);
      expect(res.headers.get('x-middleware-request-x-pathname')).toBe('/painel/contratar');
      expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('permite acesso direto por path as novas superficies em *.vercel.app sem colisao com lojas', () => {
      const caminhos = [
        '/empresas',
        '/empresas/precos',
        '/docs',
        '/docs/api',
        '/console',
        '/console/chaves',
        '/embed',
        '/embed/v1.js',
        '/interno',
        '/interno/fila',
        '/api/v1/frames',
      ];

      for (const caminho of caminhos) {
        const req = new NextRequest(`https://provotica.vercel.app${caminho}`, {
          headers: { host: 'provotica.vercel.app' },
        });
        const res = middleware(req);
        expect(res.status).toBe(200);
        expect(res.headers.get('x-middleware-rewrite')).toBeNull();
        expect(res.headers.get('location')).toBeNull();
      }

      // Slugs reservados nao sao reescritos para /loja-site em /lojas/<slug>
      for (const reservado of ['empresas', 'docs', 'console', 'embed', 'interno', 'api']) {
        const req = new NextRequest(`https://provotica.vercel.app/lojas/${reservado}`, {
          headers: { host: 'provotica.vercel.app' },
        });
        const res = middleware(req);
        expect(res.headers.get('x-middleware-rewrite')).toBeNull();
      }
    });

    it('executa rewrite para loja em subdominio de producao', () => {
      const req = new NextRequest('http://otica-teste.provotica.com.br/', {
        headers: { host: 'otica-teste.provotica.com.br' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewrite = res.headers.get('x-middleware-rewrite');
      expect(rewrite).toContain('/loja-site/otica-teste');
    });

    it('executa rewrite para loja em preview Vercel quando habilitado', () => {
      const envOriginal = {
        PREVIEW_LOJA_PARAM: process.env.PREVIEW_LOJA_PARAM,
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
      };

      try {
        process.env.PREVIEW_LOJA_PARAM = '1';
        (process.env as any).NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'preview';

        const req = new NextRequest('https://preview-123.vercel.app/?loja=otica-teste', {
          headers: { host: 'preview-123.vercel.app' },
        });
        const res = middleware(req);
        expect(res.status).toBe(200);
        const rewrite = res.headers.get('x-middleware-rewrite');
        expect(rewrite).toContain('/loja-site/otica-teste');
      } finally {
        for (const [k, v] of Object.entries(envOriginal)) {
          if (v === undefined) {
            delete (process.env as any)[k];
          } else {
            (process.env as any)[k] = v;
          }
        }
      }
    });

    it('mantem marketing em preview Vercel quando em producao real', () => {
      const envOriginal = {
        PREVIEW_LOJA_PARAM: process.env.PREVIEW_LOJA_PARAM,
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
      };

      try {
        process.env.PREVIEW_LOJA_PARAM = '1';
        (process.env as any).NODE_ENV = 'production';
        process.env.VERCEL_ENV = 'production';

        const req = new NextRequest('https://preview-123.vercel.app/?loja=otica-teste', {
          headers: { host: 'preview-123.vercel.app' },
        });
        const res = middleware(req);
        // Marketing: a raiz e a home do Next, sem reescrever para uma loja
        expect(res.status).toBe(200);
        expect(res.headers.get('location')).toBeNull();
        expect(res.headers.get('x-middleware-rewrite')).toBeNull();
      } finally {
        for (const [k, v] of Object.entries(envOriginal)) {
          if (v === undefined) {
            delete (process.env as any)[k];
          } else {
            (process.env as any)[k] = v;
          }
        }
      }
    });
  });
});
