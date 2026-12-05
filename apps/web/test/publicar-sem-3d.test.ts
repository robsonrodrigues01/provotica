import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { salvarCaptura, salvarResultadoGeracao } from '@provotica/db';
import { POSICOES_FOTO } from '@provotica/shared';
import { POST } from '@/app/api/cadastro-guiado/[id]/publicar/route';
import { GET as lerArquivo } from '@/app/api/arquivos/[...chave]/route';
import { POST as criarProdutoViaApi } from '@/app/api/produtos/route';
import { DELETE as excluirProduto, PATCH as editarProduto } from '@/app/api/produtos/[id]/route';
import { POST as capturar } from '@/app/api/cadastro-guiado/[id]/captura/route';
import { carregarCatalogo } from '@/lib/catalogo-publico';
import LojaPage from '@/app/(loja)/loja-site/[slug]/page';
import ProdutoPage, { generateMetadata } from '@/app/(loja)/loja-site/[slug]/p/[id]/page';
import { obterDependenciasBilling } from '@/lib/billing';

const { lojaId, produtoId, slug, sessao, consultar, remover, inspecionar, lerArquivoLocal, novaChave, upload, aposCommit } = vi.hoisted(() => ({
  lojaId: '00000000-0000-4000-8000-000000000001',
  produtoId: '00000000-0000-4000-8000-000000000002',
  slug: 'otica-exemplo',
  sessao: vi.fn(),
  consultar: vi.fn(),
  remover: vi.fn(),
  inspecionar: vi.fn(),
  lerArquivoLocal: vi.fn(),
  upload: vi.fn(),
  aposCommit: { tipo: '', executar: null as (() => Promise<void>) | null },
  novaChave: 'lojas/00000000-0000-4000-8000-000000000001/captura/frente-nova.jpg',
}));

vi.mock('@/lib/loja-da-sessao', () => ({ lojaDaSessao: sessao }));
vi.mock('@/lib/billing', () => ({
  obterDependenciasBilling: vi.fn(),
  agoraDaCobranca: () => new Date('2026-12-05T12:00:00.000Z'),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@provotica/motor', () => ({
  MotorFalso: vi.fn(function () { throw new Error('A publicação não deve usar o motor'); }),
}));
vi.mock('@/lib/foto-upload', () => ({ guardarFotoDoCorpo: upload }));
vi.mock('@provotica/storage', async (importOriginal) => ({
  ...await importOriginal<typeof import('@provotica/storage')>(),
  lerArquivoLocal,
  criarArmazenamento: () => ({ inspecionar, remover, urlPublica: (chave: string) => `https://fotos.exemplo.test/${chave}` }),
}));
vi.mock('../../../packages/db/src/connection', () => ({
  resolverLojaPorSlug: async (endereco: string) => endereco === slug ? { id: lojaId } : null,
  withLoja: async (id: string, executar: (sql: unknown) => unknown) => {
    const escritos: string[] = [];
    const rodar = () => executar((sql: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = sql.join('?');
      escritos.push(texto.trim());
      return consultar(id, texto, valores);
    });
    const resultado = await rodar();
    if (aposCommit.executar && escritos.some((sql) => sql.startsWith(aposCommit.tipo))) {
      const intercalar = aposCommit.executar;
      aposCommit.executar = null;
      await intercalar();
      return rodar();
    }
    return resultado;
  },
}));

const foto = (posicao: string) => `lojas/${lojaId}/captura/${posicao}.jpg`;
const cadastro = {
  id: produtoId,
  loja_id: lojaId,
  cadastro_status: 'fotos_ok',
  marca: 'Exemplo',
  nome: 'Solar',
  material: 'acetato',
  medida_frente_mm: 52,
  medida_ponte_mm: 18,
  medida_haste_mm: 140,
  glb_chave: null as string | null,
  geracao_erro: null as string | null,
  geracao_tentativa: 0,
  foto_frente_chave: null as string | null,
  foto_lado_chave: null as string | null,
};
const publicar = () => POST(
  new NextRequest(`https://exemplo.test/api/cadastro-guiado/${produtoId}/publicar`, { method: 'POST' }),
  { params: Promise.resolve({ id: produtoId }) },
);

let produto: typeof cadastro;
let outraArmacao: typeof cadastro | undefined;
let capaSobrevivente: typeof cadastro | undefined;
let produtoExiste: boolean;
let negarEdicao: boolean;
let falhaCriacao: 'escrita' | 'leitura' | undefined;
const idCriado = '00000000-0000-4000-8000-000000000099';
let capturas: { posicao: string; chave: string; chave_tratada: string | null; versao: number }[];
let escritas: number;
let falhaCaptura: 'antes' | 'depois' | 'indefinida' | null;
const trocarFrente = (id = produtoId) => capturar(
  new NextRequest(`https://exemplo.test/api/cadastro-guiado/${id}/captura?posicao=frente`, { method: 'POST' }),
  { params: Promise.resolve({ id }) },
);
const idEditado = '00000000-0000-4000-8000-000000000010';
const idSobrevivente = '00000000-0000-4000-8000-000000000011';
const contextoEditado = { params: Promise.resolve({ id: idEditado }) };
const produtoRequest = (method: string, body?: object) => new NextRequest(`https://exemplo.test/api/produtos/${idEditado}`, {
  method, ...(body ? { body: JSON.stringify(body) } : {}),
});

beforeEach(() => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'nao');
  sessao.mockResolvedValue({ ok: true, loja: { id: lojaId } });
  produto = { ...cadastro };
  outraArmacao = undefined;
  capaSobrevivente = undefined;
  produtoExiste = true;
  negarEdicao = false;
  falhaCriacao = undefined;
  capturas = POSICOES_FOTO.map((posicao) => ({ posicao, chave: foto(posicao), chave_tratada: null, versao: 1 }));
  escritas = 0;
  falhaCaptura = null;
  aposCommit.executar = null;
  upload.mockReset().mockResolvedValue({ ok: true, chave: novaChave });
  remover.mockReset().mockResolvedValue(undefined);
  inspecionar.mockReset();
  lerArquivoLocal.mockReset();
  consultar.mockImplementation(async (loja: string, consulta: string, valores: string[]) => {
    const sql = consulta.trim().replace(/\s+/g, ' ');
    if (sql.includes('FROM lojas')) return [{ id: lojaId, nome: 'Ótica Exemplo', slug, whatsapp: '551100000000' }];
    if (sql.includes('FROM assinaturas')) return [{ loja_id: lojaId, status: 'ativa', periodo_fim: '2026-12-31' }];
    if (sql.includes('FROM configuracoes_loja')) return [];
    if (sql.includes('FROM produto_fotos')) return [];
    if (loja !== produto.loja_id) return [];
    if (sql.startsWith('INSERT INTO produtos')) {
      if (falhaCriacao === 'escrita') throw new Error('falha de criação');
      return [{ id: idCriado }];
    }
    if (sql.startsWith('DELETE FROM produto_fotos')) return [];
    if (sql.startsWith('DELETE FROM produtos')) {
      if (valores[0] === idEditado) outraArmacao = undefined;
      return [];
    }
    if (sql.startsWith('UPDATE produtos SET marca = CASE')) {
      if (negarEdicao) throw new Error('falha de escrita');
      expect(valores.at(-1)).toBe(idEditado);
      const antesDaCapa = sql.split('foto_frente_chave = CASE')[0];
      const indiceDaCapa = antesDaCapa.split('?').length - 1;
      if (valores[indiceDaCapa]) outraArmacao!.foto_frente_chave = valores[indiceDaCapa + 1];
      return [];
    }
    if (sql.startsWith('INSERT INTO produto_capturas')) {
      if (falhaCaptura === 'antes') throw Object.assign(new Error('captura rejeitada pelo banco'), { code: '23503' });
      if (falhaCaptura === 'indefinida') throw new Error('resposta do banco perdida');
      const [, , posicao, chave] = valores;
      capturas = capturas.map((c) => c.posicao === posicao ? { posicao, chave, chave_tratada: null, versao: c.versao + 1 } : c);
      if (falhaCaptura === 'depois') throw new Error('resposta do banco perdida');
      return [];
    }
    if (sql.startsWith('UPDATE produto_capturas SET chave_tratada')) {
      const [chaveTratada, , posicao] = valores;
      capturas = capturas.map((c) => c.posicao === posicao ? { ...c, chave_tratada: chaveTratada } : c);
      return [];
    }
    if (sql.startsWith('UPDATE produtos SET glb_chave')) {
      const [glb, , frente, lado] = valores;
      produto = { ...produto, cadastro_status: 'pronta', glb_chave: glb, foto_frente_chave: frente, foto_lado_chave: lado };
      return [{ id: produtoId }];
    }
    if (sql.includes('FROM produto_capturas')) {
      return capturas.filter((c) => !sql.includes('AND posicao =') || c.posicao === valores[1]).map((c) => ({ ...c }));
    }
    if (sql.startsWith('UPDATE produtos') && sql.includes("cadastro_status = 'publicada'")) {
      if (sql.includes("IN ('pronta', 'publicada')") && !['pronta', 'publicada'].includes(produto.cadastro_status)) return [];
      produto.cadastro_status = 'publicada';
      if (sql.includes('foto_frente_chave =')) {
        [produto.foto_frente_chave, produto.foto_lado_chave] = valores;
      }
      escritas += 1;
      return [{ id: produtoId }];
    }
    if (sql.includes('FROM produtos')) {
      if (valores[0] === idCriado && falhaCriacao === 'leitura') throw new Error('falha de leitura');
      const registros = [produtoExiste ? produto : undefined, outraArmacao, capaSobrevivente].filter((p) => p != null);
      const visiveis = sql.includes("cadastro_status = 'publicada'")
        ? registros.filter((p) => p.cadastro_status === 'publicada')
        : registros;
      return (sql.includes('WHERE id =') ? visiveis.filter((p) => p.id === valores[0]) : visiveis).map((p) => ({ ...p }));
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it('publica com a foto frontal no catálogo e no detalhe sem GLB e preserva a publicação já concluída', async () => {
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({ produtos: [] });

  const resposta = await publicar();
  expect(resposta.status).toBe(200);
  await expect(resposta.json()).resolves.toMatchObject({ status: 'publicada', glbUrl: null });
  const repetida = await publicar();
  expect(repetida.status).toBe(200);
  expect(escritas).toBe(1);
  expect(obterDependenciasBilling).not.toHaveBeenCalled();

  const frente = `https://fotos.exemplo.test/${foto('frente')}`;
  const lado = `https://fotos.exemplo.test/${foto('lateral_esquerda')}`;
  const esperado = { id: produtoId, urlFotoFrente: frente, urlFotoLado: lado, temGlb: false, urlGlb: null };
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({ produtos: [esperado] });
  const lojaHtml = renderToStaticMarkup(await LojaPage({ params: { slug } }));
  expect(lojaHtml).toContain(`src="${frente}" alt="Exemplo Solar"`);

  const propsProduto = { params: { slug, id: produtoId } };
  const produtoHtml = renderToStaticMarkup(await ProdutoPage(propsProduto));
  expect(produtoHtml).toContain(`src="${frente}"`);
  expect(produtoHtml).toContain('WhatsApp');
  expect(produtoHtml).not.toContain('Provar no meu rosto');
  const metadata = await generateMetadata(propsProduto);
  expect(metadata.description).not.toContain('Experimente em 3D');
  expect(metadata.openGraph?.images).toEqual([{ url: frente }]);
});

it.each(['sem foto', 'ficha inválida', 'de outra loja', 'gerando'] as const)('recusa publicação de cadastro %s', async (caso) => {
  if (caso === 'sem foto') capturas.pop();
  if (caso === 'ficha inválida') produto.medida_frente_mm = 5;
  if (caso === 'de outra loja') sessao.mockResolvedValue({ ok: true, loja: { id: 'outra-loja' } });
  if (caso === 'gerando') produto.cadastro_status = 'gerando';

  expect((await publicar()).status).toBe(409);
  expect(escritas).toBe(0);
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({ produtos: [] });
});

it('com a flag ligada, continua exigindo o estado pronto e preserva os arquivos do 3D', async () => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'sim');
  expect((await publicar()).status).toBe(409);

  produto.cadastro_status = 'pronta';
  produto.glb_chave = 'modelo.glb';
  produto.foto_frente_chave = 'frente-tratada.png';
  const resposta = await publicar();
  expect(resposta.status).toBe(200);
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({
    produtos: [{ temGlb: true, urlFotoFrente: 'https://fotos.exemplo.test/frente-tratada.png' }],
  });
});

it('recusa um identificador malformado sem consultar o banco', async () => {
  const resposta = await POST(
    new NextRequest('https://exemplo.test/api/cadastro-guiado/invalido/publicar', { method: 'POST' }),
    { params: Promise.resolve({ id: 'invalido' }) },
  );
  expect(resposta.status).toBe(404);
  expect(consultar).not.toHaveBeenCalled();
});

it('preserva a captura anterior que outra armação usa como capa', async () => {
  const compartilhada = foto('frente');
  outraArmacao = { ...cadastro, id: 'outra-armacao', cadastro_status: 'publicada', foto_frente_chave: compartilhada };
  const arquivos = new Set([compartilhada, novaChave]);
  remover.mockImplementation(async (chaves: string[]) => chaves.forEach((chave) => arquivos.delete(chave)));

  expect((await trocarFrente()).status).toBe(201);
  expect((await publicar()).status).toBe(200);
  expect(arquivos.has(compartilhada)).toBe(true);
  expect(arquivos.has(novaChave)).toBe(true);
  expect(remover).not.toHaveBeenCalled();
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({
    produtos: [
      { id: produtoId, urlFotoFrente: `https://fotos.exemplo.test/${novaChave}` },
      { id: 'outra-armacao', urlFotoFrente: `https://fotos.exemplo.test/${compartilhada}` },
    ],
  });
});

it('repassa a rejeição do banco e conserva o upload sem prova de exclusividade', async () => {
  falhaCaptura = 'antes';
  await expect(trocarFrente()).rejects.toThrow('captura rejeitada pelo banco');
  expect(remover).not.toHaveBeenCalled();
  expect(capturas[0].chave).toBe(foto('frente'));
});

it('a repetição da captura A não substitui B, confirmada entre o commit de A e a repetição', async () => {
  const chaveB = foto('frente-b');
  upload.mockResolvedValueOnce({ ok: true, chave: novaChave }).mockResolvedValueOnce({ ok: true, chave: chaveB });
  aposCommit.tipo = 'INSERT INTO produto_capturas';
  aposCommit.executar = async () => {
    expect((await trocarFrente()).status).toBe(201);
  };

  expect((await trocarFrente()).status).toBe(409);
  expect(capturas[0].chave).toBe(chaveB);
  expect(remover).not.toHaveBeenCalled();
  expect((await publicar()).status).toBe(200);
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({
    produtos: [{ urlFotoFrente: `https://fotos.exemplo.test/${chaveB}` }],
  });
});

it('reconhece a troca posterior mesmo quando ela restaura a chave original', async () => {
  aposCommit.tipo = 'INSERT INTO produto_capturas';
  aposCommit.executar = async () => {
    await salvarCaptura(lojaId, produtoId, 'frente', foto('frente'));
  };

  expect((await trocarFrente()).status).toBe(409);
  expect(capturas[0]).toMatchObject({ chave: foto('frente'), versao: 3 });
  expect(remover).not.toHaveBeenCalled();
});

it('preserva o upload quando o banco confirma a troca apesar da perda da resposta', async () => {
  falhaCaptura = 'depois';
  expect((await trocarFrente()).status).toBe(201);
  expect(remover).not.toHaveBeenCalled();
  expect(capturas[0].chave).toBe(novaChave);
});

it('não apaga o upload se o banco retornar a própria chave em uma repetição', async () => {
  capturas[0].chave = novaChave;
  expect((await trocarFrente()).status).toBe(201);
  expect(remover).not.toHaveBeenCalled();
});

it('preserva o upload se o commit permanece incerto mesmo após a consulta', async () => {
  falhaCaptura = 'indefinida';
  await expect(trocarFrente()).rejects.toThrow('resposta do banco perdida');
  expect(remover).not.toHaveBeenCalled();
});

const resultado3d = {
  glbChave: 'armação.glb', glbTamanhoBytes: 256, fotoFrenteChave: 'frente-tratada.png',
  fotoLadoChave: 'lado-tratado.png', tratadas: { frente: 'frente-tratada.png' },
};
const reserva = 'reserva-1';

it('preserva a publicação feita entre o commit da geração e a repetição automática', async () => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'sim');
  produto = { ...produto, cadastro_status: 'gerando', geracao_tentativa: 1, geracao_erro: reserva };
  aposCommit.tipo = 'UPDATE produtos SET';
  aposCommit.executar = async () => {
    expect((await publicar()).status).toBe(200);
  };

  await salvarResultadoGeracao(lojaId, produtoId, resultado3d, { tentativa: 1, reserva });
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({ produtos: [{ id: produtoId, urlGlb: 'https://fotos.exemplo.test/armação.glb' }] });
  expect(capturas[0].chave_tratada).toBe('frente-tratada.png');
  expect(consultar.mock.calls.filter(([, sql]) => sql.trim().startsWith('UPDATE produto_capturas SET chave_tratada'))).toHaveLength(1);
});

it.each([{ tentativa: 1, reserva }, { tentativa: 2, reserva: 'outra' }])('recusa resultado sem posse da tentativa $tentativa', async (dona) => {
  produto = { ...produto, cadastro_status: 'gerando', geracao_tentativa: 2, geracao_erro: reserva };
  await expect(salvarResultadoGeracao(lojaId, produtoId, resultado3d, dona)).rejects.toMatchObject({ codigo: 'cadastro_fechado' });
  expect(produto).toMatchObject({ cadastro_status: 'gerando', glb_chave: null });
  expect(capturas[0].chave_tratada).toBeNull();
});

function prepararChavesCompartilhadas() {
  const compartilhada = foto('frente');
  outraArmacao = {
    ...cadastro, id: idEditado, cadastro_status: 'publicada', foto_frente_chave: compartilhada, foto_lado_chave: foto('lateral_esquerda'),
  };
  capaSobrevivente = { ...outraArmacao, id: idSobrevivente };
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const arquivos = new Set([compartilhada, novaChave, foto('lateral_esquerda')]);
  remover.mockImplementation(async (chaves: string[]) => chaves.forEach((chave) => arquivos.delete(chave)));
  inspecionar.mockImplementation(async (chave: string) => arquivos.has(chave) ? { tamanho: bytes.length, primeirosBytes: bytes } : null);
  lerArquivoLocal.mockImplementation(async (chave: string) => arquivos.has(chave) ? bytes : null);
  return compartilhada;
}

it.each(['PATCH', 'DELETE'] as const)('%s genérico preserva uma capa compartilhada e a publicação da captura', async (method) => {
  const compartilhada = prepararChavesCompartilhadas();
  const resposta = method === 'PATCH'
    ? await editarProduto(produtoRequest(method, { fotoFrenteChave: novaChave }), contextoEditado)
    : await excluirProduto(produtoRequest(method), contextoEditado);

  expect(resposta.status).toBe(200);
  if (method === 'PATCH') {
    await expect(resposta.json()).resolves.toMatchObject({ id: idEditado, fotoFrenteChave: novaChave });
  } else {
    await expect(resposta.json()).resolves.toMatchObject({ sucesso: true });
  }
  const antes = await carregarCatalogo(slug);
  expect(antes?.produtos.find((p) => p.id === idEditado)?.fotoFrenteChave).toBe(method === 'PATCH' ? novaChave : undefined);
  expect((await publicar()).status).toBe(200);
  const depois = await carregarCatalogo(slug);
  for (const id of [idSobrevivente, produtoId]) {
    const url = depois?.produtos.find((p) => p.id === id)?.urlFotoFrente;
    expect(url).toBe(`https://fotos.exemplo.test/${compartilhada}`);
    const respostaFoto = await lerArquivo(new NextRequest(url!), { params: Promise.resolve({ chave: new URL(url!).pathname.slice(1) }) });
    expect(respostaFoto.status).toBe(200);
    expect(respostaFoto.headers.get('content-type')).toBe('image/jpeg');
  }
});

it.each(['PATCH', 'DELETE'] as const)('%s genérico mantém o 404 de outra loja sem alterar fotos', async (method) => {
  const compartilhada = prepararChavesCompartilhadas();
  sessao.mockResolvedValue({ ok: true, loja: { id: '00000000-0000-4000-8000-000000000020' } });
  const res = method === 'PATCH'
    ? await editarProduto(produtoRequest(method, { fotoFrenteChave: novaChave }), contextoEditado)
    : await excluirProduto(produtoRequest(method), contextoEditado);
  expect(res.status).toBe(404);
  expect(outraArmacao?.foto_frente_chave).toBe(compartilhada);
  expect(inspecionar).not.toHaveBeenCalled();
  expect(remover).not.toHaveBeenCalled();
});

it.each([
  { nome: 'formato incompatível', corpo: { glbChave: foto('frente') }, status: 422 },
  { nome: 'outro campo rejeitado', corpo: { fotoFrenteChave: foto('frente'), fotoLadoChave: foto('inexistente') }, status: 422 },
  { nome: 'escrita rejeitada', corpo: { fotoFrenteChave: foto('frente') }, status: 400 },
])('PATCH com $nome conserva chaves fornecidas pelo lojista', async ({ nome, corpo, status }) => {
  const compartilhada = prepararChavesCompartilhadas();
  outraArmacao!.foto_frente_chave = novaChave;
  negarEdicao = nome === 'escrita rejeitada';
  const res = await editarProduto(produtoRequest('PATCH', corpo), contextoEditado);
  expect(res.status).toBe(status);
  expect(remover).not.toHaveBeenCalled();
  expect(await lerArquivoLocal(compartilhada)).toBeTruthy();
});

it.each([
  { caso: 'ID malformado', id: 'invalido', status: 404 },
  { caso: 'inexistente', id: produtoId, status: 404 },
  { caso: 'outra loja', id: produtoId, status: 404 },
  { caso: 'gerando', id: produtoId, status: 409 },
  { caso: 'pronta', id: produtoId, status: 409 },
  { caso: 'publicada', id: produtoId, status: 409 },
])('recusa captura de cadastro $caso antes do upload', async ({ caso, id, status }) => {
  if (caso === 'inexistente') produtoExiste = false;
  if (caso === 'outra loja') sessao.mockResolvedValue({ ok: true, loja: { id: 'outra-loja' } });
  if (status === 409) produto.cadastro_status = caso;

  expect((await trocarFrente(id)).status).toBe(status);
  expect(upload).not.toHaveBeenCalled();
  if (caso === 'ID malformado') expect(consultar).not.toHaveBeenCalled();
});

it.each(['excluído', 'publicada', 'gerando'] as const)('revalida cadastro %s durante o upload de captura', async (caso) => {
  upload.mockImplementationOnce(async () => {
    if (caso === 'excluído') produtoExiste = false;
    else produto.cadastro_status = caso;
    return { ok: true, chave: novaChave };
  });
  const res = await trocarFrente();
  expect(res.status).toBe(caso === 'excluído' ? 404 : 409);
  expect(upload).toHaveBeenCalledOnce();
  expect(consultar.mock.calls.some(([, sql]) => sql.includes('FOR UPDATE'))).toBe(true);
  expect(capturas[0].chave).toBe(foto('frente'));
  expect(remover).not.toHaveBeenCalled();
});


it.each([
  { caso: 'outro campo inválido', status: 422 },
  { caso: 'formato incompatível', status: 422 },
  { caso: 'escrita', status: 400 },
  { caso: 'leitura', status: 400 },
] as const)('POST preserva a capa compartilhada após falha de $caso', async ({ caso, status }) => {
  const compartilhada = prepararChavesCompartilhadas();
  if (caso === 'escrita' || caso === 'leitura') falhaCriacao = caso;
  const resposta = await criarProdutoViaApi(new NextRequest('https://exemplo.test/api/produtos', {
    method: 'POST',
    body: JSON.stringify({
      marca: 'Exemplo', nome: 'Solar', fotoFrenteChave: compartilhada,
      fotoLadoChave: caso === 'outro campo inválido' ? foto('inexistente') : foto('lateral_esquerda'),
      ...(caso === 'formato incompatível' ? { glbChave: compartilhada } : {}),
    }),
  }));

  expect(resposta.status).toBe(status);
  expect(remover).not.toHaveBeenCalled();
  const catalogo = await carregarCatalogo(slug);
  const url = catalogo?.produtos.find((p) => p.id === idSobrevivente)?.urlFotoFrente;
  expect(url).toBe(`https://fotos.exemplo.test/${compartilhada}`);
  const arquivo = await lerArquivo(new NextRequest(url!), { params: Promise.resolve({ chave: compartilhada }) });
  expect(arquivo.status).toBe(200);
});
