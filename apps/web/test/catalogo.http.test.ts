import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { getSqlOwner, closeAll } from '@provotica/db';
import { urlCatalogo } from '@provotica/shared';
import { obterDiretorioLocal } from '@provotica/storage';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error('Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).');
}
process.env.STORAGE_DRIVER = 'local';
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Entidades criadas para limpeza completa ao final
const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];
const chavesParaLimpar: string[] = [];

// Buffers de teste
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
  } = {},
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
  conteudo: Buffer,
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

  const urlCompleta = uploadUrl.startsWith('http') ? uploadUrl : `${BASE_URL}${uploadUrl}`;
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
    console.error('Erro durante teardown no banco:', err);
  } finally {
    await closeAll();
  }

  try {
    const dirLocal = obterDiretorioLocal();
    for (const chave of chavesParaLimpar) {
      const caminho = join(dirLocal, chave);
      await rm(caminho, { force: true }).catch(() => {});
    }
  } catch {}
}, 30000);

describe('Catálogo Público HTTP (Lupa4)', () => {
  const sufixo = gerarSufixo();

  // Loja A
  const slugA = `otica-lupa-a-${sufixo}`;
  const emailA = `dono-lupa-a-${sufixo}@example.com`;
  const nomeLojaA = `Ótica Alfa Lupa ${sufixo}`;
  const whatsappA = '11987654321';
  let cookiesA = '';
  let idLojaA = '';
  let idUserA = '';
  let idProdutoA1 = '';
  let idProdutoA2 = '';
  const nomeModeloA1 = `Aviator Alfa ${sufixo}`;
  const nomeModeloA2 = `Clubmaster Alfa ${sufixo}`;

  // Loja B
  const slugB = `otica-lupa-b-${sufixo}`;
  const emailB = `dono-lupa-b-${sufixo}@example.com`;
  const nomeLojaB = `Ótica Beta Lupa ${sufixo}`;
  const whatsappB = '21912345678';
  let cookiesB = '';
  let idLojaB = '';
  let idUserB = '';
  let idProdutoB1 = '';
  const nomeModeloB1 = `Holbrook Beta ${sufixo}`;

  // Loja Vazia
  const slugVazia = `otica-lupa-vazia-${sufixo}`;
  const emailVazia = `dono-lupa-vazia-${sufixo}@example.com`;
  const nomeLojaVazia = `Ótica Vazia Lupa ${sufixo}`;

  // Loja Troca
  const slugTrocaOriginal = `otica-lupa-troca-orig-${sufixo}`;
  const slugTrocaNovo = `otica-lupa-troca-novo-${sufixo}`;
  const emailTroca = `dono-lupa-troca-${sufixo}@example.com`;
  const nomeLojaTroca = `Ótica Troca Lupa ${sufixo}`;
  let cookiesTroca = '';

  const senhaPadrao = 'SenhaSegura123!';

  async function cadastrarComRetry(body: any, maxTentativas = 4) {
    for (let i = 0; i < maxTentativas; i++) {
      const res = await requisitar('/api/cadastro', {
        method: 'POST',
        body,
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
        continue;
      }
      return res;
    }
    return await requisitar('/api/cadastro', { method: 'POST', body });
  }

  beforeAll(async () => {
    createdSlugs.push(slugA, slugB, slugVazia, slugTrocaOriginal, slugTrocaNovo);
    createdEmails.push(emailA, emailB, emailVazia, emailTroca);

    const sqlOwner = getSqlOwner();

    // 1. Cadastra Loja A
    const resA = await cadastrarComRetry({
      nome: 'Dono Alfa',
      nomeLoja: nomeLojaA,
      email: emailA,
      senha: senhaPadrao,
      whatsapp: whatsappA,
      slug: slugA,
      plano: 'vitrine',
    });
    expect(resA.status).toBeOneOf([200, 201]);
    cookiesA = extrairCookies(resA);
    const usersA = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailA}`;
    idUserA = usersA[0].id;
    createdUserIds.push(idUserA);
    const lojasA = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserA}`;
    idLojaA = lojasA[0].id;
    await liberarLojaParaTeste(sqlOwner, idLojaA);
    createdLojaIds.push(idLojaA);

    // 2. Cadastra Loja B
    const resB = await cadastrarComRetry({
      nome: 'Dono Beta',
      nomeLoja: nomeLojaB,
      email: emailB,
      senha: senhaPadrao,
      whatsapp: whatsappB,
      slug: slugB,
      plano: 'vitrine',
    });
    expect(resB.status).toBeOneOf([200, 201]);
    cookiesB = extrairCookies(resB);
    const usersB = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailB}`;
    idUserB = usersB[0].id;
    createdUserIds.push(idUserB);
    const lojasB = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserB}`;
    idLojaB = lojasB[0].id;
    await liberarLojaParaTeste(sqlOwner, idLojaB);
    createdLojaIds.push(idLojaB);

    // 3. Cadastra Loja Vazia
    const resVazia = await cadastrarComRetry({
      nome: 'Dono Vazia',
      nomeLoja: nomeLojaVazia,
      email: emailVazia,
      senha: senhaPadrao,
      whatsapp: '31999998888',
      slug: slugVazia,
      plano: 'vitrine',
    });
    expect(resVazia.status).toBeOneOf([200, 201]);
    const usersVazia = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailVazia}`;
    createdUserIds.push(usersVazia[0].id);
    const lojasVazia = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${usersVazia[0].id}`;
    await liberarLojaParaTeste(sqlOwner, lojasVazia[0].id);
    createdLojaIds.push(lojasVazia[0].id);

    // 4. Cadastra Loja Troca
    const resTroca = await cadastrarComRetry({
      nome: 'Dono Troca',
      nomeLoja: nomeLojaTroca,
      email: emailTroca,
      senha: senhaPadrao,
      whatsapp: '41988887777',
      slug: slugTrocaOriginal,
      plano: 'vitrine',
    });
    expect(resTroca.status).toBeOneOf([200, 201]);
    cookiesTroca = extrairCookies(resTroca);
    const usersTroca = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailTroca}`;
    createdUserIds.push(usersTroca[0].id);
    const lojasTroca = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${usersTroca[0].id}`;
    await liberarLojaParaTeste(sqlOwner, lojasTroca[0].id);
    createdLojaIds.push(lojasTroca[0].id);

    // 5. Cria Produtos na Loja A
    const chaveFrenteA1 = await realizarUploadHttp(cookiesA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLadoA1 = await realizarUploadHttp(cookiesA, 'foto_lado', 'image/png', PNG_VALIDO);
    const resProdA1 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesA,
      body: {
        marca: 'Ray-Ban',
        nome: nomeModeloA1,
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 45000, // R$ 450,00
        descontoPercentual: 20, // 20% -> final R$ 360,00
        corArmacao: 'Dourado',
        corLente: 'Verde',
        material: 'Metal',
        medidaFrenteMm: 140,
        medidaHasteMm: 145,
        medidaPonteMm: 15,
        fotoFrenteChave: chaveFrenteA1,
        fotoLadoChave: chaveLadoA1,
      },
    });
    expect(resProdA1.status).toBe(201);
    idProdutoA1 = (await resProdA1.json()).id;

    const chaveFrenteA2 = await realizarUploadHttp(cookiesA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLadoA2 = await realizarUploadHttp(cookiesA, 'foto_lado', 'image/png', PNG_VALIDO);
    const resProdA2 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesA,
      body: {
        marca: 'Ray-Ban',
        nome: nomeModeloA2,
        tipo: 'armacao_grau',
        publico: 'masculino',
        precoCentavos: null, // sem preco
        fotoFrenteChave: chaveFrenteA2,
        fotoLadoChave: chaveLadoA2,
      },
    });
    expect(resProdA2.status).toBe(201);
    idProdutoA2 = (await resProdA2.json()).id;

    // 6. Cria Produto na Loja B
    const chaveFrenteB1 = await realizarUploadHttp(cookiesB, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLadoB1 = await realizarUploadHttp(cookiesB, 'foto_lado', 'image/png', PNG_VALIDO);
    const resProdB1 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesB,
      body: {
        marca: 'Oakley',
        nome: nomeModeloB1,
        tipo: 'solar',
        publico: 'masculino',
        precoCentavos: 32000,
        fotoFrenteChave: chaveFrenteB1,
        fotoLadoChave: chaveLadoB1,
      },
    });
    expect(resProdB1.status).toBe(201);
    idProdutoB1 = (await resProdB1.json()).id;
  }, 90000);

  it('GET / de Loja A contem os produtos de A e NENHUM de B (e vice-versa)', async () => {
    // Consulta Loja A
    const resA = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resA.status).toBe(200);
    const htmlA = await resA.text();

    expect(htmlA).toContain(nomeModeloA1);
    expect(htmlA).toContain(nomeModeloA2);
    expect(htmlA).not.toContain(nomeModeloB1);

    // Consulta Loja B
    const resB = await requisitar('/', {
      host: `${slugB}.localhost:${PORT}`,
    });
    expect(resB.status).toBe(200);
    const htmlB = await resB.text();

    expect(htmlB).toContain(nomeModeloB1);
    expect(htmlB).not.toContain(nomeModeloA1);
    expect(htmlB).not.toContain(nomeModeloA2);
  });

  it('mantém os links e o isolamento da loja no catálogo da Vercel por caminho', async () => {
    const host = 'provotica.vercel.app';
    const loja = `/lojas/${slugA}`;
    const armacao = `${loja}/p/${idProdutoA1}`;
    const catalogo = await requisitar(loja, { host });
    expect(catalogo.status).toBe(200);
    expect(await catalogo.text()).toContain(`href="${armacao}"`);
    const produto = await requisitar(armacao, { host });
    expect(produto.status).toBe(200);
    expect(await produto.text()).toContain(`href="${loja}"`);
    expect((await requisitar(`${loja}/p/${idProdutoB1}`, { host })).status).toBe(404);
    expect((await requisitar('/lojas/admin', { host })).status).toBe(404);
  });

  it('Pagina de produto de Loja A pedindo id de produto de B retorna 404', async () => {
    const res = await requisitar(`/p/${idProdutoB1}`, {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(res.status).toBe(404);
  });

  it('Slug inexistente retorna 404 com o texto "Loja não encontrada"', async () => {
    const slugInexistente = `nao-existe-${sufixo}`;
    const res = await requisitar('/', {
      host: `${slugInexistente}.localhost:${PORT}`,
    });
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).toContain('Loja não encontrada');
  });

  it('Slug antigo (apos trocar endereco pela API /api/endereco) da 404 e o novo abre', async () => {
    // Confere que o original abre
    const resAntes = await requisitar('/', {
      host: `${slugTrocaOriginal}.localhost:${PORT}`,
    });
    expect(resAntes.status).toBe(200);

    // Troca para o novo slug
    const resTroca = await requisitar('/api/endereco', {
      method: 'POST',
      cookies: cookiesTroca,
      body: {
        novoSlug: slugTrocaNovo,
      },
    });
    expect(resTroca.status).toBe(200);

    // Slug antigo agora retorna 404 com "Loja não encontrada"
    const resAntigo = await requisitar('/', {
      host: `${slugTrocaOriginal}.localhost:${PORT}`,
    });
    expect(resAntigo.status).toBe(404);
    const htmlAntigo = await resAntigo.text();
    expect(htmlAntigo).toContain('Loja não encontrada');

    // Novo slug abre com 200
    const resNovo = await requisitar('/', {
      host: `${slugTrocaNovo}.localhost:${PORT}`,
    });
    expect(resNovo.status).toBe(200);
  });

  it('Loja sem produtos mostra "Esta ótica ainda não publicou armações." com status 200', async () => {
    const res = await requisitar('/', {
      host: `${slugVazia}.localhost:${PORT}`,
    });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Esta ótica ainda não publicou armações.');
  });

  it('Preco oculto (mostrarPreco: false): HTML contem "Consulte no WhatsApp" e nao vaza valor formatado nem string de centavos', async () => {
    // Oculta preco na Loja A
    const resConfig = await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: {
        mostrarPreco: false,
        mostrarDesconto: true,
      },
    });
    expect(resConfig.status).toBe(200);

    // Na vitrine (GET /)
    const resCatalogo = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCatalogo.status).toBe(200);
    const htmlCatalogo = await resCatalogo.text();
    expect(htmlCatalogo).toContain('Consulte no WhatsApp');
    expect(htmlCatalogo).not.toContain('450,00');
    expect(htmlCatalogo).not.toContain('360,00');
    expect(htmlCatalogo).not.toContain('45000');
    expect(htmlCatalogo).not.toContain('36000');

    // Na pagina individual do produto (GET /p/[id])
    const resProduto = await requisitar(`/p/${idProdutoA1}`, {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resProduto.status).toBe(200);
    const htmlProduto = await resProduto.text();
    expect(htmlProduto).toContain('Consulte no WhatsApp');
    expect(htmlProduto).not.toContain('450,00');
    expect(htmlProduto).not.toContain('360,00');
    expect(htmlProduto).not.toContain('45000');
    expect(htmlProduto).not.toContain('36000');
  });

  it('Com preco visivel e desconto: HTML mostra preco final e original', async () => {
    // Restaura exibicao de preco e desconto
    const resConfig = await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: {
        mostrarPreco: true,
        mostrarDesconto: true,
      },
    });
    expect(resConfig.status).toBe(200);

    // Produto A1: R$ 450,00 com 20% desconto = R$ 360,00
    const resProduto = await requisitar(`/p/${idProdutoA1}`, {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resProduto.status).toBe(200);
    const htmlProduto = await resProduto.text();

    expect(htmlProduto).toContain('360,00');
    expect(htmlProduto).toContain('450,00');
  });

  it('Faixa de frete so aparece quando ligada (texto e regiao presentes; ausentes quando desligada)', async () => {
    const textoFrete = `Frete Especial ${sufixo}`;
    const regiaoFrete = `Região Metropolitana ${sufixo}`;

    // 1. Liga o frete
    const resLiga = await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: {
        freteAtivo: true,
        freteTexto: textoFrete,
        freteRegiao: regiaoFrete,
      },
    });
    expect(resLiga.status).toBe(200);

    const resCatalogoLigado = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCatalogoLigado.status).toBe(200);
    const htmlLigado = await resCatalogoLigado.text();
    expect(htmlLigado).toContain(textoFrete);
    expect(htmlLigado).toContain(regiaoFrete);

    // 2. Desliga o frete
    const resDesliga = await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: {
        freteAtivo: false,
        freteTexto: '',
        freteRegiao: '',
      },
    });
    expect(resDesliga.status).toBe(200);

    const resCatalogoDesligado = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCatalogoDesligado.status).toBe(200);
    const htmlDesligado = await resCatalogoDesligado.text();
    expect(htmlDesligado).not.toContain('cat-frete');
    expect(htmlDesligado).not.toContain(textoFrete);
    expect(htmlDesligado).not.toContain(regiaoFrete);
  });

  it('Pagina do produto: botao com texto exato "Quero este", link wa.me com numero so digitos e mensagem completa', async () => {
    const mensagemPersonalizada = `Quero experimentar na loja ${sufixo}`;
    await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: {
        mensagemQueroEste: mensagemPersonalizada,
      },
    });

    const resProduto = await requisitar(`/p/${idProdutoA1}`, {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resProduto.status).toBe(200);
    const html = await resProduto.text();

    // Texto exato do botao
    expect(html).toContain('Quero este');

    // Href wa.me com o numero da loja so digitos
    const linkMatch = html.match(/href="([^"]*wa\.me\/[^"]*)"/i);
    expect(linkMatch, 'Deve conter link wa.me').toBeTruthy();
    const href = linkMatch![1].replace(/&amp;/g, '&');

    // Numero apenas digitos (sem parenteses, espacos, tracos)
    const numeroApenasDigitos = whatsappA.replace(/\D/g, '');
    expect(href).toMatch(new RegExp(`wa\\.me\\/(?:55)?${numeroApenasDigitos}`));

    // Mensagem decodificada
    const urlObj = new URL(href);
    const mensagemCodificada = urlObj.searchParams.get('text') || '';
    const mensagemDecodificada = decodeURIComponent(mensagemCodificada);

    // Contem mensagem do lojista
    expect(mensagemDecodificada).toContain(mensagemPersonalizada);
    // Contem nome do modelo
    expect(mensagemDecodificada).toContain(nomeModeloA1);
    // Contem link da pagina do produto
    const linkEsperado = `${urlCatalogo(slugA)}/p/${idProdutoA1}`;
    expect(mensagemDecodificada).toContain(linkEsperado);
  });

  it('O HTML nunca contem o e-mail do dono nem dono_user_id', async () => {
    // No catalogo
    const resCatalogo = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    const htmlCatalogo = await resCatalogo.text();
    expect(htmlCatalogo).not.toContain(emailA);
    expect(htmlCatalogo).not.toContain(idUserA);

    // Na pagina do produto
    const resProduto = await requisitar(`/p/${idProdutoA1}`, {
      host: `${slugA}.localhost:${PORT}`,
    });
    const htmlProduto = await resProduto.text();
    expect(htmlProduto).not.toContain(emailA);
    expect(htmlProduto).not.toContain(idUserA);
  });

  it('O layout salvo aparece como data-layout no HTML e um id invalido vira classico', async () => {
    // 1. Define layout moderno
    await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: { layout: 'moderno' },
    });
    const resModerno = await requisitar('/', { host: `${slugA}.localhost:${PORT}` });
    const htmlModerno = await resModerno.text();
    expect(htmlModerno).toMatch(/data-layout="moderno"/);

    // 2. Define layout minimalista
    await requisitar('/api/configuracoes', {
      method: 'PUT',
      cookies: cookiesA,
      body: { layout: 'minimalista' },
    });
    const resMin = await requisitar('/', { host: `${slugA}.localhost:${PORT}` });
    const htmlMin = await resMin.text();
    expect(htmlMin).toMatch(/data-layout="minimalista"/);

    // 3. Forca id invalido no banco para simular dado corrompido / desconhecido
    const sqlOwner = getSqlOwner();
    await sqlOwner`UPDATE configuracoes_loja SET layout = 'invalido_xyz' WHERE loja_id = ${idLojaA}`;

    const resFallback = await requisitar('/', { host: `${slugA}.localhost:${PORT}` });
    const htmlFallback = await resFallback.text();
    expect(htmlFallback).toMatch(/data-layout="classico"/);
  });

  it('Sem login: nenhuma das paginas publicas pede sessao nem define cookie de sessao', async () => {
    const resCatalogo = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCatalogo.status).toBe(200);
    expect(resCatalogo.headers.get('set-cookie')).toBeNull();

    const resProduto = await requisitar(`/p/${idProdutoA1}`, {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resProduto.status).toBe(200);
    expect(resProduto.headers.get('set-cookie')).toBeNull();
  });
});
