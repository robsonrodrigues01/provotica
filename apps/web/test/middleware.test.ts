import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { resolverDestinoHost } from '../lib/host';
import { middleware } from '../middleware';

describe('Roteamento por Host e Middleware', () => {
  describe('resolverDestinoHost', () => {
    it('1. Deve identificar host apex / localhost como marketing', () => {
      expect(resolverDestinoHost('localhost:3000')).toEqual({ tipo: 'marketing' });
      expect(resolverDestinoHost('localhost')).toEqual({ tipo: 'marketing' });
      expect(resolverDestinoHost('provotica.com.br')).toEqual({ tipo: 'marketing' });
      expect(resolverDestinoHost('127.0.0.1:3000')).toEqual({ tipo: 'marketing' });
    });

    it('2. Deve identificar app.localhost e app.provotica.com.br como painel', () => {
      expect(resolverDestinoHost('app.localhost:3000')).toEqual({ tipo: 'painel' });
      expect(resolverDestinoHost('app.provotica.com.br')).toEqual({ tipo: 'painel' });
    });

    it('2b. Deve identificar painel.localhost e painel.provotica.com.br como redirecionar_app', () => {
      expect(resolverDestinoHost('painel.localhost:3000')).toEqual({ tipo: 'redirecionar_app' });
      expect(resolverDestinoHost('painel.provotica.com.br')).toEqual({ tipo: 'redirecionar_app' });
    });

    it('3. Deve identificar subdominio valido de loja como loja com slug correspondente', () => {
      expect(resolverDestinoHost('otica1.localhost:3000')).toEqual({
        tipo: 'loja',
        slug: 'otica1',
      });
      expect(resolverDestinoHost('otica-visao.provotica.com.br')).toEqual({
        tipo: 'loja',
        slug: 'otica-visao',
      });
    });

    it('4. Deve identificar hosts invalidos ou desconhecidos como desconhecido', () => {
      expect(resolverDestinoHost('google.com')).toEqual({ tipo: 'desconhecido' });
      expect(resolverDestinoHost('outro-site.com.br')).toEqual({ tipo: 'desconhecido' });
      expect(resolverDestinoHost('')).toEqual({ tipo: 'desconhecido' });
      expect(resolverDestinoHost(null)).toEqual({ tipo: 'desconhecido' });
    });
  });

  describe('middleware executando NextRequest', () => {
    it('1. Host apex/localhost serve a home do Next na raiz', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
      expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('1b. /demo leva ao provador de demonstracao estatico', () => {
      for (const caminho of ['/demo', '/demo/']) {
        const req = new NextRequest(`http://localhost:3000${caminho}`, {
          headers: { host: 'localhost:3000' },
        });
        const res = middleware(req);
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/demo/provador.html');
      }
    });

    it('1c. Outras rotas de marketing seguem sem reescrita', () => {
      const req = new NextRequest('http://localhost:3000/lojistas', {
        headers: { host: 'localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('2. Host app.localhost reescreve rota raiz para /painel', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'app.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewriteUrl = res.headers.get('x-middleware-rewrite');
      expect(rewriteUrl).toBeTruthy();
      expect(rewriteUrl).toContain('/painel');
    });

    it('2b. Host app.localhost permite rotas /cadastro e /entrar diretamente', () => {
      const reqCadastro = new NextRequest('http://localhost:3000/cadastro', {
        headers: { host: 'app.localhost:3000' },
      });
      const resCadastro = middleware(reqCadastro);
      expect(resCadastro.status).toBe(200);
      expect(resCadastro.headers.get('x-middleware-rewrite')).toBeNull();

      const reqEntrar = new NextRequest('http://localhost:3000/entrar', {
        headers: { host: 'app.localhost:3000' },
      });
      const resEntrar = middleware(reqEntrar);
      expect(resEntrar.status).toBe(200);
      expect(resEntrar.headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('2c. Host painel.localhost redireciona para app.localhost', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'painel.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(307);
      const location = res.headers.get('location');
      expect(location).toBeTruthy();
      expect(location).toContain('app.localhost:3000');
    });

    it('3. Host de loja reescreve rota para /loja-site/<slug>', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'otica1.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewriteUrl = res.headers.get('x-middleware-rewrite');
      expect(rewriteUrl).toBeTruthy();
      expect(rewriteUrl).toContain('/loja-site/otica1');
    });

    it('3b. Host de loja preserva caminho secundario em /loja-site/<slug>/...', () => {
      const req = new NextRequest('http://localhost:3000/produtos', {
        headers: { host: 'otica1.localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      const rewriteUrl = res.headers.get('x-middleware-rewrite');
      expect(rewriteUrl).toBeTruthy();
      expect(rewriteUrl).toContain('/loja-site/otica1/produtos');
    });

    it('4. Host desconhecido devolve status 404', () => {
      const req = new NextRequest('http://localhost:3000/', {
        headers: { host: 'dominio-estranho.com' },
      });
      const res = middleware(req);
      expect(res.status).toBe(404);
    });
  });

  describe('Variavel DEV_FORCAR_LOJA (apenas em dev e para host nao reconhecido)', () => {
    it('deve redirecionar host desconhecido para a loja forcada quando NODE_ENV !== production', () => {
      const nodeEnvAnterior = process.env.NODE_ENV;
      const devForcarAnterior = process.env.DEV_FORCAR_LOJA;

      try {
        (process.env as any).NODE_ENV = 'development';
        process.env.DEV_FORCAR_LOJA = 'otica-demo';

        // Host desconhecido / tunel
        expect(resolverDestinoHost('tunel-iphone.trycloudflare.com:3000')).toEqual({
          tipo: 'loja',
          slug: 'otica-demo',
        });
        expect(resolverDestinoHost('meu-ngrok.ngrok-free.app')).toEqual({
          tipo: 'loja',
          slug: 'otica-demo',
        });
        expect(resolverDestinoHost(null)).toEqual({
          tipo: 'loja',
          slug: 'otica-demo',
        });

        // Hosts conhecidos NAO devem ser sobrescritos
        expect(resolverDestinoHost('app.localhost:3000')).toEqual({ tipo: 'painel' });
        expect(resolverDestinoHost('localhost:3000')).toEqual({ tipo: 'marketing' });
        expect(resolverDestinoHost('outra-otica.localhost:3000')).toEqual({
          tipo: 'loja',
          slug: 'outra-otica',
        });

        // Middleware deve reescrever para a loja forcada
        const req = new NextRequest('http://localhost:3000/', {
          headers: { host: 'tunel-iphone.trycloudflare.com' },
        });
        const res = middleware(req);
        expect(res.status).toBe(200);
        const rewriteUrl = res.headers.get('x-middleware-rewrite');
        expect(rewriteUrl).toBeTruthy();
        expect(rewriteUrl).toContain('/loja-site/otica-demo');
      } finally {
        (process.env as any).NODE_ENV = nodeEnvAnterior;
        if (devForcarAnterior === undefined) {
          delete process.env.DEV_FORCAR_LOJA;
        } else {
          process.env.DEV_FORCAR_LOJA = devForcarAnterior;
        }
      }
    });

    it('NAO deve aplicar DEV_FORCAR_LOJA quando NODE_ENV === production', () => {
      const nodeEnvAnterior = process.env.NODE_ENV;
      const devForcarAnterior = process.env.DEV_FORCAR_LOJA;

      try {
        (process.env as any).NODE_ENV = 'production';
        process.env.DEV_FORCAR_LOJA = 'otica-demo';

        expect(resolverDestinoHost('tunel-iphone.trycloudflare.com:3000')).toEqual({
          tipo: 'desconhecido',
        });

        const req = new NextRequest('http://localhost:3000/', {
          headers: { host: 'tunel-iphone.trycloudflare.com' },
        });
        const res = middleware(req);
        expect(res.status).toBe(404);
      } finally {
        (process.env as any).NODE_ENV = nodeEnvAnterior;
        if (devForcarAnterior === undefined) {
          delete process.env.DEV_FORCAR_LOJA;
        } else {
          process.env.DEV_FORCAR_LOJA = devForcarAnterior;
        }
      }
    });
  });
});
