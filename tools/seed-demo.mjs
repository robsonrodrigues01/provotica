// tools/seed-demo.mjs
// Cria a loja de demonstracao 'otica-demo' com produtos e configuracoes via API real.
// Idempotente: se a loja ou produtos ja existirem, reaproveita sem duplicar.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import dns from 'node:dns';

if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const BASE_URL = 'http://localhost:3000';
const HOST_HEADER = 'app.localhost:3000';
const ORIGIN_HEADER = 'http://app.localhost:3000';

const EMAIL = process.env.SEED_EMAIL || 'demo-otica@example.com';
const SENHA = 'demo12345';
const SLUG = process.env.SEED_SLUG || 'otica-demo';

const cookies = new Map();

function extrairCookies(res) {
  let setCookies = [];
  if (typeof res.headers.getSetCookie === 'function') {
    setCookies = res.headers.getSetCookie();
  } else {
    const raw = res.headers.get('set-cookie');
    if (raw) setCookies = [raw];
  }
  for (const str of setCookies) {
    const [par] = str.split(';');
    const idx = par.indexOf('=');
    if (idx !== -1) {
      const nome = par.substring(0, idx).trim();
      const valor = par.substring(idx + 1).trim();
      cookies.set(nome, valor);
      if (nome.startsWith('neon-auth.')) {
        cookies.set('__Secure-' + nome, valor);
      }
      if (nome.startsWith('__Secure-neon-auth.')) {
        cookies.set(nome.replace('__Secure-', ''), valor);
      }
    }
  }
}

function obterHeaderCookie() {
  if (cookies.size === 0) return '';
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function apiRequest(caminho, options = {}) {
  const url = caminho.startsWith('http') ? caminho : `${BASE_URL}${caminho}`;
  const headers = {
    Host: HOST_HEADER,
    Origin: ORIGIN_HEADER,
    ...(options.headers || {}),
  };
  const cookieHeader = obterHeaderCookie();
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });
  extrairCookies(res);
  return res;
}

const photographyDir = path.join(
  os.homedir(),
  'Library/Mobile Documents/com~apple~CloudDocs/Provótica/identity/assets/photography'
);
const glbPath = path.join(
  os.homedir(),
  'Library/Mobile Documents/com~apple~CloudDocs/Provótica/Modelos/ray-ban 1/armacao_bruto.glb'
);

const frameBlackPath = path.join(photographyDir, 'frame-black.jpg');
const frameAmberPath = path.join(photographyDir, 'frame-amber.jpg');
const frameSilverPath = path.join(photographyDir, 'frame-silver.jpg');

async function verificarArquivosBase() {
  const arquivos = [
    { nome: 'frame-black.jpg', caminho: frameBlackPath },
    { nome: 'frame-amber.jpg', caminho: frameAmberPath },
    { nome: 'frame-silver.jpg', caminho: frameSilverPath },
    { nome: 'armacao_bruto.glb', caminho: glbPath },
  ];

  for (const arq of arquivos) {
    if (!fs.existsSync(arq.caminho)) {
      throw new Error(`Arquivo obrigatorio nao encontrado: ${arq.caminho}`);
    }
  }
}

async function uploadArquivo(caminhoArquivo, finalidade, contentType) {
  const conteudo = await fs.promises.readFile(caminhoArquivo);
  const tamanho = conteudo.length;

  const resSolicitar = await apiRequest('/api/upload/solicitar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      finalidade,
      contentType,
      tamanho,
    }),
  });

  if (!resSolicitar.ok) {
    const err = await resSolicitar.json().catch(() => ({}));
    throw new Error(
      `Falha ao solicitar upload para ${finalidade}: ${resSolicitar.status} ${JSON.stringify(err)}`
    );
  }

  const { chave, upload } = await resSolicitar.json();

  let uploadUrl = upload.url;
  if (uploadUrl.startsWith('/')) {
    uploadUrl = `${BASE_URL}${uploadUrl}`;
  }

  const uploadHeaders = {
    ...(upload.headers || {}),
    Host: HOST_HEADER,
    Origin: ORIGIN_HEADER,
    'Content-Type': contentType,
    'Content-Length': String(tamanho),
  };

  const resUpload = await fetch(uploadUrl, {
    method: upload.method || 'PUT',
    headers: uploadHeaders,
    body: conteudo,
  });

  if (!resUpload.ok) {
    const textoErro = await resUpload.text().catch(() => '');
    throw new Error(`Falha no upload binario (${resUpload.status}): ${textoErro}`);
  }

  return chave;
}

async function main() {
  await verificarArquivosBase();

  console.log('Verificando loja demo...');
  const resCadastro = await apiRequest('/api/cadastro', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nomeOtica: 'Ótica Horizonte (demo)',
      nome: 'Demo',
      email: EMAIL,
      senha: SENHA,
      whatsapp: '5551999990000',
      slug: SLUG,
      plano: 'profissional',
    }),
  });

  const temSessionToken = () =>
    cookies.has('neon-auth.session_token') ||
    cookies.has('__Secure-neon-auth.session_token') ||
    cookies.has('better-auth.session_token');

  if (resCadastro.status === 201) {
    console.log('Loja cadastrada com sucesso.');
  } else {
    console.log('Cadastro retornou status', resCadastro.status, '(loja ja existente ou em uso).');
  }

  if (!temSessionToken()) {
    console.log('Obtendo sessao via Neon Auth (/api/auth/sign-in/email)...');
    const resLogin = await apiRequest('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        password: SENHA,
      }),
    });

    if (!resLogin.ok) {
      const corpoLogin = await resLogin.json().catch(() => ({}));
      throw new Error(`Falha na autenticacao: ${resLogin.status} ${JSON.stringify(corpoLogin)}`);
    }
    console.log('Autenticado com sucesso via Neon Auth.');
  }

  console.log('Configurando opcoes da loja...');
  const resConfig = await apiRequest('/api/configuracoes', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      corPrincipal: '#002BFD',
      layout: 'classico',
      mostrarPreco: true,
      mostrarDesconto: true,
      freteAtivo: true,
      freteTexto: 'Frete grátis',
      freteRegiao: 'Grande Porto Alegre',
      mensagemQueroEste:
        'Olá! Vi este modelo no catálogo da Ótica Horizonte e gostaria de mais informações.',
    }),
  });

  if (!resConfig.ok) {
    const err = await resConfig.json().catch(() => ({}));
    throw new Error(`Falha ao salvar configuracoes: ${resConfig.status} ${JSON.stringify(err)}`);
  }
  console.log('Configuracoes salvas com sucesso.');

  const resProdutos = await apiRequest('/api/produtos', { method: 'GET' });
  if (!resProdutos.ok) {
    throw new Error(`Falha ao listar produtos existentes: ${resProdutos.status}`);
  }
  const produtosExistentes = await resProdutos.json();
  const nomesExistentes = new Set(produtosExistentes.map((p) => p.nome));
  console.log(`Produtos ja cadastrados no sistema: ${nomesExistentes.size}`);

  // Produto 1: Forma 01
  if (nomesExistentes.has('Forma 01')) {
    console.log("Produto 'Forma 01' ja cadastrado, mantendo existente.");
  } else {
    console.log("Cadastrando produto 'Forma 01'...");
    const fotoFrenteChave = await uploadArquivo(frameBlackPath, 'foto_frente', 'image/jpeg');
    const fotoLadoChave = await uploadArquivo(frameBlackPath, 'foto_lado', 'image/jpeg');
    const fotoExtraChave = await uploadArquivo(frameBlackPath, 'foto_extra', 'image/jpeg');
    const glbChave = await uploadArquivo(glbPath, 'glb', 'model/gltf-binary');

    const resProd1 = await apiRequest('/api/produtos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: 'Forma 01',
        marca: 'Provótica Conceito',
        tipo: 'armacao_grau',
        publico: 'unissex',
        precoCentavos: 48990,
        descontoPercentual: 15,
        corArmacao: 'Preto',
        corLente: 'Transparente',
        material: 'Acetato',
        medidaFrenteMm: 52,
        medidaHasteMm: 145,
        medidaPonteMm: 18,
        descricao:
          'Design contemporâneo com armação clássica e acabamento refinado. Conforto e leveza para o uso prolongado no dia a dia.',
        fotoFrenteChave,
        fotoLadoChave,
        glbChave,
        fotosExtras: [{ chave: fotoExtraChave, ordem: 0 }],
      }),
    });

    if (!resProd1.ok) {
      const err = await resProd1.json().catch(() => ({}));
      throw new Error(`Falha ao criar produto Forma 01: ${resProd1.status} ${JSON.stringify(err)}`);
    }
    console.log("Produto 'Forma 01' cadastrado com sucesso.");
  }

  // Produto 2: Forma 02
  if (nomesExistentes.has('Forma 02')) {
    console.log("Produto 'Forma 02' ja cadastrado, mantendo existente.");
  } else {
    console.log("Cadastrando produto 'Forma 02'...");
    const fotoFrenteChave = await uploadArquivo(frameAmberPath, 'foto_frente', 'image/jpeg');
    const fotoLadoChave = await uploadArquivo(frameAmberPath, 'foto_lado', 'image/jpeg');

    const resProd2 = await apiRequest('/api/produtos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: 'Forma 02',
        marca: 'Provótica Conceito',
        tipo: 'armacao_grau',
        publico: 'feminino',
        precoCentavos: 55900,
        corArmacao: 'Âmbar',
        material: 'Acetato',
        medidaFrenteMm: 51,
        medidaHasteMm: 140,
        medidaPonteMm: 17,
        descricao:
          'Linhas elegantes com tonalidade âmbar e acabamento polido artesanal. Ideal para compor um visual sofisticado e marcante.',
        fotoFrenteChave,
        fotoLadoChave,
      }),
    });

    if (!resProd2.ok) {
      const err = await resProd2.json().catch(() => ({}));
      throw new Error(`Falha ao criar produto Forma 02: ${resProd2.status} ${JSON.stringify(err)}`);
    }
    console.log("Produto 'Forma 02' cadastrado com sucesso.");
  }

  // Produto 3: Forma 03 Metal
  if (nomesExistentes.has('Forma 03 Metal')) {
    console.log("Produto 'Forma 03 Metal' ja cadastrado, mantendo existente.");
  } else {
    console.log("Cadastrando produto 'Forma 03 Metal'...");
    const fotoFrenteChave = await uploadArquivo(frameSilverPath, 'foto_frente', 'image/jpeg');
    const fotoLadoChave = await uploadArquivo(frameSilverPath, 'foto_lado', 'image/jpeg');

    const resProd3 = await apiRequest('/api/produtos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: 'Forma 03 Metal',
        marca: 'Horizonte',
        tipo: 'solar',
        publico: 'masculino',
        corArmacao: 'Prata',
        material: 'Metal',
        medidaFrenteMm: 49,
        medidaHasteMm: 143,
        medidaPonteMm: 20,
        descricao:
          'Estrutura metálica resistente e acabamento prateado brilhante. Design solar ergonômico com máxima proteção e estilo.',
        fotoFrenteChave,
        fotoLadoChave,
      }),
    });

    if (!resProd3.ok) {
      const err = await resProd3.json().catch(() => ({}));
      throw new Error(`Falha ao criar produto Forma 03 Metal: ${resProd3.status} ${JSON.stringify(err)}`);
    }
    console.log("Produto 'Forma 03 Metal' cadastrado com sucesso.");
  }

  console.log('\n--- Informações da loja de demonstração ---');
  console.log(`Catálogo: http://${SLUG}.localhost:3000`);
  console.log('Painel: http://app.localhost:3000/painel');
  console.log(`Login: ${EMAIL}`);
  console.log(`Senha: ${SENHA}`);
}

main().catch((err) => {
  console.error('Erro na execucao do seed:', err);
  process.exit(1);
});
