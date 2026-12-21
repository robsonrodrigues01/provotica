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

    it('5. Deve identificar subdominios das novas superficies em producao e local', () => {
      const superficies = [
        ['empresas', '/empresas'],
        ['docs', '/docs'],
        ['console', '/console'],
        ['embed', '/embed'],
        ['interno', '/interno'],
        ['api', '/api/v1'],
      ] as const;

      for (const [subdominio, prefixo] of superficies) {
        expect(resolverDestinoHost(`${subdominio}.provotica.com.br`)).toEqual({
          tipo: subdominio,
          prefixo,
        });
        expect(resolverDestinoHost(`${subdominio}.localhost:3000`)).toEqual({
          tipo: subdominio,
          prefixo,
        });
      }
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

    it('1b. /demo e uma pagina do site, sem redirecionar para a demonstracao antiga', () => {
      const req = new NextRequest('http://localhost:3000/demo', {
        headers: { host: 'localhost:3000' },
      });
      const res = middleware(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
      expect(res.headers.get('x-middleware-rewrite')).toBeNull();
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

    it('5. Subdominios empresas, docs, console, embed e interno reescrevem para seus grupos em producao', () => {
      const casos = [
        { host: 'empresas.provotica.com.br', prefixo: '/empresas', sub: '/precos' },
        { host: 'docs.provotica.com.br', prefixo: '/docs', sub: '/api' },
        { host: 'console.provotica.com.br', prefixo: '/console', sub: '/chaves' },
        { host: 'embed.provotica.com.br', prefixo: '/embed', sub: '/modal' },
        { host: 'interno.provotica.com.br', prefixo: '/interno', sub: '/fila' },
      ];

      for (const { host, prefixo, sub } of casos) {
        const reqRaiz = new NextRequest(`https://${host}/`, { headers: { host } });
        const resRaiz = middleware(reqRaiz);
        expect(resRaiz.status).toBe(200);
        expect(resRaiz.headers.get('x-middleware-rewrite')).toBe(`https://${host}${prefixo}`);

        const reqSub = new NextRequest(`https://${host}${sub}`, { headers: { host } });
        const resSub = middleware(reqSub);
        expect(resSub.status).toBe(200);
        expect(resSub.headers.get('x-middleware-rewrite')).toBe(`https://${host}${prefixo}${sub}`);

        // Nao duplica prefixo quando ja informado
        const reqJaPrefixado = new NextRequest(`https://${host}${prefixo}${sub}`, {
          headers: { host },
        });
        const resJaPrefixado = middleware(reqJaPrefixado);
        expect(resJaPrefixado.status).toBe(200);
        expect(resJaPrefixado.headers.get('x-middleware-rewrite')).toBeNull();
      }
    });

    it('5a. Links entre superficies publicas nao recebem o prefixo do subdominio atual', () => {
      for (const [host, caminho] of [
        ['empresas.provotica.com.br', '/docs/api'],
        ['empresas.provotica.com.br', '/console'],
        ['docs.provotica.com.br', '/empresas'],
      ]) {
        const res = middleware(new NextRequest(`https://${host}${caminho}`, { headers: { host } }));
        expect(res.status).toBe(200);
        expect(res.headers.get('x-middleware-rewrite')).toBeNull();
      }
    });

    it('5b. Subdominio embed reescreve /v1.js para /embed/v1.js sem interceptar outros assets estaticos', () => {
      const reqScript = new NextRequest('https://embed.provotica.com.br/v1.js', {
        headers: { host: 'embed.provotica.com.br' },
      });
      const resScript = middleware(reqScript);
      expect(resScript.status).toBe(200);
      expect(resScript.headers.get('x-middleware-rewrite')).toBe(
        'https://embed.provotica.com.br/embed/v1.js'
      );

      const reqWorker = new NextRequest('https://embed.provotica.com.br/tryon/worker.js', {
        headers: { host: 'embed.provotica.com.br' },
      });
      const resWorker = middleware(reqWorker);
      expect(resWorker.status).toBe(200);
      expect(resWorker.headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('6. Subdominio api.provotica.com.br reescreve para /api/v1 sem duplicar /v1 ou /api', () => {
      const host = 'api.provotica.com.br';

      const reqRaiz = new NextRequest(`https://${host}/`, { headers: { host } });
      expect(middleware(reqRaiz).headers.get('x-middleware-rewrite')).toBe(
        `https://${host}/api/v1`
      );

      const reqV1Frames = new NextRequest(`https://${host}/v1/frames`, { headers: { host } });
      expect(middleware(reqV1Frames).headers.get('x-middleware-rewrite')).toBe(
        `https://${host}/api/v1/frames`
      );

      const reqSemV1 = new NextRequest(`https://${host}/frames`, { headers: { host } });
      expect(middleware(reqSemV1).headers.get('x-middleware-rewrite')).toBe(
        `https://${host}/api/v1/frames`
      );

      const reqSkuComPonto = new NextRequest(`https://${host}/v1/frames/SKU.01/model`, {
        headers: { host },
      });
      expect(middleware(reqSkuComPonto).headers.get('x-middleware-rewrite')).toBe(
        `https://${host}/api/v1/frames/SKU.01/model`
      );

      const reqJaApi = new NextRequest(`https://${host}/api/v1/frames`, { headers: { host } });
      expect(middleware(reqJaApi).headers.get('x-middleware-rewrite')).toBeNull();
    });

    it('7. Em localhost, todas as novas superficies sao acessiveis diretamente por path sem reescrita', () => {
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
        const req = new NextRequest(`http://localhost:3000${caminho}`, {
          headers: { host: 'localhost:3000' },
        });
        const res = middleware(req);
        expect(res.status, `esperava 200 em localhost${caminho}`).toBe(200);
        expect(res.headers.get('x-middleware-rewrite')).toBeNull();
        expect(res.headers.get('location')).toBeNull();
      }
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

it('mantém o login do console fora do layout protegido e fixa o retorno', () => {
  const host = 'console.provotica.com.br';
  const login = middleware(new NextRequest('https://' + host + '/entrar?proximo=https://example.org', { headers: { host } }));
  const url = new URL(login.headers.get('location')!);
  expect(url.host).toBe(host);
  expect(url.searchParams.get('proximo')).toBe('/console');
  expect(middleware(new NextRequest(url, { headers: { host } })).headers.get('x-middleware-next')).toBe('1');
});

it('mantém no login do console o destino dentro do console', () => {
  const host = 'console.provotica.com.br';
  const r = middleware(new NextRequest('https://' + host + '/entrar?proximo=%2Fconsole%2Fchaves', { headers: { host } }));
  expect(r.headers.get('x-middleware-next')).toBe('1');
});
