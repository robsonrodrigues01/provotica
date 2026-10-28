import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { TEXTO_POLITICA_REEMBOLSO } from '@provotica/billing';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT || process.env.TEST_PORT || 3250);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdUserIds: string[] = [];
const createdEmails: string[] = [];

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
  } = {},
): Promise<Response> {
  const host = opcoes.host || `localhost:${PORT}`;
  const url = `${BASE_URL}${caminho}`;
  const headers: Record<string, string> = {
    Host: host,
    'x-forwarded-host': host,
    Origin: 'http://localhost:3000',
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

afterAll(async () => {
  try {
    const sqlOwner = getSqlOwner();

    if (createdLojaIds.length > 0) {
      await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM produto_fotos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
      await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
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
    console.error('Erro no teardown:', err);
  } finally {
    await closeAll();
  }
}, 30000);

describe('Páginas Legais e Links (Legal)', () => {
  const sufixo = gerarSufixo();
  const slugLoja = `otica-legal-${sufixo}`;
  const emailDono = `dono-legal-${sufixo}@example.com`;
  const nomeLoja = `Ótica Legal ${sufixo}`;
  let idLoja = '';
  let cookiesDono = '';

  const AVISO_RASCUNHO = 'Rascunho para revisão jurídica. Este texto ainda não foi revisado por advogado.';
  const FRASE_REGRA_CENTRAL =
    'O rosto, o vídeo, as fotos e os pontos faciais de quem usa a prova virtual ficam no aparelho do visitante, são processados ali e nunca são enviados nem guardados pela Provótica nem pela ótica; a foto escolhida para a prova por foto também não sai do aparelho.';

  beforeAll(async () => {
    createdSlugs.push(slugLoja);
    createdEmails.push(emailDono);

    // Cadastra uma loja para testar links no catalogo
    const resCadastro = await requisitar('/api/cadastro', {
      method: 'POST',
      host: `app.localhost:${PORT}`,
      body: {
        nome: 'Dono Legal',
        nomeLoja,
        email: emailDono,
        senha: 'SenhaSegura123!',
        whatsapp: '11999998888',
        slug: slugLoja,
        plano: 'vitrine',
      },
    });

    expect([200, 201]).toContain(resCadastro.status);
    cookiesDono = extrairCookies(resCadastro);

    const sqlOwner = getSqlOwner();
    const [loja] = await sqlOwner`SELECT id, dono_user_id FROM lojas WHERE slug = ${slugLoja}`;
    expect(loja?.id).toBeDefined();
    idLoja = loja.id;
    createdLojaIds.push(idLoja);
    if (loja.dono_user_id) {
      createdUserIds.push(loja.dono_user_id);
    }

    // Libera a loja para o catalogo ficar online
    await liberarLojaParaTeste(sqlOwner, idLoja);

    // Cadastra um produto na loja via sqlOwner
    await sqlOwner`
      INSERT INTO produtos (loja_id, nome, descricao, preco_centavos, marca)
      VALUES (${idLoja}::uuid, ${`Armação Teste ${sufixo}`}, 'Armação leve de acetato para testes', 35000, 'Marca Teste')
    `;
  }, 60000);

  it('deve servir /termos com status 200 e aviso de rascunho juridico', async () => {
    const res = await requisitar('/termos', { host: `localhost:${PORT}` });
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain('Termos de Uso');
    expect(html).toContain(AVISO_RASCUNHO);
    expect(html).toContain('O que é a Provótica');
    expect(html).toContain('Planos e cobrança');
  });

  it('deve servir /privacidade com status 200, aviso de rascunho e regra central de prova virtual', async () => {
    const res = await requisitar('/privacidade', { host: `localhost:${PORT}` });
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain('Política de Privacidade');
    expect(html).toContain(AVISO_RASCUNHO);
    expect(html).toContain(FRASE_REGRA_CENTRAL);
    expect(html).toContain('LGPD');
  });

  it('deve servir /reembolso com status 200, aviso de rascunho e TEXTO_POLITICA_REEMBOLSO exato', async () => {
    const res = await requisitar('/reembolso', { host: `localhost:${PORT}` });
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain('Política de Reembolso');
    expect(html).toContain(AVISO_RASCUNHO);
    expect(html).toContain(TEXTO_POLITICA_REEMBOLSO);
    expect(html).toContain('Como pedir o reembolso');
  });

  it('landing page deve conter links para /termos, /privacidade e /reembolso', async () => {
    const res = await requisitar('/', { host: `localhost:${PORT}` });
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toMatch(/href="[^"]*\/termos"/);
    expect(html).toMatch(/href="[^"]*\/privacidade"/);
    expect(html).toMatch(/href="[^"]*\/reembolso"/);
  });

  it('pagina de cadastro deve conter links para /termos, /privacidade e /reembolso e texto de consentimento', async () => {
    const res = await requisitar('/cadastro', { host: `app.localhost:${PORT}` });
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain('Ao criar a conta você concorda com os');
    expect(html).toContain('Termos de uso');
    expect(html).toContain('Política de privacidade');

    expect(html).toMatch(/href="[^"]*\/termos"/);
    expect(html).toMatch(/href="[^"]*\/privacidade"/);
    expect(html).toMatch(/href="[^"]*\/reembolso"/);
  });

  it('telas de entrar, esqueci a senha e verificar e-mail abrem no painel', async () => {
    const casos: [string, string][] = [
      ['/entrar', 'Esqueci a senha'],
      ['/esqueci-senha', 'Enviar código'],
      ['/verificar-email', 'Verifique seu e-mail'],
    ];
    for (const [caminho, texto] of casos) {
      const res = await requisitar(caminho, { host: `app.localhost:${PORT}` });
      expect(res.status, caminho).toBe(200);
      expect(await res.text(), caminho).toContain(texto);
    }
  });

  it('catálogo público da loja deve conter links para /termos, /privacidade e /reembolso no rodapé', async () => {
    const res = await requisitar('/', { host: `${slugLoja}.localhost:${PORT}` });
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain(nomeLoja);
    expect(html).toMatch(/href="[^"]*\/termos"/);
    expect(html).toMatch(/href="[^"]*\/privacidade"/);
    expect(html).toMatch(/href="[^"]*\/reembolso"/);
  });
});
