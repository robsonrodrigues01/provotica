import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import crypto from 'node:crypto';
import { getSqlOwner, getSqlApp, withLoja, closeAll } from '@provotica/db';
import { definirRelogioTeste, limparRelogioTeste } from './helpers/servidor';

// Porta do servidor de teste unificado (subido pelo globalSetup)
const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error('Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).');
}

const BASE_URL = `http://127.0.0.1:${PORT}`;
const WEBHOOK_SECRET_TESTE = process.env.ABACATEPAY_WEBHOOK_SECRET || 'segredo-de-teste';
const CRON_SECRET_TESTE = process.env.CRON_SECRET || 'cron-de-teste';

// Chave publica estatica oficial da AbacatePay utilizada para assinar os webhooks em HMAC-SHA256
const ABACATEPAY_PUBLIC_KEY =
  't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';

// Entidades criadas para limpeza completa ao final
const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];
const createdWebhookIds: string[] = [];

function gerarSufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
}

// Utilitario para assinar corpo cru em HMAC-SHA256 (Base64)
function gerarAssinaturaWebhook(corpoCru: string, chave = ABACATEPAY_PUBLIC_KEY): string {
  return crypto.createHmac('sha256', chave).update(corpoCru, 'utf-8').digest('base64');
}

let gatewaySimuladoInstancia: any = null;

async function obterGatewaySimulado() {
  if (gatewaySimuladoInstancia) return gatewaySimuladoInstancia;
  try {
    const billingMod = await import('@provotica/billing');
    if (billingMod.GatewaySimulado) {
      gatewaySimuladoInstancia = new billingMod.GatewaySimulado({
        webhookSecret: WEBHOOK_SECRET_TESTE,
        chavePublica: ABACATEPAY_PUBLIC_KEY,
      });
    }
  } catch {}
  return gatewaySimuladoInstancia;
}

async function emitirWebhookAssinado(tipo: string, dados: any, idEvento?: string): Promise<{
  id: string;
  corpoCru: string;
  headers: Record<string, string>;
  query: string;
}> {
  const gw = await obterGatewaySimulado();
  if (gw && typeof gw.emitirEvento === 'function') {
    try {
      const emitido = gw.emitirEvento(tipo, { ...dados, id: idEvento });
      if (emitido && emitido.corpoCru) {
        const id = idEvento || emitido.id || (JSON.parse(emitido.corpoCru).id);
        return {
          id,
          corpoCru: emitido.corpoCru,
          headers: emitido.headers || {
            'x-webhook-signature': gerarAssinaturaWebhook(emitido.corpoCru),
            'content-type': 'application/json',
          },
          query: emitido.query || `webhookSecret=${WEBHOOK_SECRET_TESTE}`,
        };
      }
    } catch {}
  }

  const id = idEvento || `log_${gerarSufixo()}`;
  const payload = {
    id,
    event: tipo,
    apiVersion: 2,
    devMode: true,
    data: dados,
  };
  const corpoCru = JSON.stringify(payload);
  const signature = gerarAssinaturaWebhook(corpoCru);
  return {
    id,
    corpoCru,
    headers: {
      'x-webhook-signature': signature,
      'content-type': 'application/json',
    },
    query: `webhookSecret=${WEBHOOK_SECRET_TESTE}`,
  };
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
    Origin: 'http://app.localhost:3000',
    ...(opcoes.headers || {}),
  };

  if (opcoes.cookies) {
    headers['cookie'] = opcoes.cookies;
  }

  let body = opcoes.body;
  if (body && typeof body === 'object' && !(body instanceof Buffer) && !(body instanceof URLSearchParams)) {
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
  limparRelogioTeste();

  try {
    const sqlOwner = getSqlOwner();

    if (createdLojaIds.length > 0) {
      try { await sqlOwner`DELETE FROM creditos_movimentos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM reembolso_pedidos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM avisos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM emails_saida WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM cobrancas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM produto_fotos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(createdLojaIds)}`; } catch {}
    }

    if (createdWebhookIds.length > 0) {
      try { await sqlOwner`DELETE FROM webhook_eventos WHERE id IN ${sqlOwner(createdWebhookIds)}`; } catch {}
    }

    if (createdSlugs.length > 0) {
      try { await sqlOwner`DELETE FROM slugs_bloqueados WHERE slug IN ${sqlOwner(createdSlugs)}`; } catch {}
      try { await sqlOwner`DELETE FROM lojas WHERE slug IN ${sqlOwner(createdSlugs)}`; } catch {}
    }

    if (createdUserIds.length > 0) {
      try { await sqlOwner`DELETE FROM neon_auth.session WHERE "userId" IN ${sqlOwner(createdUserIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM neon_auth.account WHERE "userId" IN ${sqlOwner(createdUserIds)}`; } catch {}
      try { await sqlOwner`DELETE FROM neon_auth."user" WHERE id IN ${sqlOwner(createdUserIds)}`; } catch {}
    }

    if (createdEmails.length > 0) {
      try { await sqlOwner`DELETE FROM neon_auth."user" WHERE email IN ${sqlOwner(createdEmails)}`; } catch {}
    }
  } catch (err) {
    console.error('Erro durante teardown no banco:', err);
  } finally {
    await closeAll();
  }
}, 30000);

describe('Fase 5: Testes HTTP Adversariais de Cobranca (Lupa6)', () => {
  const sufixo = gerarSufixo();
  const slugA = `otica-bill-a-${sufixo}`;
  const slugB = `otica-bill-b-${sufixo}`;
  const emailA = `dono-bill-a-${sufixo}@example.com`;
  const emailB = `dono-bill-b-${sufixo}@example.com`;
  const nomeLojaA = `Ótica Faturamento Alfa ${sufixo}`;
  const nomeLojaB = `Ótica Faturamento Beta ${sufixo}`;
  const senhaValida = 'SenhaForte123!';

  let cookiesLojaA = '';
  let idLojaA = '';
  let idUserA = '';

  let cookiesLojaB = '';
  let idLojaB = '';
  let idUserB = '';

  let idCobrancaPlanoA = '';
  let idGatewayAssinaturaA = `sub_${gerarSufixo()}`;

  it('Setup: cadastra Loja A e Loja B via /api/cadastro obtendo sessoes reais', async () => {
    createdSlugs.push(slugA, slugB);
    createdEmails.push(emailA, emailB);

    // Cadastra Loja A
    const resA = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Alfa Cobranca',
        nomeLoja: nomeLojaA,
        email: emailA,
        senha: senhaValida,
        whatsapp: '11999990001',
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
        nome: 'Dono Beta Cobranca',
        nomeLoja: nomeLojaB,
        email: emailB,
        senha: senhaValida,
        whatsapp: '11999990002',
        slug: slugB,
        plano: 'profissional',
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

  it('Rotas /api/billing/* exigem sessao (sem cookie => 401)', async () => {
    const rotas = [
      { path: '/api/billing/estado', method: 'GET' },
      { path: '/api/billing/contratar', method: 'POST', body: { planoId: 'essencial', forma: 'pix' } },
      { path: '/api/billing/pack', method: 'POST', body: { quantidade: 10, forma: 'pix' } },
      { path: '/api/billing/cancelar', method: 'POST', body: {} },
      { path: '/api/billing/reativar', method: 'POST', body: {} },
      { path: '/api/billing/trocar-plano', method: 'POST', body: { planoId: 'profissional' } },
      { path: '/api/billing/reembolso', method: 'POST', body: { motivo: 'Teste sem autenticacao' } },
    ];

    for (const r of rotas) {
      const res = await requisitar(r.path, {
        method: r.method,
        body: r.body,
      });
      expect(res.status, `Rota ${r.method} ${r.path} deveria retornar 401 sem sessao`).toBe(401);
    }
  });

  it('Nenhuma rota de billing aceita loja_id do corpo: operacoes usam apenas a loja da sessao', async () => {
    // Loja B tenta chamar /api/billing/contratar ou trocar-plano passando lojaId/loja_id da Loja A
    const res = await requisitar('/api/billing/contratar', {
      method: 'POST',
      cookies: cookiesLojaB,
      body: {
        lojaId: idLojaA,
        loja_id: idLojaA,
        planoId: 'essencial',
        forma: 'pix',
      },
    });
    if (![200, 201].includes(res.status)) {
      console.error('CONTRATAR RES:', res.status, await res.text());
    }
    // A operacao pode suceder para a Loja B, mas NUNCA afeta a Loja A
    expect(res.status).toBeOneOf([200, 201]);

    const sqlOwner = getSqlOwner();
    const assA = await sqlOwner`SELECT * FROM assinaturas WHERE loja_id = ${idLojaA}`;
    // A assinatura da Loja A nao pode ter sido alterada pelo payload da Loja B
    if (assA.length > 0) {
      expect(assA[0].loja_id).toBe(idLojaA);
      expect(assA[0].status).not.toBe('ativa');
    }
  });

  it('Rota /api/cron/billing exige Bearer CRON_SECRET (sem Bearer => 401, Bearer invalido => 401, Bearer correto => 200 com contagens)', async () => {
    // 1. Sem Authorization header
    const resSemAuth = await requisitar('/api/cron/billing', { method: 'GET' });
    expect(resSemAuth.status).toBe(401);

    // 2. Com Bearer invalido
    const resBearerInvalido = await requisitar('/api/cron/billing', {
      method: 'GET',
      headers: { Authorization: 'Bearer token-totalmente-errado' },
    });
    expect(resBearerInvalido.status).toBe(401);

    // 3. Com Bearer correto
    const resOk = await requisitar('/api/cron/billing', {
      method: 'GET',
      headers: { Authorization: `Bearer ${CRON_SECRET_TESTE}` },
    });
    expect(resOk.status).toBe(200);
    const dados = await resOk.json();
    expect(typeof dados).toBe('object');
    // Devolve contagens em JSON das tarefas executadas
    expect(dados).toBeDefined();
  });

  it('Antes do pagamento: loja recem-cadastrada tem status aguardando_pagamento, painel bloqueado para contratar e catalogo indisponivel', async () => {
    // 1. Consulta estado da Loja A
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    expect(resEstado.status).toBe(200);
    const estado = await resEstado.json();
    expect(estado.status).toBe('aguardando_pagamento');
    expect(estado.acesso).toBe('aguardando_pagamento');
    expect(estado.saldo.total).toBe(0);

    // 2. Acesso ao painel administrativo redireciona para /painel/contratar
    const resPainel = await requisitar('/painel', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    expect(resPainel.status).toBeOneOf([302, 307]);
    const redirectUrl = resPainel.headers.get('location') || '';
    expect(redirectUrl).toContain('/painel/contratar');

    // 3. Catalogo publico mostra pagina "Loja indisponivel"
    const resCat = await requisitar('/', {
      method: 'GET',
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCat.status).toBe(200);
    const htmlCat = await resCat.text();
    expect(htmlCat).toContain('Esta loja está temporariamente indisponível.');
  });

  it('Loja A contrata plano essencial via Pix gerando cobranca pendente', async () => {
    const res = await requisitar('/api/billing/contratar', {
      method: 'POST',
      cookies: cookiesLojaA,
      body: {
        planoId: 'essencial',
        forma: 'pix',
      },
    });
    expect(res.status).toBeOneOf([200, 201]);
    const dados = await res.json();
    expect(dados.tipo).toBe('pix');
    expect(dados.cobranca).toBeDefined();
    expect(dados.cobranca.brCode).toBeTruthy();
    idCobrancaPlanoA = dados.cobranca.id || dados.cobranca.cobrancaId;
    expect(idCobrancaPlanoA).toBeTruthy();
  });

  it('Webhook /api/webhooks/abacatepay rejeita com 401 requisicoes sem segredo ou com assinatura HMAC invalida, sem alterar nada no banco', async () => {
    const sqlOwner = getSqlOwner();
    const payloadValido = {
      id: `log_teste_invalido_${gerarSufixo()}`,
      event: 'subscription.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        subscriptionId: idGatewayAssinaturaA,
        metadata: { lojaId: idLojaA },
      },
    };
    const corpoCru = JSON.stringify(payloadValido);

    // 1. Sem query webhookSecret
    const res1 = await requisitar('/api/webhooks/abacatepay', {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': gerarAssinaturaWebhook(corpoCru),
        'content-type': 'application/json',
      },
    });
    expect(res1.status).toBe(401);

    // 2. Com query webhookSecret errada
    const res2 = await requisitar('/api/webhooks/abacatepay?webhookSecret=segredo-errado', {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': gerarAssinaturaWebhook(corpoCru),
        'content-type': 'application/json',
      },
    });
    expect(res2.status).toBe(401);

    // 3. Com webhookSecret correto mas sem header X-Webhook-Signature
    const res3 = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: { 'content-type': 'application/json' },
    });
    expect(res3.status).toBe(401);

    // 4. Com header X-Webhook-Signature adulterado
    const res4 = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': 'assinatura_completamente_falsa',
        'content-type': 'application/json',
      },
    });
    expect(res4.status).toBe(401);

    // Confere que o status da assinatura de Loja A continua aguardando_pagamento
    const ass = await sqlOwner`SELECT status FROM assinaturas WHERE loja_id = ${idLojaA}`;
    expect(ass[0].status).toBe('aguardando_pagamento');
  });

  it('Webhook valido de pagamento libera painel e entrega os creditos do plano (essencial = 20 creditos)', async () => {
    const idEvento = `log_pagamento_plano_${gerarSufixo()}`;
    createdWebhookIds.push(idEvento);

    // Simula evento de webhook de pagamento do Pix da primeira cobranca (ou subscription.completed)
    const payload = {
      id: idEvento,
      event: 'subscription.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: idGatewayAssinaturaA,
        subscriptionId: idGatewayAssinaturaA,
        status: 'ACTIVE',
        metadata: {
          lojaId: idLojaA,
          cobrancaId: idCobrancaPlanoA,
        },
      },
    };
    const corpoCru = JSON.stringify(payload);
    const signature = gerarAssinaturaWebhook(corpoCru);

    const resWebhook = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': signature,
        'content-type': 'application/json',
      },
    });
    expect(resWebhook.status).toBe(200);

    // 1. Confere estado via API: status ativa, acesso liberado, 20 creditos inclusos
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    expect(resEstado.status).toBe(200);
    const estado = await resEstado.json();
    expect(estado.status).toBe('ativa');
    expect(estado.acesso).toBe('liberado');
    expect(estado.saldo.plano).toBe(20);
    expect(estado.saldo.pack).toBe(0);
    expect(estado.saldo.total).toBe(20);

    // 2. Painel agora responde normalmente (status 200, sem redirecionar para contratar)
    const resPainel = await requisitar('/painel', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    expect(resPainel.status).toBe(200);

    // 3. Catalogo publico agora esta no ar
    const resCat = await requisitar('/', {
      method: 'GET',
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCat.status).toBe(200);
    const htmlCat = await resCat.text();
    expect(htmlCat).not.toContain('Esta loja está temporariamente indisponível.');
  });

  it('Idempotencia: o MESMO webhook repetido 3 vezes nao duplica creditos nem da erro', async () => {
    const idEvento = createdWebhookIds[createdWebhookIds.length - 1];
    const payload = {
      id: idEvento,
      event: 'subscription.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: idGatewayAssinaturaA,
        subscriptionId: idGatewayAssinaturaA,
        status: 'ACTIVE',
        metadata: {
          lojaId: idLojaA,
          cobrancaId: idCobrancaPlanoA,
        },
      },
    };
    const corpoCru = JSON.stringify(payload);
    const signature = gerarAssinaturaWebhook(corpoCru);

    // Envia o mesmo webhook mais 2 vezes
    for (let i = 1; i <= 2; i++) {
      const res = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
        method: 'POST',
        body: corpoCru,
        headers: {
          'x-webhook-signature': signature,
          'content-type': 'application/json',
        },
      });
      expect(res.status).toBe(200);
    }

    // Saldo permanece 20
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado = await resEstado.json();
    expect(estado.saldo.plano).toBe(20);
    expect(estado.saldo.total).toBe(20);

    // Confere no banco que ha apenas 1 movimento de inclusao de plano
    const sqlOwner = getSqlOwner();
    const movs = await sqlOwner`
      SELECT COUNT(*)::int AS total FROM creditos_movimentos 
      WHERE loja_id = ${idLojaA} AND tipo = 'inclusao_plano'
    `;
    expect(movs[0].total).toBe(1);
  });

  it('Renovacao da assinatura NAO entrega novos creditos', async () => {
    const idEventoRenovacao = `log_renovacao_${gerarSufixo()}`;
    createdWebhookIds.push(idEventoRenovacao);

    const payload = {
      id: idEventoRenovacao,
      event: 'subscription.renewed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: idGatewayAssinaturaA,
        subscriptionId: idGatewayAssinaturaA,
        status: 'ACTIVE',
        metadata: { lojaId: idLojaA },
      },
    };
    const corpoCru = JSON.stringify(payload);
    const signature = gerarAssinaturaWebhook(corpoCru);

    const res = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': signature,
        'content-type': 'application/json',
      },
    });
    expect(res.status).toBe(200);

    // Confere que saldo nao aumentou
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado = await resEstado.json();
    expect(estado.saldo.plano).toBe(20);
    expect(estado.saldo.total).toBe(20);
  });

  it('Pack por Pix soma creditos uma vez e webhook repetido nao soma de novo', async () => {
    // 1. Solicita compra de pack de 10 creditos
    const resPack = await requisitar('/api/billing/pack', {
      method: 'POST',
      cookies: cookiesLojaA,
      body: {
        quantidade: 10,
        forma: 'pix',
      },
    });
    expect(resPack.status).toBeOneOf([200, 201]);
    const dadosPack = await resPack.json();
    const cobrancaIdPack = dadosPack.cobranca?.id || dadosPack.id || dadosPack.cobrancaId;
    expect(cobrancaIdPack).toBeTruthy();

    // 2. Dispara webhook de pagamento do Pix do pack
    const idEventoPack = `log_pack_${gerarSufixo()}`;
    createdWebhookIds.push(idEventoPack);

    const payloadPack = {
      id: idEventoPack,
      event: 'transparent.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: cobrancaIdPack,
        status: 'PAID',
        metadata: {
          lojaId: idLojaA,
          cobrancaId: cobrancaIdPack,
          tipo: 'pack',
          quantidade: 10,
        },
      },
    };
    const corpoCru = JSON.stringify(payloadPack);
    const signature = gerarAssinaturaWebhook(corpoCru);

    const resWebPack = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': signature,
        'content-type': 'application/json',
      },
    });
    expect(resWebPack.status).toBe(200);

    // Saldo agora: 20 plano + 10 pack = 30 total
    const resEstado1 = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado1 = await resEstado1.json();
    expect(estado1.saldo.plano).toBe(20);
    expect(estado1.saldo.pack).toBe(10);
    expect(estado1.saldo.total).toBe(30);

    // 3. Repete o MESMO webhook do pack mais 2 vezes
    for (let i = 0; i < 2; i++) {
      const resRepetido = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
        method: 'POST',
        body: corpoCru,
        headers: {
          'x-webhook-signature': signature,
          'content-type': 'application/json',
        },
      });
      expect(resRepetido.status).toBe(200);
    }

    // Saldo permanece estritamente 10 de pack e 30 total
    const resEstado2 = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado2 = await resEstado2.json();
    expect(estado2.saldo.pack).toBe(10);
    expect(estado2.saldo.total).toBe(30);
  });

  it('Atraso por cancelamento com max_payment_retries_exceeded bloqueia o painel (redireciona para plano-e-cobranca) e catalogo segue no ar', async () => {
    const idEventoAtraso = `log_atraso_${gerarSufixo()}`;
    createdWebhookIds.push(idEventoAtraso);

    const payload = {
      id: idEventoAtraso,
      event: 'subscription.cancelled',
      apiVersion: 2,
      devMode: true,
      data: {
        id: idGatewayAssinaturaA,
        subscriptionId: idGatewayAssinaturaA,
        status: 'CANCELLED',
        cancelledDueTo: 'max_payment_retries_exceeded',
        metadata: { lojaId: idLojaA },
      },
    };
    const corpoCru = JSON.stringify(payload);
    const signature = gerarAssinaturaWebhook(corpoCru);

    const res = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': signature,
        'content-type': 'application/json',
      },
    });
    expect(res.status).toBe(200);

    // Estado agora: em_atraso, painel_bloqueado
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado = await resEstado.json();
    expect(estado.status).toBe('em_atraso');
    expect(estado.acesso).toBe('painel_bloqueado');

    // Painel redireciona para /painel/plano-e-cobranca
    const resPainel = await requisitar('/painel', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    expect(resPainel.status).toBeOneOf([302, 307]);
    const location = resPainel.headers.get('location') || '';
    expect(location).toContain('/painel/plano-e-cobranca');

    // Catalogo continua no ar (pois esta dentro dos 3 dias uteis de tolerancia)
    const resCat = await requisitar('/', {
      method: 'GET',
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCat.status).toBe(200);
    const htmlCat = await resCat.text();
    expect(htmlCat).not.toContain('Esta loja está temporariamente indisponível.');
  });

  it('Avanco do relogio alem dos 3 dias uteis de tolerancia tira a loja do ar (Loja indisponivel) e pagamento restaura', async () => {
    // Avanca o relogio para 10 dias a frente (atravessando fim de semana e feriados)
    const agoraAvancado = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    definirRelogioTeste(agoraAvancado);

    // Dispara a rotina cron com relogio avancado para processar os atrasos
    await requisitar('/api/cron/billing', {
      method: 'GET',
      headers: { Authorization: `Bearer ${CRON_SECRET_TESTE}` },
    });

    // Agora o acesso deve ser fora_do_ar
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado = await resEstado.json();
    expect(estado.acesso).toBe('fora_do_ar');

    // Catalogo publico agora mostra a mensagem "Loja indisponivel"
    const resCat = await requisitar('/', {
      method: 'GET',
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCat.status).toBe(200);
    const htmlCat = await resCat.text();
    expect(htmlCat).toContain('Esta loja está temporariamente indisponível.');

    // Restaura: simula pagamento de quitacao via webhook
    const idEventoRestaura = `log_restaura_${gerarSufixo()}`;
    createdWebhookIds.push(idEventoRestaura);

    const payloadRestaura = {
      id: idEventoRestaura,
      event: 'subscription.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: idGatewayAssinaturaA,
        subscriptionId: idGatewayAssinaturaA,
        status: 'ACTIVE',
        metadata: { lojaId: idLojaA },
      },
    };
    const corpoCru = JSON.stringify(payloadRestaura);
    const signature = gerarAssinaturaWebhook(corpoCru);

    const resWeb = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCru,
      headers: {
        'x-webhook-signature': signature,
        'content-type': 'application/json',
      },
    });
    expect(resWeb.status).toBe(200);

    // Limpa relogio de teste
    limparRelogioTeste();

    // Apos pagamento, catalogo volta ao ar
    const resCatRestaurado = await requisitar('/', {
      method: 'GET',
      host: `${slugA}.localhost:${PORT}`,
    });
    expect(resCatRestaurado.status).toBe(200);
    const htmlRestaurado = await resCatRestaurado.text();
    expect(htmlRestaurado).not.toContain('Esta loja está temporariamente indisponível.');
  });

  it('Cancelamento agendado: mantem acesso ate o fim do ciclo, e apos o vencimento perde os creditos do plano e guarda os de pack', async () => {
    // 1. Solicita cancelamento da Loja A
    const resCanc = await requisitar('/api/billing/cancelar', {
      method: 'POST',
      cookies: cookiesLojaA,
    });
    expect(resCanc.status).toBe(200);

    // Status passa para cancelamento_agendado e acesso continua liberado
    const resEstado = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estado = await resEstado.json();
    expect(estado.status).toBe('cancelamento_agendado');
    expect(estado.acesso).toBe('liberado');

    // 2. Avanca o relogio para 35 dias no futuro (apos periodoFim)
    const dataAposCiclo = new Date(Date.now() + 35 * 24 * 60 * 60 * 1000);
    definirRelogioTeste(dataAposCiclo);

    // Roda cron de cancelamentos
    const resCronCanc = await requisitar('/api/cron/billing', {
      method: 'GET',
      headers: { Authorization: `Bearer ${CRON_SECRET_TESTE}` },
    });
    const corpoCronCanc = await resCronCanc.text();
    expect(resCronCanc.status, corpoCronCanc).toBe(200);

    // Estado da assinatura passa para cancelada
    const resEstadoFinal = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaA,
    });
    const estadoFinal = await resEstadoFinal.json();
    expect(estadoFinal.status).toBe('cancelada');

    // Creditos do plano sao perdidos (zerados) e os creditos de pack permanecem preservados
    expect(estadoFinal.saldo.plano).toBe(0);
    expect(estadoFinal.saldo.pack).toBe(10); // pack de 10 continua mantido
    expect(estadoFinal.saldo.total).toBe(10);

    limparRelogioTeste();
  });

  it('Reembolso: pedido permitido apenas quando elegivel (7 dias da 1a cobranca e sem creditos consumidos)', async () => {
    // 1. Loja B (recem-criada) contrata plano essencial e confirma pagamento
    const resContratarB = await requisitar('/api/billing/contratar', {
      method: 'POST',
      cookies: cookiesLojaB,
      body: { planoId: 'essencial', forma: 'pix' },
    });
    expect(resContratarB.status).toBeOneOf([200, 201]);
    const cobrancaB = await resContratarB.json();
    const cobrancaIdB = cobrancaB.cobranca?.id || cobrancaB.id || cobrancaB.cobrancaId;

    const idEventoB = `log_pagamento_b_${gerarSufixo()}`;
    createdWebhookIds.push(idEventoB);

    const payloadB = {
      id: idEventoB,
      event: 'subscription.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: `sub_b_${gerarSufixo()}`,
        status: 'ACTIVE',
        metadata: {
          lojaId: idLojaB,
          cobrancaId: cobrancaIdB,
        },
      },
    };
    const corpoCruB = JSON.stringify(payloadB);
    const sigB = gerarAssinaturaWebhook(corpoCruB);
    const resWebB = await requisitar(`/api/webhooks/abacatepay?webhookSecret=${WEBHOOK_SECRET_TESTE}`, {
      method: 'POST',
      body: corpoCruB,
      headers: { 'x-webhook-signature': sigB, 'content-type': 'application/json' },
    });
    expect(resWebB.status).toBe(200);

    // Como nao consumiu creditos e esta em menos de 7 dias, pedido de reembolso e aceito
    const resReembolsoB = await requisitar('/api/billing/reembolso', {
      method: 'POST',
      cookies: cookiesLojaB,
      body: { motivo: 'Direito de arrependimento no prazo de 7 dias' },
    });
    expect(resReembolsoB.status).toBe(200);

    // Confere no banco que o pedido foi inserido na fila reembolso_pedidos com status pendente
    const sqlOwner = getSqlOwner();
    const pedidos = await sqlOwner`
      SELECT * FROM reembolso_pedidos WHERE loja_id = ${idLojaB}
    `;
    expect(pedidos.length).toBeGreaterThanOrEqual(1);
    expect(pedidos[0].status).toBe('pendente');

    // Tentativa na Loja A (ja passou do prazo / cancelada): deve ser rejeitada
    const resReembolsoA = await requisitar('/api/billing/reembolso', {
      method: 'POST',
      cookies: cookiesLojaA,
      body: { motivo: 'Tentar reembolso fora de prazo' },
    });
    expect(resReembolsoA.status).toBe(400);
  });

  it('Isolamento Multitenant Estrito (Loja A vs Loja B): extrato e cobrancas da Loja A nunca aparecem para a Loja B, nem por HTTP nem via RLS', async () => {
    // 1. Via HTTP: consulta estado com sessao da Loja B
    const resB = await requisitar('/api/billing/estado', {
      method: 'GET',
      cookies: cookiesLojaB,
    });
    expect(resB.status).toBe(200);
    const estadoB = await resB.json();

    // Nenhum dado da Loja A pode aparecer na resposta da Loja B
    const jsonStrB = JSON.stringify(estadoB);
    expect(jsonStrB).not.toContain(idLojaA);
    expect(jsonStrB).not.toContain(slugA);

    // 2. Via RLS no banco: executa consulta com o papel provotica_app sob app.loja_id = Loja B
    const sqlApp = getSqlApp();
    await withLoja(idLojaB, async (sql) => {
      // Tentativa de selecionar movimentos da Loja A retorna vazio
      const movsA = await sql`SELECT * FROM creditos_movimentos WHERE loja_id = ${idLojaA}`;
      expect(movsA.length).toBe(0);

      // Assinatura da Loja A retorna vazio
      const assA = await sql`SELECT * FROM assinaturas WHERE loja_id = ${idLojaA}`;
      expect(assA.length).toBe(0);

      // Cobrancas da Loja A retorna vazio
      const cobsA = await sql`SELECT * FROM cobrancas WHERE loja_id = ${idLojaA}`;
      expect(cobsA.length).toBe(0);

      // Pedidos de reembolso da Loja A retorna vazio
      const reembA = await sql`SELECT * FROM reembolso_pedidos WHERE loja_id = ${idLojaA}`;
      expect(reembA.length).toBe(0);
    });

    // Tentativa de INSERT pelo papel provotica_app deve falhar (sem permissao de escrita)
    await expect(
      withLoja(idLojaB, (sql) =>
        sql`INSERT INTO cobrancas (id, loja_id, tipo, valor_centavos, status) VALUES (gen_random_uuid(), ${idLojaB}, 'assinatura', 19900, 'pendente')`
      )
    ).rejects.toThrow();
  });
});
