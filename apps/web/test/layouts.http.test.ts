import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { LAYOUTS, type LayoutLoja } from '@provotica/shared';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error(
    'Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).'
  );
}
process.env.STORAGE_DRIVER = 'local';
const BASE_URL = `http://127.0.0.1:${PORT}`;

const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];
const chavesParaLimpar: string[] = [];

const JPEG_VALIDO = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
]);
const PNG_VALIDO = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);

function gerarSufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
}

async function requisitar(
  caminho: string,
  opcoes: {
    method?: string;
    host?: string;
    body?: any;
    headers?: Record<string, string>;
    cookies?: string;
  } = {}
): Promise<Response> {
  const host = opcoes.host || `app.localhost:${PORT}`;
  const url = `${BASE_URL}${caminho}`;
  const headers: Record<string, string> = {
    Host: host,
    'x-forwarded-host': host,
    Origin: 'http://app.localhost:3000',
    ...(opcoes.headers || {}),
  };

  if (opcoes.cookies) {
    headers['cookie'] = opcoes.cookies;
  }

  let body = opcoes.body;
  if (body && typeof body === 'object') {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }

  return fetch(url, {
    method: opcoes.method || 'GET',
    headers,
    body,
    redirect: 'manual',
  });
}

function extrairCookies(res: Response): string {
  const getSetCookie = (res.headers as any).getSetCookie?.();
  if (Array.isArray(getSetCookie) && getSetCookie.length > 0) {
    return getSetCookie.map((c: string) => c.split(';')[0]).join('; ');
  }
  const sc = res.headers.get('set-cookie');
  if (sc) {
    return sc.split(';')[0];
  }
  return '';
}

async function realizarUploadHttp(
  cookies: string,
  finalidade: 'foto_frente' | 'foto_lado' | 'foto_extra' | 'glb' | 'logo',
  contentType: string,
  conteudo: Buffer
): Promise<string> {
  const resSol = await requisitar('/api/upload/solicitar', {
    method: 'POST',
    cookies,
    body: {
      finalidade,
      contentType,
      tamanho: conteudo.length,
    },
  });
  expect(resSol.status).toBe(200);
  const dataSol = await resSol.json();
  const chave = dataSol.chave;
  const uploadUrl = dataSol.upload.url;
  chavesParaLimpar.push(chave);

  const urlCompleta = uploadUrl.startsWith('http')
    ? uploadUrl
    : `${BASE_URL}${uploadUrl}`;
  const resPut = await fetch(urlCompleta, {
    method: 'PUT',
    headers: {
      Host: `app.localhost:${PORT}`,
      'content-type': contentType,
    },
    body: new Uint8Array(conteudo),
  });
  expect(resPut.status).toBe(200);

  return chave;
}

afterAll(async () => {
  try {
    const sqlOwner = getSqlOwner();

    if (createdLojaIds.length > 0) {
      await sqlOwner`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM produto_fotos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(createdLojaIds)}`;
    }

    if (createdSlugs.length > 0) {
      await sqlOwner`DELETE FROM slugs_bloqueados WHERE slug IN ${sqlOwner(createdSlugs)}`;
      await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN (SELECT id FROM lojas WHERE slug IN ${sqlOwner(createdSlugs)})`;
      await sqlOwner`DELETE FROM lojas WHERE slug IN ${sqlOwner(createdSlugs)}`;
    }

    if (createdUserIds.length > 0) {
      try {
        await sqlOwner`DELETE FROM neon_auth.session WHERE "userId" IN ${sqlOwner(createdUserIds)}`;
      } catch {}
      try {
        await sqlOwner`DELETE FROM neon_auth.account WHERE "userId" IN ${sqlOwner(createdUserIds)}`;
      } catch {}
      try {
        await sqlOwner`DELETE FROM neon_auth."user" WHERE id IN ${sqlOwner(createdUserIds)}`;
      } catch {}
    }

    if (createdEmails.length > 0) {
      try {
        await sqlOwner`DELETE FROM neon_auth."user" WHERE email IN ${sqlOwner(createdEmails)}`;
      } catch {}
    }
  } catch (err) {
    console.error('Erro no teardown do banco em layouts.http.test.ts:', err);
  } finally {
    await closeAll();
  }
}, 30000);

describe('Fase 6: layouts.http.test.ts - Validação HTTP dos 10 layouts e configurações', () => {
  const sufixo = gerarSufixo();
  const slug = `otica-lay-http-${sufixo}`;
  const email = `dono-lay-http-${sufixo}@example.com`;
  const nomeLoja = `Ótica Layouts HTTP ${sufixo}`;
  const nomeProduto = `Armação Premier ${sufixo}`;

  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';
  let idProduto = '';

  beforeAll(async () => {
    createdSlugs.push(slug);
    createdEmails.push(email);

    // 1. Cadastra a loja
    const resCad = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Teste Layouts',
        nomeLoja,
        email,
        senha: 'SenhaSegura123!',
        whatsapp: '11988887777',
        slug,
        plano: 'vitrine',
      },
    });
    expect(resCad.status).toBeOneOf([200, 201]);
    cookiesLoja = extrairCookies(resCad);
    expect(cookiesLoja).toBeTruthy();

    const sqlOwner = getSqlOwner();
    const users = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
    idUser = users[0].id;
    createdUserIds.push(idUser);

    const lojas = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUser}`;
    idLoja = lojas[0].id;
    createdLojaIds.push(idLoja);

    // 2. Libera a loja para teste
    await liberarLojaParaTeste(sqlOwner, idLoja);

    // 3. Cadastra produto com fotos
    const chaveFrente = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);

    const resProd = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Ray-Ban',
        nome: nomeProduto,
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 45000, // R$ 450,00
        descontoPercentual: 20, // R$ 360,00
        corArmacao: 'Preto',
        fotoFrenteChave: chaveFrente,
        fotoLadoChave: chaveLado,
      },
    });
    expect(resProd.status).toBe(201);
    const prodData = await resProd.json();
    idProduto = prodData.id;
  }, 90000);

  it('layout inválido via /api/configuracoes deve retornar erro 400 ou 422', async () => {
    const res = await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesLoja,
      body: {
        layout: 'layout_totalmente_invalido_xyz',
      },
    });
    expect(res.status).toBeOneOf([400, 422]);
    const body = await res.json().catch(() => ({}));
    expect(body.erros?.layout || body.erro || body.mensagem).toBeTruthy();
  });

  for (const layoutId of LAYOUTS) {
    it(`para o layout "${layoutId}": salva via /api/configuracoes, renderiza home e produto com data-layout="${layoutId}" e respeita preco oculto`, async () => {
      // 1. Salva com preço oculto
      const resSalvarOculto = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLoja,
        body: {
          layout: layoutId,
          mostrarPreco: false,
          mostrarDesconto: true,
        },
      });
      expect(resSalvarOculto.status).toBe(200);

      // 2. Consulta home pública do catálogo
      const resHomeOculto = await requisitar('/', {
        host: `${slug}.localhost:${PORT}`,
      });
      expect(resHomeOculto.status).toBe(200);
      const htmlHomeOculto = await resHomeOculto.text();
      expect(htmlHomeOculto).toContain(`data-layout="${layoutId}"`);
      expect(htmlHomeOculto).toContain(nomeProduto);
      expect(htmlHomeOculto).toContain('Consulte no WhatsApp');
      expect(htmlHomeOculto).not.toContain('450,00');
      expect(htmlHomeOculto).not.toContain('360,00');

      // 3. Consulta página individual do produto
      const resProdOculto = await requisitar(`/p/${idProduto}`, {
        host: `${slug}.localhost:${PORT}`,
      });
      expect(resProdOculto.status).toBe(200);
      const htmlProdOculto = await resProdOculto.text();
      expect(htmlProdOculto).toContain(`data-layout="${layoutId}"`);
      expect(htmlProdOculto).toContain(nomeProduto);
      expect(htmlProdOculto).toContain('Consulte no WhatsApp');
      expect(htmlProdOculto).not.toContain('450,00');
      expect(htmlProdOculto).not.toContain('360,00');

      // 4. Salva com preço visível
      const resSalvarVisivel = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLoja,
        body: {
          layout: layoutId,
          mostrarPreco: true,
          mostrarDesconto: true,
        },
      });
      expect(resSalvarVisivel.status).toBe(200);

      // 5. Consulta home e verifica que o preço aparece
      const resHomeVisivel = await requisitar('/', {
        host: `${slug}.localhost:${PORT}`,
      });
      expect(resHomeVisivel.status).toBe(200);
      const htmlHomeVisivel = await resHomeVisivel.text();
      expect(htmlHomeVisivel).toContain(`data-layout="${layoutId}"`);
      expect(htmlHomeVisivel).toContain(nomeProduto);
      expect(htmlHomeVisivel).toContain('360,00');
      expect(htmlHomeVisivel).toContain('450,00');
    });
  }
});
