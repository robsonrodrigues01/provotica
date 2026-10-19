#!/usr/bin/env node
/**
 * Roteiro de verificacao da API v2 da AbacatePay.
 *
 * Executa operacoes reais contra o ambiente de desenvolvimento da AbacatePay
 * para descobrir comportamentos, limites de expiracao de PIX e validar o contrato.
 *
 * ATENCAO:
 * - Requer ABACATEPAY_API_KEY (chave abc_dev_...).
 * - NUNCA execute em producao nem com chave abc_prod_.
 * - Nao loga a chave nem dados sensiveis.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(__dirname, '..');

function obterChave() {
  if (process.env.ABACATEPAY_API_KEY) {
    return process.env.ABACATEPAY_API_KEY.trim();
  }

  const envLocalPath = resolve(raiz, '.env.local');
  if (existsSync(envLocalPath)) {
    try {
      const conteudo = readFileSync(envLocalPath, 'utf-8');
      for (const linha of conteudo.split('\n')) {
        const linhaLimpa = linha.trim();
        if (linhaLimpa.startsWith('#') || !linhaLimpa.includes('=')) continue;
        const [chave, ...resto] = linhaLimpa.split('=');
        if (chave.trim() === 'ABACATEPAY_API_KEY') {
          let valor = resto.join('=').trim();
          if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
            valor = valor.slice(1, -1);
          }
          if (valor) return valor;
        }
      }
    } catch {
      // Ignora erro ao ler .env.local
    }
  }

  return undefined;
}

const apiKey = obterChave();

if (!apiKey) {
  console.log('ABACATEPAY_API_KEY nao informada em process.env nem em .env.local.');
  console.log('Para executar a verificacao real contra a AbacatePay:');
  console.log('  ABACATEPAY_API_KEY=abc_dev_... node tools/abacatepay-verificar.mjs');
  process.exit(0);
}

if (apiKey.startsWith('abc_prod_') && process.env.BILLING_PERMITIR_PRODUCAO !== 'sim') {
  console.error('ERRO: Chave de producao (abc_prod_) recusada. Utilize apenas chave abc_dev_.');
  process.exit(1);
}

const baseUrl = (process.env.ABACATEPAY_BASE_URL || 'https://api.abacatepay.com/v2').replace(/\/+$/, '');

function mascararChave(chave) {
  if (!chave || chave.length < 8) return '***';
  return chave.slice(0, 7) + '...' + chave.slice(-4);
}

function sanitizar(texto) {
  if (!texto || !apiKey) return texto;
  return String(texto).split(apiKey).join(mascararChave(apiKey));
}

async function requisitar(caminho, metodo = 'GET', corpo) {
  const url = `${baseUrl}${caminho}`;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  };
  if (corpo) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(url, {
      method: metodo,
      headers,
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(20000),
    });

    const texto = await res.text();
    let json = null;
    try {
      json = JSON.parse(texto);
    } catch {
      json = { rawText: texto };
    }

    return {
      status: res.status,
      ok: res.ok,
      data: json,
    };
  } catch (err) {
    return {
      status: 0,
      ok: false,
      data: null,
      erro: sanitizar(err?.message || 'Falha de conexao'),
    };
  }
}

async function main() {
  const relatorio = [];
  const sufixo = Date.now().toString(36);

  console.log('Iniciando verificacao da AbacatePay v2...');
  console.log(`Base URL: ${baseUrl}`);
  console.log(`Chave em uso: ${mascararChave(apiKey)}\n`);

  // 1. Criar Cliente
  console.log('1. Criando cliente de teste...');
  const resCliente = await requisitar('/customers/create', 'POST', {
    name: `Teste Provotica ${sufixo}`,
    email: `teste-${sufixo}@provotica.com.br`,
    cellphone: '+5511999999999',
    taxId: '12345678909',
    metadata: { externoId: `verif_cust_${sufixo}` },
  });

  const clienteId = resCliente.data?.data?.id;
  relatorio.push({
    passo: 'Criar Cliente (POST /customers/create)',
    status: resCliente.ok ? 'SUCESSO' : `FALHA (${resCliente.status})`,
    detalhe: clienteId ? `ID: ${clienteId}` : JSON.stringify(resCliente.data?.error || resCliente.data || resCliente.erro),
  });

  // 2. Criar Produto
  console.log('2. Criando produto de teste...');
  const resProduto = await requisitar('/products/create', 'POST', {
    externalId: `prod_verif_${sufixo}`,
    name: `Plano Verificacao ${sufixo}`,
    description: 'Produto temporario para teste automatizado',
    price: 19900,
    currency: 'BRL',
    cycle: 'MONTHLY',
  });

  const produtoId = resProduto.data?.data?.id;
  relatorio.push({
    passo: 'Criar Produto (POST /products/create)',
    status: resProduto.ok ? 'SUCESSO' : `FALHA (${resProduto.status})`,
    detalhe: produtoId ? `ID: ${produtoId}` : JSON.stringify(resProduto.data?.error || resProduto.data || resProduto.erro),
  });

  // 3. Criar Cobranca Pix com expiresIn de 3 dias (259200 segundos)
  console.log('3. Criando cobranca PIX com expiresIn de 3 dias (259200 s)...');
  const resPix3Dias = await requisitar('/transparents/create', 'POST', {
    method: 'PIX',
    data: {
      amount: 19900,
      expiresIn: 259200,
      description: `PIX 3 dias ${sufixo}`,
      externalId: `pix_3d_${sufixo}`,
      customerId: clienteId,
    },
  });

  const pix3DiasId = resPix3Dias.data?.data?.id;
  relatorio.push({
    passo: 'Criar PIX 3 dias (expiresIn = 259200)',
    status: resPix3Dias.ok ? 'SUCESSO' : `FALHA (${resPix3Dias.status})`,
    detalhe: pix3DiasId ? `ID: ${pix3DiasId}, expiresAt: ${resPix3Dias.data?.data?.expiresAt || 'N/A'}` : JSON.stringify(resPix3Dias.data?.error || resPix3Dias.data || resPix3Dias.erro),
  });

  // 4. Criar Cobranca Pix com expiresIn de 30 dias (2592000 segundos) para descobrir teto
  console.log('4. Criando cobranca PIX com expiresIn de 30 dias (2592000 s)...');
  const resPix30Dias = await requisitar('/transparents/create', 'POST', {
    method: 'PIX',
    data: {
      amount: 19900,
      expiresIn: 2592000,
      description: `PIX 30 dias ${sufixo}`,
      externalId: `pix_30d_${sufixo}`,
      customerId: clienteId,
    },
  });

  const pix30DiasId = resPix30Dias.data?.data?.id;
  relatorio.push({
    passo: 'Criar PIX 30 dias (expiresIn = 2592000 - teste de teto)',
    status: resPix30Dias.ok ? 'SUCESSO' : `RECUSADO/FALHA (${resPix30Dias.status})`,
    detalhe: pix30DiasId ? `ACEITO: ID ${pix30DiasId}, expiresAt: ${resPix30Dias.data?.data?.expiresAt || 'N/A'}` : `Teto atingido ou rejeitado: ${JSON.stringify(resPix30Dias.data?.error || resPix30Dias.data || resPix30Dias.erro)}`,
  });

  // 5. Simular Pagamento do PIX (devMode)
  const idParaSimular = pix3DiasId || pix30DiasId;
  if (idParaSimular) {
    console.log(`5. Simulando pagamento da cobranca PIX ${idParaSimular}...`);
    const resSimular = await requisitar(`/transparents/simulate-payment?id=${encodeURIComponent(idParaSimular)}`, 'POST');
    relatorio.push({
      passo: 'Simular Pagamento PIX (POST /transparents/simulate-payment?id=...)',
      status: resSimular.ok ? 'SUCESSO' : `FALHA (${resSimular.status})`,
      detalhe: JSON.stringify(resSimular.data || resSimular.erro),
    });

    // Consultar status apos simulacao
    console.log(`5.1 Consultando status da cobranca ${idParaSimular}...`);
    const resCheck = await requisitar(`/transparents/check?id=${encodeURIComponent(idParaSimular)}`, 'GET');
    relatorio.push({
      passo: 'Consultar Cobranca PIX (GET /transparents/check?id=...)',
      status: resCheck.ok ? 'SUCESSO' : `FALHA (${resCheck.status})`,
      detalhe: `Status: ${resCheck.data?.data?.status || 'N/A'}`,
    });
  } else {
    relatorio.push({
      passo: 'Simular Pagamento PIX',
      status: 'PULADO',
      detalhe: 'Nenhuma cobranca PIX foi criada com sucesso para simular pagamento.',
    });
  }

  // 6. Criar Assinatura Cartao
  let checkoutAssinaturaId;
  if (clienteId && produtoId) {
    console.log('6. Criando assinatura com checkout hospedado...');
    const resAssinatura = await requisitar('/subscriptions/create', 'POST', {
      customerId: clienteId,
      items: [{ id: produtoId, quantity: 1 }],
      methods: ['CARD'],
      returnUrl: 'http://app.localhost:3000/painel/plano-e-cobranca',
      completionUrl: 'http://app.localhost:3000/painel/plano-e-cobranca',
      externalId: `sub_verif_${sufixo}`,
      retryPolicy: {
        maxRetry: 3,
        retryEvery: 1,
      },
    });

    checkoutAssinaturaId = resAssinatura.data?.data?.id;
    relatorio.push({
      passo: 'Criar Assinatura (POST /subscriptions/create)',
      status: resAssinatura.ok ? 'SUCESSO' : `FALHA (${resAssinatura.status})`,
      detalhe: checkoutAssinaturaId ? `ID da fatura/checkout: ${checkoutAssinaturaId}, URL: ${resAssinatura.data?.data?.url || 'N/A'}` : JSON.stringify(resAssinatura.data?.error || resAssinatura.data || resAssinatura.erro),
    });
  } else {
    relatorio.push({
      passo: 'Criar Assinatura',
      status: 'PULADO',
      detalhe: 'Cliente ou produto nao disponiveis.',
    });
  }

  // 7. Cancelar Assinatura
  if (checkoutAssinaturaId) {
    console.log(`7. Cancelando assinatura ${checkoutAssinaturaId}...`);
    let resCancelar = await requisitar('/subscriptions/cancel', 'POST', { id: checkoutAssinaturaId });
    if (!resCancelar.ok) {
      resCancelar = await requisitar(`/subscriptions/cancel?id=${encodeURIComponent(checkoutAssinaturaId)}`, 'POST');
    }
    relatorio.push({
      passo: 'Cancelar Assinatura (POST /subscriptions/cancel)',
      status: resCancelar.ok ? 'SUCESSO' : `FALHA (${resCancelar.status})`,
      detalhe: JSON.stringify(resCancelar.data || resCancelar.erro),
    });
  } else {
    relatorio.push({
      passo: 'Cancelar Assinatura',
      status: 'PULADO',
      detalhe: 'Nenhuma assinatura criada para cancelar.',
    });
  }

  // Gera Relatorio em Markdown
  console.log('\n================ RELATORIO DE VERIFICACAO ABACATEPAY ================');
  console.log('# Relatorio de Verificacao da API AbacatePay v2\n');
  console.log(`Data da execucao: ${new Date().toISOString()}`);
  console.log(`Ambiente testado: ${baseUrl}`);
  console.log(`Chave utilizada: ${mascararChave(apiKey)} (redigida para protecao)\n`);
  console.log('| Operacao | Resultado | Detalhes |');
  console.log('| --- | --- | --- |');
  for (const item of relatorio) {
    const detalheEscapado = sanitizar(item.detalhe).replace(/\|/g, '\\|');
    console.log(`| ${item.passo} | ${item.status} | ${detalheEscapado} |`);
  }
  console.log('\n### Conclusoes sobre o Teto de Expiracao do PIX');
  const passo30 = relatorio.find((r) => r.passo.includes('30 dias'));
  if (passo30 && passo30.status.includes('SUCESSO')) {
    console.log('- O parametro expiresIn aceitou 30 dias (2592000 segundos) com sucesso.');
  } else {
    console.log('- O parametro expiresIn para 30 dias nao foi aceito diretamente ou sofreu restricao da API.');
  }
  console.log('\n=====================================================================');
}

main().catch((erro) => {
  console.error('Erro fatal durante a verificacao:', sanitizar(erro?.message || String(erro)));
  process.exit(1);
});
