import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { getSqlOwner, getSqlApp, closeAll } from '@provotica/db';
import net from 'node:net';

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

beforeAll(async () => {
  const jaAberta = await portaEstaAberta(PORT);
  if (jaAberta) {
    serverWasAlreadyRunning = true;
  } else {
    // Sobe o servidor Next.js na porta configurada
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
  // Limpeza de todos os registros criados durante a bateria de testes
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
    console.error('Erro durante a limpeza de teardown no banco:', err);
  } finally {
    await closeAll();
  }

  // Encerra o processo Next caso tenha sido iniciado por este teste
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

describe('Fase 1: Testes E2E Adversariais (Lupa2)', () => {
  const sufixoGeral = gerarSufixo();
  const slugA = `otica-lupa-a-${sufixoGeral}`;
  const slugB = `otica-lupa-b-${sufixoGeral}`;
  const emailA = `dono-a-${sufixoGeral}@provotica.teste`;
  const emailB = `dono-b-${sufixoGeral}@provotica.teste`;
  const nomeLojaA = `Otica Alfa ${sufixoGeral}`;
  const nomeLojaB = `Otica Beta ${sufixoGeral}`;
  const senhaValida = 'SenhaSegura123!';

  let cookiesUsuarioA = '';
  let idUsuarioA = '';
  let idLojaA = '';

  let cookiesUsuarioB = '';
  let idUsuarioB = '';
  let idLojaB = '';

  // (a) Cadastro completo cria usuario, loja com novo loja_id e loja abre em Host slug.localhost com o nome
  it('(a) cadastro completo cria usuario, loja com loja_id novo e abre no host da loja', async () => {
    createdSlugs.push(slugA);
    createdEmails.push(emailA);

    const resCadastro = await requisitar('/api/cadastro', {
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

    expect(resCadastro.status, 'Cadastro deve retornar sucesso 200 ou 201').toBeOneOf([200, 201]);
    cookiesUsuarioA = extrairCookies(resCadastro);

    // Consulta no banco para checagem rigorosa
    const sqlOwner = getSqlOwner();
    const usuarios = await sqlOwner`SELECT * FROM neon_auth."user" WHERE email = ${emailA}`;
    expect(usuarios.length, 'Usuario deve existir na tabela user').toBe(1);
    idUsuarioA = usuarios[0].id;
    createdUserIds.push(idUsuarioA);

    const lojas = await sqlOwner`SELECT * FROM lojas WHERE dono_user_id = ${idUsuarioA}`;
    expect(lojas.length, 'Loja deve existir para o usuario criado').toBe(1);
    idLojaA = lojas[0].id;
    createdLojaIds.push(idLojaA);
    expect(lojas[0].slug).toBe(slugA);
    expect(lojas[0].nome).toBe(nomeLojaA);
    expect(lojas[0].plano).toBe('essencial');

    // Abre a loja em slug.localhost e confirma conteudo
    const resSiteLoja = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resSiteLoja.status, 'Site da loja deve responder 200 no subdominio correto').toBe(200);
    const htmlSiteLoja = await resSiteLoja.text();
    expect(htmlSiteLoja, 'Site da loja deve conter o nome cadastrado').toContain(nomeLojaA);
  });

  // (b) Slug ocupado devolve erro
  it('(b) slug ocupado devolve erro tanto na api de consulta quanto no cadastro', async () => {
    // Consulta via GET /api/slug
    const resConsulta = await requisitar(`/api/slug?valor=${slugA}`);
    expect(resConsulta.status).toBe(200);
    const jsonConsulta = await resConsulta.json();
    expect(jsonConsulta.status, 'Slug ja cadastrado deve retornar status ocupado').toBe('ocupado');

    // Tentativa de cadastro com o mesmo slug deve falhar
    const resCadastroRepetido = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Outro Dono',
        nomeLoja: 'Outra Otica',
        email: `outro-${gerarSufixo()}@provotica.teste`,
        senha: senhaValida,
        whatsapp: '11999998888',
        slug: slugA,
        plano: 'essencial',
      },
    });
    expect(resCadastroRepetido.status, 'Cadastro com slug ocupado deve falhar').toBeGreaterThanOrEqual(400);
  });

  // (c) Slug reservado (www, app, admin, api, painel) devolve 'reservado'
  it('(c) slug reservado (www, app, admin, api, painel) devolve reservado', async () => {
    const reservados = ['www', 'app', 'admin', 'api', 'painel'];
    for (const slug of reservados) {
      const res = await requisitar(`/api/slug?valor=${slug}`);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.status, `Slug reservado '${slug}' deve retornar status reservado`).toBe('reservado');
    }
  });

  // (d) Slug ofensivo devolve 'ofensivo'
  it('(d) slug ofensivo devolve ofensivo', async () => {
    const ofensivos = ['put4', 'p-u-t-a', 'bosta', 'caralho', 'merda'];
    for (const slug of ofensivos) {
      const res = await requisitar(`/api/slug?valor=${slug}`);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.status, `Slug ofensivo '${slug}' deve retornar status ofensivo`).toBe('ofensivo');
    }
  });

  // (e) Formato invalido (maiuscula, acento, espaco, comeca com hifen, curto demais)
  it('(e) formato invalido (maiuscula, acento, espaco, comeca com hifen, curto demais)', async () => {
    const invalidos = [
      'OticaAlfa',
      'otica-são-jose',
      'otica alfa',
      '-oticalfa',
      'ot',
    ];
    for (const slug of invalidos) {
      const res = await requisitar(`/api/slug?valor=${encodeURIComponent(slug)}`);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.status, `Slug invalido '${slug}' deve retornar status invalido`).toBe('invalido');
    }
  });

  // (f) Troca de endereco: antigo deixa de abrir (404), novo abre, outra loja nao consegue pegar o antigo, a mesma loja consegue voltar, e depois de simular 30 dias outra loja consegue pegar
  it('(f) troca de endereco, bloqueio de 30 dias, reversao propria e expiracao', async () => {
    const novoSlugA = `otica-lupa-novo-${sufixoGeral}`;
    createdSlugs.push(novoSlugA);

    // Usuario A troca o slug da sua loja
    const resTroca = await requisitar('/api/endereco', {
      method: 'POST',
      cookies: cookiesUsuarioA,
      body: {
        slug: novoSlugA,
      },
    });
    expect(resTroca.status, 'Troca de slug com sessao valida deve retornar 200').toBe(200);

    // O antigo slug deixa de abrir na hora (retorna 404)
    const resAntigo = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resAntigo.status, 'Slug antigo deve retornar 404 imediatamente').toBe(404);

    // O novo slug abre e exibe a loja
    const resNovo = await requisitar('/', {
      host: `${novoSlugA}.localhost:${PORT}`,
    });
    expect(resNovo.status, 'Novo slug deve responder 200').toBe(200);
    const htmlNovo = await resNovo.text();
    expect(htmlNovo, 'Novo site deve manter os dados da loja').toContain(nomeLojaA);

    // Outra loja nao consegue pegar o slug antigo (deve retornar bloqueado)
    const resConsultaAntigo = await requisitar(`/api/slug?valor=${slugA}`);
    expect(resConsultaAntigo.status).toBe(200);
    const jsonConsultaAntigo = await resConsultaAntigo.json();
    expect(
      jsonConsultaAntigo.status,
      'Slug antigo deve estar bloqueado para terceiros',
    ).toBeOneOf(['bloqueado', 'ocupado']);

    // A propria loja A consegue voltar para o slug antigo
    const resVolta = await requisitar('/api/endereco', {
      method: 'POST',
      cookies: cookiesUsuarioA,
      body: {
        slug: slugA,
      },
    });
    expect(resVolta.status, 'Propria loja deve conseguir reassumir slug bloqueado').toBe(200);

    // O slug original volta a abrir
    const resOriginalDeVolta = await requisitar('/', {
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resOriginalDeVolta.status).toBe(200);

    // Agora movemos novamente para novoSlugA e simulamos o decurso dos 30 dias para slugA
    const resTroca2 = await requisitar('/api/endereco', {
      method: 'POST',
      cookies: cookiesUsuarioA,
      body: {
        slug: novoSlugA,
      },
    });
    expect(resTroca2.status).toBe(200);

    // Simula 30 dias no passado alterando liberado_em via sqlOwner
    const sqlOwner = getSqlOwner();
    await sqlOwner`
      UPDATE slugs_bloqueados
      SET liberado_em = now() - interval '1 day'
      WHERE slug = ${slugA}
    `;

    // Agora o slug antigo deve estar 'livre' para outra loja
    const resConsultaApos30Dias = await requisitar(`/api/slug?valor=${slugA}`);
    expect(resConsultaApos30Dias.status).toBe(200);
    const jsonApos30Dias = await resConsultaApos30Dias.json();
    expect(jsonApos30Dias.status, 'Slug com bloqueio expirado deve estar livre').toBe('livre');
  });

  // (g) Usuario A tenta usar a API de endereco e painel enviando loja_id/slug da loja B
  it('(g) usuario A tenta manipular loja B: sem sessao da 401 ou redirect; com sessao so acessa a propria loja', async () => {
    // 1. Cadastra o usuario B e a loja B
    createdSlugs.push(slugB);
    createdEmails.push(emailB);

    const resCadastroB = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Beta',
        nomeLoja: nomeLojaB,
        email: emailB,
        senha: senhaValida,
        whatsapp: '11988887777',
        slug: slugB,
        plano: 'profissional',
      },
    });
    expect(resCadastroB.status).toBeOneOf([200, 201]);
    cookiesUsuarioB = extrairCookies(resCadastroB);

    const sqlOwner = getSqlOwner();
    const usuariosB = await sqlOwner`SELECT * FROM neon_auth."user" WHERE email = ${emailB}`;
    idUsuarioB = usuariosB[0].id;
    createdUserIds.push(idUsuarioB);

    const lojasB = await sqlOwner`SELECT * FROM lojas WHERE dono_user_id = ${idUsuarioB}`;
    idLojaB = lojasB[0].id;
    createdLojaIds.push(idLojaB);

    // 2. Sem sessao: POST /api/endereco deve retornar 401 ou redirect
    const resSemSessao = await requisitar('/api/endereco', {
      method: 'POST',
      body: { slug: `hacked-${gerarSufixo()}` },
    });
    expect(
      resSemSessao.status,
      'Requisicao sem sessao deve ser negada com 401 ou redirecionamento',
    ).toBeOneOf([401, 302, 307]);

    // 3. Sem sessao: GET /painel deve redirecionar para /entrar
    const resPainelSemSessao = await requisitar('/painel', {
      method: 'GET',
    });
    expect(resPainelSemSessao.status).toBeOneOf([302, 307, 401]);
    if ([302, 307].includes(resPainelSemSessao.status)) {
      const location = resPainelSemSessao.headers.get('location') || '';
      expect(location, 'Redirecionamento deve apontar para login').toContain('/entrar');
    }

    // 4. Adversarial: Usuario A tenta alterar a loja B enviando loja_id ou lojaId de B
    const slugInvasor = `invasao-${gerarSufixo()}`;
    const resAtaque = await requisitar('/api/endereco', {
      method: 'POST',
      cookies: cookiesUsuarioA,
      body: {
        loja_id: idLojaB,
        lojaId: idLojaB,
        slug: slugInvasor,
      },
    });

    // Confere que a loja B no banco NAO foi afetada de forma alguma
    const lojasBConsulta = await sqlOwner`SELECT * FROM lojas WHERE id = ${idLojaB}`;
    expect(lojasBConsulta[0].slug, 'Loja B nao pode ter sido alterada pelo usuario A').toBe(slugB);

    // E no painel do usuario A, apenas a loja A deve ser exibida
    const resPainelA = await requisitar('/painel', {
      method: 'GET',
      cookies: cookiesUsuarioA,
    });
    expect(resPainelA.status).toBe(200);
    const htmlPainelA = await resPainelA.text();
    expect(htmlPainelA).not.toContain(nomeLojaB);
  });

  // (h) Cadastro com whatsapp vazio ou invalido falha e nao deixa usuario orfao no banco
  it('(h) cadastro com whatsapp vazio ou invalido falha e nao deixa usuario orfao no banco', async () => {
    const emailInvalido = `orfao-${gerarSufixo()}@provotica.teste`;
    const slugInvalido = `otica-orfao-${gerarSufixo()}`;

    const resFalhaWhatsapp = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Teste Sem Whatsapp',
        nomeLoja: 'Otica Sem Zap',
        email: emailInvalido,
        senha: senhaValida,
        whatsapp: '123', // whatsapp invalido
        slug: slugInvalido,
        plano: 'essencial',
      },
    });

    expect(resFalhaWhatsapp.status, 'Cadastro com whatsapp invalido deve falhar').toBeGreaterThanOrEqual(400);

    // O usuario nao pode ter ficado gravado no banco de dados (rollback/remocao)
    const sqlOwner = getSqlOwner();
    const usuarios = await sqlOwner`SELECT * FROM neon_auth."user" WHERE email = ${emailInvalido}`;
    expect(usuarios.length, 'Usuario orfao nao pode permanecer na tabela user').toBe(0);

    const lojas = await sqlOwner`SELECT * FROM lojas WHERE slug = ${slugInvalido}`;
    expect(lojas.length, 'Nenhuma loja deve ser criada').toBe(0);
  });

  // (i) Senha curta falha
  it('(i) cadastro com senha curta falha e rejeita antes de criar usuario', async () => {
    const emailSenhaCurta = `senhacurta-${gerarSufixo()}@provotica.teste`;
    const slugSenhaCurta = `otica-curta-${gerarSufixo()}`;

    const resSenhaCurta = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Teste Senha Curta',
        nomeLoja: 'Otica Senha Curta',
        email: emailSenhaCurta,
        senha: '123', // menos de 8 caracteres
        whatsapp: '11987654321',
        slug: slugSenhaCurta,
        plano: 'essencial',
      },
    });

    expect(resSenhaCurta.status, 'Cadastro com senha curta deve falhar').toBeGreaterThanOrEqual(400);

    const sqlOwner = getSqlOwner();
    const usuarios = await sqlOwner`SELECT * FROM neon_auth."user" WHERE email = ${emailSenhaCurta}`;
    expect(usuarios.length, 'Usuario nao pode existir no banco apos senha curta').toBe(0);
  });
});
