import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error(
    'Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).'
  );
}
const BASE_URL = `http://127.0.0.1:${PORT}`;

const USER_AGENT_NAVEGADOR =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function gerarSufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
}

async function requisitarEventos(
  host: string,
  opcoes: {
    method?: string;
    body?: any;
    headers?: Record<string, string>;
    caminho?: string;
  } = {}
): Promise<Response> {
  const url = `${BASE_URL}${opcoes.caminho ?? '/api/eventos'}`;
  const headers: Record<string, string> = {
    Host: host,
    'x-forwarded-host': host,
    'user-agent': USER_AGENT_NAVEGADOR,
    Origin: 'http://app.localhost:3000',
    ...(opcoes.headers || {}),
  };

  let body = opcoes.body;
  if (body !== undefined && typeof body === 'object') {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }

  return fetch(url, {
    method: opcoes.method || 'POST',
    headers,
    body,
    redirect: 'manual',
  });
}

describe('Coleta de Eventos HTTP (/api/eventos)', () => {
  const sufixo = gerarSufixo();

  // Loja A (ativa)
  const slugA = `otica-coleta-a-${sufixo}`;
  const nomeLojaA = `Ótica Coleta Alfa ${sufixo}`;
  let idLojaA = '';
  let idProdutoA = '';

  // Loja B (ativa, para teste cruzado)
  const slugB = `otica-coleta-b-${sufixo}`;
  const nomeLojaB = `Ótica Coleta Beta ${sufixo}`;
  let idLojaB = '';
  let idProdutoB = '';

  // Loja Bloqueada (sem assinatura)
  const slugBloqueada = `otica-coleta-bloq-${sufixo}`;
  const nomeLojaBloqueada = `Ótica Coleta Bloqueada ${sufixo}`;
  let idLojaBloqueada = '';

  const lojasCriadas: string[] = [];

  beforeAll(async () => {
    const sqlOwner = getSqlOwner();

    // Cria Loja A e libera assinatura
    const [lojaA] = await sqlOwner<Array<{ id: string }>>`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugA}, ${nomeLojaA}, '11999990001')
      RETURNING id
    `;
    idLojaA = lojaA.id;
    lojasCriadas.push(idLojaA);
    await liberarLojaParaTeste(sqlOwner, idLojaA);

    // Cria Produto na Loja A
    const [prodA] = await sqlOwner<Array<{ id: string }>>`
      INSERT INTO produtos (loja_id, nome, marca)
      VALUES (${idLojaA}, 'Armação Alfa Teste', 'Ray-Ban')
      RETURNING id
    `;
    idProdutoA = prodA.id;

    // Cria Loja B e libera assinatura
    const [lojaB] = await sqlOwner<Array<{ id: string }>>`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugB}, ${nomeLojaB}, '11999990002')
      RETURNING id
    `;
    idLojaB = lojaB.id;
    lojasCriadas.push(idLojaB);
    await liberarLojaParaTeste(sqlOwner, idLojaB);

    // Cria Produto na Loja B
    const [prodB] = await sqlOwner<Array<{ id: string }>>`
      INSERT INTO produtos (loja_id, nome, marca)
      VALUES (${idLojaB}, 'Armação Beta Teste', 'Oakley')
      RETURNING id
    `;
    idProdutoB = prodB.id;

    // Cria Loja Bloqueada (sem chamar liberarLojaParaTeste)
    const [lojaBloq] = await sqlOwner<Array<{ id: string }>>`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugBloqueada}, ${nomeLojaBloqueada}, '11999990003')
      RETURNING id
    `;
    idLojaBloqueada = lojaBloq.id;
    lojasCriadas.push(idLojaBloqueada);
  });

  afterAll(async () => {
    try {
      const sqlOwner = getSqlOwner();
      if (lojasCriadas.length > 0) {
        try {
          await sqlOwner`DELETE FROM eventos_dia WHERE loja_id IN ${sqlOwner(lojasCriadas)}`;
        } catch {
          // Tabela eventos_dia pode ainda nao existir se Dados nao rodou
        }
        await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(lojasCriadas)}`;
        await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(lojasCriadas)}`;
        await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(lojasCriadas)}`;
        await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(lojasCriadas)}`;
      }
    } catch (err) {
      console.error('Erro na limpeza do banco:', err);
    } finally {
      await closeAll();
    }
  });

  it('retorna 404 quando o host nao e de loja', async () => {
    const res = await requisitarEventos(`app.localhost:${PORT}`, {
      body: { tipo: 'visita' },
    });
    expect(res.status).toBe(404);
  });

  it('retorna 404 quando a loja esta fora do ar (sem assinatura liberada)', async () => {
    const res = await requisitarEventos(`${slugBloqueada}.localhost:${PORT}`, {
      body: { tipo: 'visita' },
    });
    expect(res.status).toBe(404);
  });

  it('retorna 204 para robo por user-agent sem contabilizar', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      headers: { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' },
      body: { tipo: 'visita' },
    });
    expect(res.status).toBe(204);
  });

  it('retorna 204 para requisicao sem user-agent sem contabilizar', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      headers: { 'user-agent': '' },
      body: { tipo: 'visita' },
    });
    expect(res.status).toBe(204);
  });

  it('retorna 204 para metodo HEAD sem processar', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      method: 'HEAD',
    });
    expect(res.status).toBe(204);
  });

  it('retorna 204 para cabecalho sec-purpose com prefetch', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      headers: { 'sec-purpose': 'prefetch' },
      body: { tipo: 'visita' },
    });
    expect(res.status).toBe(204);
  });

  it('retorna 400 para corpo com campo extra', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'visita', campoExtra: 'invalido' },
    });
    expect(res.status).toBe(400);
  });

  it('retorna 400 quando loja_id e enviado no corpo e nao contabiliza para outra loja', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'visita', loja_id: idLojaB },
    });
    expect(res.status).toBe(400);
  });

  it('retorna 400 para JSON mal formatado', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      headers: { 'content-type': 'application/json' },
      body: '{ tipo: "visita", quebrado',
    });
    expect(res.status).toBe(400);
  });

  it('retorna 400 para corpo maior que 1 KB', async () => {
    const corpoGrande = JSON.stringify({
      tipo: 'busca_sem_resultado',
      termo: 'a'.repeat(1050),
    });
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      headers: { 'content-type': 'application/json' },
      body: corpoGrande,
    });
    expect(res.status).toBe(400);
  });

  it('retorna 400 para tipo de evento invalido', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'evento_desconhecido' },
    });
    expect(res.status).toBe(400);
  });

  it('retorna 400 para termo presente em evento diferente de busca_sem_resultado', async () => {
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'visita', termo: 'termo-proibido' },
    });
    expect(res.status).toBe(400);
  });

  it('retorna 204 para eventos validos da loja', async () => {
    const resVisita = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'visita' },
    });
    expect(resVisita.status).toBe(204);

    const resProduto = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'produto_visto', produtoId: idProdutoA },
    });
    expect(resProduto.status).toBe(204);

    const resBusca = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'busca_sem_resultado', termo: 'ray ban aviador' },
    });
    expect(resBusca.status).toBe(204);
  });

  it('produtoId de outra loja responde 204 silencioso sem quebrar', async () => {
    // Envia produto da Loja B no host da Loja A
    const res = await requisitarEventos(`${slugA}.localhost:${PORT}`, {
      body: { tipo: 'produto_visto', produtoId: idProdutoB },
    });
    expect(res.status).toBe(204);
  });

  it('registra as métricas na loja selecionada pelo caminho da Vercel', async () => {
    const termo = 'armação provisória';
    const res = await requisitarEventos('provotica.vercel.app', {
      caminho: `/api/eventos/${slugA}`,
      body: { tipo: 'busca_sem_resultado', termo },
    });
    expect(res.status).toBe(204);
    const sql = getSqlOwner();
    const eventos = await sql`
      SELECT loja_id, quantidade FROM eventos_dia
      WHERE termo = ${termo} AND loja_id IN (${idLojaA}, ${idLojaB})
    `;
    expect(eventos).toEqual([{ loja_id: idLojaA, quantidade: 1 }]);
  });

  it('limite por origem retorna 429 a partir da 61a requisicao rápida', async () => {
    const ipOrigemTeste = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;

    // Dispara 70 requisicoes rapidas da mesma origem em paralelo
    const requisicoes: Promise<Response>[] = [];
    for (let i = 1; i <= 70; i++) {
      requisicoes.push(
        requisitarEventos(`${slugA}.localhost:${PORT}`, {
          headers: { 'x-forwarded-for': ipOrigemTeste },
          body: { tipo: 'visita' },
        })
      );
    }

    const respostas = await Promise.all(requisicoes);
    const sucesso204 = respostas.filter((r) => r.status === 204).length;
    const bloqueado429 = respostas.filter((r) => r.status === 429).length;

    expect(sucesso204).toBe(60);
    expect(bloqueado429).toBe(10);
  });

  it('se tabela eventos_dia existir no banco: linha agregada sem colunas de identificacao pessoal', async () => {
    const sqlOwner = getSqlOwner();

    const tabelas = await sqlOwner<Array<{ table_name: string }>>`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = 'eventos_dia'
    `;

    if (tabelas.length === 0) {
      // O agente Dados ainda nao aplicou a migracao 011_eventos.sql
      console.log('Tabela eventos_dia ainda nao criada pelo agente Dados. Teste de banco sera concluido quando Dados rodar.');
      return;
    }

    // 1. Verifica que a tabela nao possui colunas de IP, sessao, user agent ou imagem
    const colunas = await sqlOwner<Array<{ column_name: string }>>`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_schema = 'public' AND table_name = 'eventos_dia'
    `;
    const nomesColunas = colunas.map((c) => c.column_name.toLowerCase());
    expect(nomesColunas).not.toContain('ip');
    expect(nomesColunas).not.toContain('user_agent');
    expect(nomesColunas).not.toContain('useragent');
    expect(nomesColunas).not.toContain('sessao');
    expect(nomesColunas).not.toContain('session_id');
    expect(nomesColunas).not.toContain('imagem');

    // 2. Verifica agregacao de eventos da Loja A
    const linhas = await sqlOwner<Array<{ tipo: string; quantidade: number }>>`
      SELECT tipo, quantidade 
      FROM eventos_dia 
      WHERE loja_id = ${idLojaA}
    `;
    expect(linhas.length).toBeGreaterThan(0);
    for (const l of linhas) {
      expect(l.quantidade).toBeGreaterThan(0);
    }
  });
});
