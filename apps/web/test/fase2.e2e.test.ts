import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { getSqlOwner, closeAll } from '@provotica/db';
import { montarMensagemQueroEste } from '@provotica/shared';
import { lerArquivoLocal, obterDiretorioLocal } from '@provotica/storage';

// Porta padrao para os testes de ponta a ponta
const PORT = Number(process.env.TEST_PORT || process.env.PORT || 3000);
const BASE_URL = `http://127.0.0.1:${PORT}`;

let serverProcess: ChildProcess | null = null;
let serverWasAlreadyRunning = false;

// Registro de entidades criadas para limpeza completa ao final
const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];
const chavesParaLimpar: string[] = [];

// Magic bytes e buffers reais de teste
const JPEG_VALIDO = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
]);
const PNG_VALIDO = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);
const WEBP_VALIDO = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x18, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  0x56, 0x50, 0x38, 0x20, 0x0c, 0x00, 0x00, 0x00,
]);
const GLB_VALIDO = Buffer.from([
  0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);
const TEXTO_FALSO_JPG = Buffer.from(
  'Isto eh um arquivo de texto comum fingindo ser uma imagem jpeg'
);

function gerarSufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
}

// Verifica se uma porta esta aberta aceitando conexoes TCP
function portaEstaAberta(porta: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(800);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(porta, '127.0.0.1');
  });
}

// Aguarda o servidor responder HTTP com sucesso ou status valido
async function aguardarServidorPronto(maxTentativas = 60, intervaloMs = 500): Promise<void> {
  for (let i = 0; i < maxTentativas; i++) {
    try {
      const res = await fetch(`${BASE_URL}/`, {
        headers: { Host: `app.localhost:${PORT}` },
      });
      if (res.status < 500) {
        return;
      }
    } catch {
      // continua tentando
    }
    await new Promise((r) => setTimeout(r, intervaloMs));
  }
  throw new Error(`Servidor nao ficou pronto na porta ${PORT} dentro do limite.`);
}

// Dispara requisicao HTTP para o Next com controle de Host, Origin e Cookies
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
    Origin: `http://app.localhost:${PORT}`,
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

// Extrai cookies de sessao do header set-cookie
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

/**
 * Helper para realizar o ciclo completo de upload via HTTP:
 * 1. POST /api/upload/solicitar com cookies de sessao
 * 2. PUT na URL de upload retornada
 */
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
    body: conteudo,
  });
  expect(resPut.status).toBe(200);

  return chave;
}

beforeAll(async () => {
  const jaAberta = await portaEstaAberta(PORT);
  if (jaAberta) {
    serverWasAlreadyRunning = true;
  } else {
    serverProcess = spawn('npx', ['next', 'dev', '-p', String(PORT)], {
      cwd: process.cwd().includes('apps/web') ? process.cwd() : `${process.cwd()}/apps/web`,
      stdio: 'pipe',
      detached: true,
      env: {
        ...process.env,
        PORT: String(PORT),
      },
    });
    await aguardarServidorPronto();
  }
}, 45000);

afterAll(async () => {
  // 1. Limpeza de banco de dados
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

  // 2. Limpeza de arquivos criados no armazenamento local
  try {
    const dirLocal = obterDiretorioLocal();
    for (const chave of chavesParaLimpar) {
      const caminho = join(dirLocal, chave);
      await rm(caminho, { force: true }).catch(() => {});
    }
  } catch {}

  // 3. Encerra servidor Next se iniciado pelo teste
  if (serverProcess && !serverWasAlreadyRunning) {
    try {
      if (serverProcess.pid) {
        process.kill(-serverProcess.pid, 'SIGTERM');
      }
    } catch {
      try {
        serverProcess.kill('SIGTERM');
      } catch {}
    }
  }
}, 30000);

describe('Fase 2: Testes E2E Adversariais (Lupa3)', () => {
  const sufixo = gerarSufixo();
  const slugA = `otica-fase2-a-${sufixo}`;
  const slugB = `otica-fase2-b-${sufixo}`;
  const emailA = `dono-f2-a-${sufixo}@example.com`;
  const emailB = `dono-f2-b-${sufixo}@example.com`;
  const nomeLojaA = `Ótica Alfa ${sufixo}`;
  const nomeLojaB = `Ótica Beta ${sufixo}`;
  const senhaValida = 'SenhaSegura123!';

  let cookiesLojaA = '';
  let idLojaA = '';
  let idUserA = '';

  let cookiesLojaB = '';
  let idLojaB = '';
  let idUserB = '';

  // Setup: Cadastro das duas lojas A e B para os testes de ponta a ponta
  it('Setup: cadastra Loja A e Loja B via /api/cadastro obtendo sessoes reais', async () => {
    createdSlugs.push(slugA, slugB);
    createdEmails.push(emailA, emailB);

    // Cadastra Loja A
    const resA = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Alfa',
        nomeLoja: nomeLojaA,
        email: emailA,
        senha: senhaValida,
        whatsapp: '11987654321',
        slug: slugA,
        plano: 'essencial',
      },
    });
    expect(resA.status).toBeOneOf([200, 201]);
    cookiesLojaA = extrairCookies(resA);
    expect(cookiesLojaA).toBeTruthy();

    const sqlOwner = getSqlOwner();
    const usersA = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailA}`;
    expect(usersA.length).toBe(1);
    idUserA = usersA[0].id;
    createdUserIds.push(idUserA);

    const lojasA = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserA}`;
    expect(lojasA.length).toBe(1);
    idLojaA = lojasA[0].id;
    createdLojaIds.push(idLojaA);

    // Cadastra Loja B
    const resB = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Beta',
        nomeLoja: nomeLojaB,
        email: emailB,
        senha: senhaValida,
        whatsapp: '11988887777',
        slug: slugB,
        plano: 'essencial',
      },
    });
    expect(resB.status).toBeOneOf([200, 201]);
    cookiesLojaB = extrairCookies(resB);
    expect(cookiesLojaB).toBeTruthy();

    const usersB = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailB}`;
    expect(usersB.length).toBe(1);
    idUserB = usersB[0].id;
    createdUserIds.push(idUserB);

    const lojasB = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserB}`;
    expect(lojasB.length).toBe(1);
    idLojaB = lojasB[0].id;
    createdLojaIds.push(idLojaB);
  });

  // (a) Criar produto completo (com GLB e fotos extras) e sem GLB
  describe('(a) Criar produto completo (com GLB e fotos extras) e sem GLB', () => {
    it('Cria produto completo com fotos, GLB e fotos extras', async () => {
      const chaveFrente = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const chaveLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);
      const chaveGlb = await realizarUploadHttp(cookiesLojaA, 'glb', 'model/gltf-binary', GLB_VALIDO);
      const chaveExtra1 = await realizarUploadHttp(cookiesLojaA, 'foto_extra', 'image/jpeg', JPEG_VALIDO);
      const chaveExtra2 = await realizarUploadHttp(cookiesLojaA, 'foto_extra', 'image/png', PNG_VALIDO);

      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Ray-Ban',
          nome: 'Aviator Classic 3025',
          tipo: 'solar',
          publico: 'unissex',
          precoCentavos: 59900,
          descontoPercentual: 15,
          corArmacao: 'Dourado',
          corLente: 'Verde G-15',
          material: 'Metal',
          medidaFrenteMm: 138,
          medidaHasteMm: 140,
          medidaPonteMm: 14,
          fotoFrenteChave: chaveFrente,
          fotoLadoChave: chaveLado,
          glbChave: chaveGlb,
          fotosExtras: [
            { chave: chaveExtra1, ordem: 0 },
            { chave: chaveExtra2, ordem: 1 },
          ],
        },
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.id).toBeTruthy();
      expect(data.marca).toBe('Ray-Ban');
      expect(data.nome).toBe('Aviator Classic 3025');
      expect(data.urlFotoFrente).toContain(chaveFrente);
      expect(data.urlFotoLado).toContain(chaveLado);
      expect(data.urlGlb).toContain(chaveGlb);
      expect(data.fotosExtras).toHaveLength(2);
      expect(data.fotosExtras[0].url).toContain(chaveExtra1);
      expect(data.fotosExtras[1].url).toContain(chaveExtra2);
    });

    it('Cria produto sem GLB', async () => {
      const chaveFrente = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const chaveLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Oakley',
          nome: 'Holbrook Matte Black',
          tipo: 'solar',
          publico: 'masculino',
          precoCentavos: 45000,
          fotoFrenteChave: chaveFrente,
          fotoLadoChave: chaveLado,
        },
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.id).toBeTruthy();
      expect(data.urlGlb).toBeNull();
      expect(data.urlFotoFrente).toContain(chaveFrente);
      expect(data.urlFotoLado).toContain(chaveLado);
    });
  });

  // (b) Editar e remover produto; o objeto antigo some do armazenamento
  describe('(b) Editar e remover produto; o objeto antigo some do armazenamento', () => {
    it('Ao editar com PATCH trocando a foto de frente, a imagem anterior some do armazenamento', async () => {
      const fotoAntiga = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const fotoLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

      // Cria produto
      const resCriar = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Chilli Beans',
          nome: 'Redondo Metal',
          fotoFrenteChave: fotoAntiga,
          fotoLadoChave: fotoLado,
        },
      });
      expect(resCriar.status).toBe(201);
      const { id: produtoId } = await resCriar.json();

      // Confere que a foto antiga existe no armazenamento
      const resArquivoAntes = await requisitar(`/api/arquivos/${fotoAntiga}`);
      expect(resArquivoAntes.status).toBe(200);

      // Faz upload de nova foto de frente
      const fotoNova = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);

      // Atualiza produto substituindo foto de frente
      const resPatch = await requisitar(`/api/produtos/${produtoId}`, {
        method: 'PATCH',
        cookies: cookiesLojaA,
        body: {
          fotoFrenteChave: fotoNova,
          nome: 'Redondo Metal v2',
        },
      });
      expect(resPatch.status).toBe(200);
      const dataPatch = await resPatch.json();
      expect(dataPatch.nome).toBe('Redondo Metal v2');
      expect(dataPatch.fotoFrenteChave).toBe(fotoNova);

      // Objeto antigo deve ter sumido do armazenamento
      const resArquivoDepois = await requisitar(`/api/arquivos/${fotoAntiga}`);
      expect(resArquivoDepois.status).toBe(404);
      const arquivoNoDisco = await lerArquivoLocal(fotoAntiga);
      expect(arquivoNoDisco).toBeNull();

      // Objeto novo deve existir normalmente
      const resArquivoNovo = await requisitar(`/api/arquivos/${fotoNova}`);
      expect(resArquivoNovo.status).toBe(200);
    });

    it('Ao remover com DELETE, produto da 404 e os objetos somem do armazenamento', async () => {
      const fotoFrente = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const fotoLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);
      const fotoExtra = await realizarUploadHttp(cookiesLojaA, 'foto_extra', 'image/jpeg', JPEG_VALIDO);

      const resCriar = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Vogue',
          nome: 'Para Deletar',
          fotoFrenteChave: fotoFrente,
          fotoLadoChave: fotoLado,
          fotosExtras: [{ chave: fotoExtra, ordem: 0 }],
        },
      });
      expect(resCriar.status).toBe(201);
      const { id: produtoId } = await resCriar.json();

      // Remove com DELETE
      const resDel = await requisitar(`/api/produtos/${produtoId}`, {
        method: 'DELETE',
        cookies: cookiesLojaA,
      });
      expect(resDel.status).toBe(200);

      // GET posterior da 404
      const resGet = await requisitar(`/api/produtos/${produtoId}`, {
        cookies: cookiesLojaA,
      });
      expect(resGet.status).toBe(404);

      // Todos os arquivos associados devem ter sido removidos do armazenamento
      const resFrente = await requisitar(`/api/arquivos/${fotoFrente}`);
      expect(resFrente.status).toBe(404);
      const resLado = await requisitar(`/api/arquivos/${fotoLado}`);
      expect(resLado.status).toBe(404);
      const resExtra = await requisitar(`/api/arquivos/${fotoExtra}`);
      expect(resExtra.status).toBe(404);
    });
  });

  // (c) Campos obrigatórios: sem foto de frente, sem foto de lado, sem marca, sem nome do modelo dão 422
  describe('(c) Campos obrigatórios', () => {
    it('Sem foto de frente da 422 com o campo em erros', async () => {
      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Marca Teste',
          nome: 'Modelo Teste',
          fotoLadoChave: `lojas/${idLojaA}/foto_lado/lado.png`,
        },
      });
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.fotoFrenteChave).toBeTruthy();
    });

    it('Sem foto de lado da 422 com o campo em erros', async () => {
      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Marca Teste',
          nome: 'Modelo Teste',
          fotoFrenteChave: `lojas/${idLojaA}/foto_frente/frente.jpg`,
        },
      });
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.fotoLadoChave).toBeTruthy();
    });

    it('Sem marca da 422 com o campo em erros', async () => {
      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          nome: 'Modelo Sem Marca',
          fotoFrenteChave: `lojas/${idLojaA}/foto_frente/frente.jpg`,
          fotoLadoChave: `lojas/${idLojaA}/foto_lado/lado.png`,
        },
      });
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.marca).toBeTruthy();
    });

    it('Sem nome do modelo da 422 com o campo em erros', async () => {
      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Marca Sem Modelo',
          fotoFrenteChave: `lojas/${idLojaA}/foto_frente/frente.jpg`,
          fotoLadoChave: `lojas/${idLojaA}/foto_lado/lado.png`,
        },
      });
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.nome).toBeTruthy();
    });
  });

  // (d) Limite do plano nos 4 planos pelo caminho HTTP
  describe('(d) Limite do plano nos 4 planos pelo caminho HTTP', () => {
    const planos = [
      { nome: 'essencial', limite: 20 },
      { nome: 'profissional', limite: 60 },
      { nome: 'rede', limite: 150 },
    ];

    for (const { nome: plano, limite } of planos) {
      it(`Plano ${plano}: limite de ${limite} armacoes respeitado via HTTP (ultimo passa, proximo da 409)`, async () => {
        const sqlOwner = getSqlOwner();

        // Limpa produtos da loja A e ajusta o plano
        await sqlOwner`DELETE FROM produto_fotos WHERE loja_id = ${idLojaA}`;
        await sqlOwner`DELETE FROM produtos WHERE loja_id = ${idLojaA}`;
        await sqlOwner`UPDATE lojas SET plano = ${plano} WHERE id = ${idLojaA}`;

        // Insere em lote ate (limite - 1) via SQL do dono
        const qtdLote = limite - 1;
        if (qtdLote > 0) {
          await sqlOwner`
            INSERT INTO produtos (
              loja_id, marca, nome, preco_centavos, foto_frente_chave, foto_lado_chave
            )
            SELECT
              ${idLojaA},
              'Marca Lote ' || ${plano},
              'Modelo Lote ' || s,
              10000,
              'lojas/' || ${idLojaA} || '/foto_frente/frente.jpg',
              'lojas/' || ${idLojaA} || '/foto_lado/lado.png'
            FROM generate_series(1, ${qtdLote}) AS s
          `;
        }

        // Upload das fotos para os testes HTTP
        const chaveFrente = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
        const chaveLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

        // O proximo produto atinge exatamente o limite -> DEVE PASSAR (201)
        const resLimiteExato = await requisitar('/api/produtos', {
          method: 'POST',
          cookies: cookiesLojaA,
          body: {
            marca: 'Marca Limite',
            nome: `Produto Exato ${limite}`,
            fotoFrenteChave: chaveFrente,
            fotoLadoChave: chaveLado,
          },
        });
        expect(resLimiteExato.status).toBe(201);

        // O seguinte excede o limite -> DEVE RETORNAR 409 com codigo e mensagem exatos
        const chaveFrenteExcesso = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
        const chaveLadoExcesso = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

        const resExcesso = await requisitar('/api/produtos', {
          method: 'POST',
          cookies: cookiesLojaA,
          body: {
            marca: 'Marca Excesso',
            nome: `Produto Excesso ${limite + 1}`,
            fotoFrenteChave: chaveFrenteExcesso,
            fotoLadoChave: chaveLadoExcesso,
          },
        });

        expect(resExcesso.status).toBe(409);
        const dataExcesso = await resExcesso.json();
        expect(dataExcesso.codigo).toBe('limite_do_plano');
        expect(dataExcesso.mensagem).toBe('Limite do plano atingido');
      });
    }

    it('Plano ilimitado: passa do 150 sem restricao', async () => {
      const sqlOwner = getSqlOwner();

      await sqlOwner`DELETE FROM produto_fotos WHERE loja_id = ${idLojaA}`;
      await sqlOwner`DELETE FROM produtos WHERE loja_id = ${idLojaA}`;
      await sqlOwner`UPDATE lojas SET plano = 'ilimitado' WHERE id = ${idLojaA}`;

      // Insere 150 produtos via SQL
      await sqlOwner`
        INSERT INTO produtos (
          loja_id, marca, nome, preco_centavos, foto_frente_chave, foto_lado_chave
        )
        SELECT
          ${idLojaA},
          'Marca Ilimitada',
          'Modelo ' || s,
          10000,
          'lojas/' || ${idLojaA} || '/foto_frente/frente.jpg',
          'lojas/' || ${idLojaA} || '/foto_lado/lado.png'
        FROM generate_series(1, 150) AS s
      `;

      // Produto 151 via HTTP passa com sucesso
      const chaveFrente = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const chaveLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

      const res151 = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Marca Ilimitada',
          nome: 'Produto 151',
          fotoFrenteChave: chaveFrente,
          fotoLadoChave: chaveLado,
        },
      });

      expect(res151.status).toBe(201);
    });
  });

  // (e) Upload de GLB com limites de tamanho e validacao de integridade
  describe('(e) Upload de GLB e validacao de tamanho no upload local', () => {
    it('GLB com 25 MB + 1 byte e recusado ja em /api/upload/solicitar (422)', async () => {
      const tamanhoExcedente = 25 * 1024 * 1024 + 1;
      const res = await requisitar('/api/upload/solicitar', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          finalidade: 'glb',
          contentType: 'model/gltf-binary',
          tamanho: tamanhoExcedente,
        },
      });

      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erro).toContain('limite');
    });

    it('GLB de exatamente 25 MB e aceito em /api/upload/solicitar (200)', async () => {
      const tamanhoExato = 25 * 1024 * 1024;
      const res = await requisitar('/api/upload/solicitar', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          finalidade: 'glb',
          contentType: 'model/gltf-binary',
          tamanho: tamanhoExato,
        },
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.chave).toBeTruthy();
      expect(data.upload?.url).toBeTruthy();
      chavesParaLimpar.push(data.chave);
    });

    it('Upload local com bytes diferentes do tamanho declarado e recusado', async () => {
      // Solicita upload declarando 200 bytes
      const resSol = await requisitar('/api/upload/solicitar', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          finalidade: 'foto_frente',
          contentType: 'image/jpeg',
          tamanho: 200,
        },
      });
      expect(resSol.status).toBe(200);
      const dataSol = await resSol.json();
      const uploadUrl = dataSol.upload.url;

      // Mas envia buffer com apenas 20 bytes no PUT
      const bufferDiferente = Buffer.alloc(20, 0xff);
      const urlCompleta = uploadUrl.startsWith('http') ? uploadUrl : `${BASE_URL}${uploadUrl}`;
      const resPut = await fetch(urlCompleta, {
        method: 'PUT',
        headers: {
          Host: `app.localhost:${PORT}`,
          'content-type': 'image/jpeg',
        },
        body: bufferDiferente,
      });

      // Deve falhar pois o tamanho real diverge do assinado no token
      expect(resPut.status).toBeGreaterThanOrEqual(400);
    });
  });

  // (f) Tipos inválidos e detecção por magic bytes
  describe('(f) Tipos inválidos e deteccao por assinatura magic bytes', () => {
    it('Tipos inválidos: GIF, SVG, PDF, .exe declarados sao recusados em /api/upload/solicitar (422)', async () => {
      const tiposInvalidos = [
        { finalidade: 'foto_frente', contentType: 'image/gif' },
        { finalidade: 'foto_frente', contentType: 'image/svg+xml' },
        { finalidade: 'foto_frente', contentType: 'application/pdf' },
        { finalidade: 'foto_frente', contentType: 'application/x-msdownload' },
        { finalidade: 'glb', contentType: 'application/pdf' },
        { finalidade: 'logo', contentType: 'image/svg+xml' },
      ];

      for (const item of tiposInvalidos) {
        const res = await requisitar('/api/upload/solicitar', {
          method: 'POST',
          cookies: cookiesLojaA,
          body: {
            finalidade: item.finalidade,
            contentType: item.contentType,
            tamanho: 1024,
          },
        });
        expect(res.status, `Tipo '${item.contentType}' para ${item.finalidade} deve ser 422`).toBe(422);
      }
    });

    it('Arquivo .jpg com conteudo de texto e recusado ao salvar produto (422)', async () => {
      const chaveTextoJpg = await realizarUploadHttp(
        cookiesLojaA,
        'foto_frente',
        'image/jpeg',
        TEXTO_FALSO_JPG,
      );
      const chaveLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Teste Fake JPG',
          nome: 'Modelo Fake',
          fotoFrenteChave: chaveTextoJpg,
          fotoLadoChave: chaveLado,
        },
      });

      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.fotoFrenteChave).toContain('não corresponde ao formato');
    });

    it('PNG enviado como GLB e recusado ao salvar produto (422)', async () => {
      // Faz upload de PNG fingindo ser GLB
      const chaveGlbFalso = await realizarUploadHttp(
        cookiesLojaA,
        'glb',
        'model/gltf-binary',
        PNG_VALIDO,
      );
      const chaveFrente = await realizarUploadHttp(cookiesLojaA, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const chaveLado = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Teste Fake GLB',
          nome: 'Modelo GLB Fake',
          fotoFrenteChave: chaveFrente,
          fotoLadoChave: chaveLado,
          glbChave: chaveGlbFalso,
        },
      });

      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.glbChave).toContain('não corresponde ao formato');
    });
  });

  // (g) ISOLAMENTO entre lojas A e B e controle de sessao
  describe('(g) Isolamento estrito entre lojas e controle de sessao', () => {
    let idProdutoB: string;
    let chaveFrenteB: string;

    it('Setup Loja B: cria produto na Loja B para testes de invasao', async () => {
      chaveFrenteB = await realizarUploadHttp(cookiesLojaB, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const chaveLadoB = await realizarUploadHttp(cookiesLojaB, 'foto_lado', 'image/png', PNG_VALIDO);

      const resCriarB = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaB,
        body: {
          marca: 'Loja B Exclusivo',
          nome: 'Modelo Secreto B',
          fotoFrenteChave: chaveFrenteB,
          fotoLadoChave: chaveLadoB,
        },
      });

      expect(resCriarB.status).toBe(201);
      const dataB = await resCriarB.json();
      idProdutoB = dataB.id;
    });

    it('Loja A nao le produto de Loja B (GET /api/produtos/[id] da 404)', async () => {
      const res = await requisitar(`/api/produtos/${idProdutoB}`, {
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(404);
    });

    it('Loja A nao altera produto de Loja B (PATCH /api/produtos/[id] da 404)', async () => {
      const res = await requisitar(`/api/produtos/${idProdutoB}`, {
        method: 'PATCH',
        cookies: cookiesLojaA,
        body: {
          nome: 'Tentativa de Hack por A',
        },
      });
      expect(res.status).toBe(404);

      // Garante que o produto de B segue intacto
      const resGetB = await requisitar(`/api/produtos/${idProdutoB}`, {
        cookies: cookiesLojaB,
      });
      expect(resGetB.status).toBe(200);
      const dataB = await resGetB.json();
      expect(dataB.nome).toBe('Modelo Secreto B');
    });

    it('Loja A nao remove produto de Loja B (DELETE /api/produtos/[id] da 404)', async () => {
      const res = await requisitar(`/api/produtos/${idProdutoB}`, {
        method: 'DELETE',
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(404);

      // Produto de B continua existindo
      const resGetB = await requisitar(`/api/produtos/${idProdutoB}`, {
        cookies: cookiesLojaB,
      });
      expect(resGetB.status).toBe(200);
    });

    it('Loja A nao consegue usar chave de arquivo da Loja B ao criar produto (422)', async () => {
      const chaveLadoA = await realizarUploadHttp(cookiesLojaA, 'foto_lado', 'image/png', PNG_VALIDO);

      const res = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          marca: 'Tentativa Invasao',
          nome: 'Produto com Foto de B',
          fotoFrenteChave: chaveFrenteB, // Chave pertence a Loja B!
          fotoLadoChave: chaveLadoA,
        },
      });

      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.fotoFrenteChave).toContain('não pertence');
    });

    it('Loja A nao consegue pedir upload para prefixo da Loja B (chave e lojaId no corpo sao ignorados)', async () => {
      const res = await requisitar('/api/upload/solicitar', {
        method: 'POST',
        cookies: cookiesLojaA,
        body: {
          finalidade: 'foto_frente',
          contentType: 'image/jpeg',
          tamanho: 1024,
          chave: `lojas/${idLojaB}/foto_frente/hacked.jpg`,
          lojaId: idLojaB,
          loja_id: idLojaB,
        },
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.chave).toContain(`lojas/${idLojaA}/`);
      expect(data.chave).not.toContain(idLojaB);
      chavesParaLimpar.push(data.chave);
    });

    it('GET /api/arquivos com caminho contendo ".." nao sai da pasta (400)', async () => {
      const res = await requisitar(`/api/arquivos/lojas/${idLojaA}/%2e%2e/segredo.txt`);
      expect(res.status).toBe(400);

      const res2 = await requisitar(`/api/arquivos/lojas/${idLojaA}/%2e%2e/%2e%2e/package.json`);
      expect(res2.status).toBe(400);
    });

    it('Sem sessao todas as rotas protegidas retornam 401', async () => {
      const rotas = [
        { caminho: '/api/produtos', method: 'GET' },
        { caminho: '/api/produtos', method: 'POST', body: {} },
        { caminho: `/api/produtos/${idProdutoB}`, method: 'GET' },
        { caminho: `/api/produtos/${idProdutoB}`, method: 'PATCH', body: {} },
        { caminho: `/api/produtos/${idProdutoB}`, method: 'DELETE' },
        { caminho: '/api/upload/solicitar', method: 'POST', body: {} },
        { caminho: '/api/configuracoes', method: 'GET' },
        { caminho: '/api/configuracoes', method: 'PUT', body: {} },
      ];

      for (const rota of rotas) {
        const res = await requisitar(rota.caminho, {
          method: rota.method,
          body: rota.body,
        });
        expect(res.status, `Rota ${rota.method} ${rota.caminho} sem sessao deve retornar 401`).toBe(401);
      }
    });
  });

  // (h) Configurações da loja
  describe('(h) Configuracoes da loja e isolamento', () => {
    it('Salvar, recarregar e persistir por loja (lojas A e B independentes)', async () => {
      // Salva configuracoes na Loja A
      const resPutA = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLojaA,
        body: {
          corPrincipal: '#FF0055',
          layout: 'moderno',
          mensagemQueroEste: 'Mensagem customizada Loja A',
          mostrarPreco: false,
          mostrarDesconto: true,
          freteAtivo: true,
          freteTexto: 'Frete Gratis SP',
        },
      });
      expect(resPutA.status).toBe(200);

      // Salva configuracoes na Loja B
      const resPutB = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLojaB,
        body: {
          corPrincipal: '#00AA33',
          layout: 'minimalista',
          mensagemQueroEste: 'Mensagem customizada Loja B',
          mostrarPreco: true,
          mostrarDesconto: false,
          freteAtivo: false,
        },
      });
      expect(resPutB.status).toBe(200);

      // Recarrega configuracoes de A
      const resGetA = await requisitar('/api/configuracoes', {
        cookies: cookiesLojaA,
      });
      expect(resGetA.status).toBe(200);
      const dataA = await resGetA.json();
      expect(dataA.corPrincipal).toBe('#FF0055');
      expect(dataA.layout).toBe('moderno');
      expect(dataA.mensagemQueroEste).toBe('Mensagem customizada Loja A');
      expect(dataA.mostrarPreco).toBe(false);

      // Recarrega configuracoes de B e comprova isolamento
      const resGetB = await requisitar('/api/configuracoes', {
        cookies: cookiesLojaB,
      });
      expect(resGetB.status).toBe(200);
      const dataB = await resGetB.json();
      expect(dataB.corPrincipal).toBe('#00AA33');
      expect(dataB.layout).toBe('minimalista');
      expect(dataB.mensagemQueroEste).toBe('Mensagem customizada Loja B');
      expect(dataB.mostrarPreco).toBe(true);
    });

    it('Recusa cor invalida, layout inexistente e mensagem com 501 caracteres (422)', async () => {
      // Cor invalida
      const resCor = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLojaA,
        body: { corPrincipal: 'vermelho' },
      });
      expect(resCor.status).toBe(422);
      const dataCor = await resCor.json();
      expect(dataCor.erros?.corPrincipal).toBeTruthy();

      // Layout inexistente
      const resLayout = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLojaA,
        body: { layout: 'futurista' },
      });
      expect(resLayout.status).toBe(422);
      const dataLayout = await resLayout.json();
      expect(dataLayout.erros?.layout).toBeTruthy();

      // Mensagem com 501 caracteres
      const msg501 = 'a'.repeat(501);
      const resMsg = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLojaA,
        body: { mensagemQueroEste: msg501 },
      });
      expect(resMsg.status).toBe(422);
      const dataMsg = await resMsg.json();
      expect(dataMsg.erros?.mensagemQueroEste).toBeTruthy();
    });

    it('Logo SVG e recusado ao salvar configuracoes (422)', async () => {
      const res = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLojaA,
        body: {
          logoChave: `lojas/${idLojaA}/logo/logo.svg`,
        },
      });
      expect(res.status).toBe(422);
      const data = await res.json();
      expect(data.erros?.logoChave).toContain('SVG');
    });
  });

  // (i) montarMensagemQueroEste inclui sempre modelo e link
  describe('(i) montarMensagemQueroEste', () => {
    it('Inclui sempre modelo e link no texto gerado', () => {
      const modelo = 'Ray-Ban Aviator 3025';
      const link = 'https://oticaalfa.provotica.com.br/produtos/123';

      // 1. Sem template (usa padrao)
      const msgPadrao = montarMensagemQueroEste(modelo, link);
      expect(msgPadrao).toContain(modelo);
      expect(msgPadrao).toContain(link);

      // 2. Template personalizado com placeholders
      const templateComPlaceholders = 'Olá! Gostei muito de {modelo}. Veja aqui: {link}';
      const msgComPlaceholders = montarMensagemQueroEste(modelo, link, templateComPlaceholders);
      expect(msgComPlaceholders).toContain(modelo);
      expect(msgComPlaceholders).toContain(link);
      expect(msgComPlaceholders).not.toContain('{modelo}');
      expect(msgComPlaceholders).not.toContain('{link}');

      // 3. Template personalizado sem placeholders (deve anexar obrigatoriamente modelo e link)
      const templateSemPlaceholders = 'Olá ótica, quero comprar!';
      const msgSemPlaceholders = montarMensagemQueroEste(modelo, link, templateSemPlaceholders);
      expect(msgSemPlaceholders).toContain('Olá ótica, quero comprar!');
      expect(msgSemPlaceholders).toContain(`Modelo: ${modelo}`);
      expect(msgSemPlaceholders).toContain(`Link: ${link}`);
    });
  });
});
