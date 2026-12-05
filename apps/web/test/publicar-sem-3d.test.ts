import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { POST } from '@/app/api/cadastro-guiado/[id]/publicar/route';
import { POST as capturar } from '@/app/api/cadastro-guiado/[id]/captura/route';
import { carregarCatalogo } from '@/lib/catalogo-publico';
import LojaPage from '@/app/(loja)/loja-site/[slug]/page';
import ProdutoPage, { generateMetadata } from '@/app/(loja)/loja-site/[slug]/p/[id]/page';
import { obterDependenciasBilling } from '@/lib/billing';

const { lojaId, produtoId, slug, sessao, consultar, remover, novaChave } = vi.hoisted(() => ({
  lojaId: '00000000-0000-4000-8000-000000000001',
  produtoId: '00000000-0000-4000-8000-000000000002',
  slug: 'otica-exemplo',
  sessao: vi.fn(),
  consultar: vi.fn(),
  remover: vi.fn(),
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
vi.mock('@/lib/foto-upload', () => ({ guardarFotoDoCorpo: async () => ({ ok: true, chave: novaChave }) }));
vi.mock('@provotica/storage', () => ({
  criarArmazenamento: () => ({ remover, urlPublica: (chave: string) => `https://fotos.exemplo.test/${chave}` }),
}));
vi.mock('../../../packages/db/src/connection', () => ({
  resolverLojaPorSlug: async (endereco: string) => endereco === slug ? { id: lojaId } : null,
  withLoja: (id: string, executar: (sql: unknown) => unknown) => (
    executar((sql: TemplateStringsArray, ...valores: unknown[]) => consultar(id, sql.join('?'), valores))
  ),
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
  foto_frente_chave: null as string | null,
  foto_lado_chave: null as string | null,
};
const publicar = () => POST(
  new NextRequest(`https://exemplo.test/api/cadastro-guiado/${produtoId}/publicar`, { method: 'POST' }),
  { params: Promise.resolve({ id: produtoId }) },
);

let produto: typeof cadastro;
let capturas: { posicao: string; chave: string; chave_tratada: string | null }[];
let escritas: number;
let falhaCaptura: 'antes' | 'depois' | 'indefinida' | null;
const trocarFrente = () => capturar(
  new NextRequest(`https://exemplo.test/api/cadastro-guiado/${produtoId}/captura?posicao=frente`, { method: 'POST' }),
  { params: Promise.resolve({ id: produtoId }) },
);

beforeEach(() => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'nao');
  sessao.mockResolvedValue({ ok: true, loja: { id: lojaId } });
  produto = { ...cadastro };
  capturas = POSICOES_FOTO.map((posicao) => ({ posicao, chave: foto(posicao), chave_tratada: null }));
  escritas = 0;
  falhaCaptura = null;
  remover.mockReset().mockResolvedValue(undefined);
  consultar.mockImplementation(async (loja: string, consulta: string, valores: string[]) => {
    const sql = consulta.trim().replace(/\s+/g, ' ');
    if (sql.includes('FROM lojas')) return [{ id: lojaId, nome: 'Ótica Exemplo', slug, whatsapp: '551100000000' }];
    if (sql.includes('FROM assinaturas')) return [{ loja_id: lojaId, status: 'ativa', periodo_fim: '2026-12-31' }];
    if (sql.includes('FROM configuracoes_loja')) return [];
    if (sql.includes('FROM produto_fotos')) return [];
    if (loja !== produto.loja_id) return [];
    if (sql.startsWith('INSERT INTO produto_capturas')) {
      if (falhaCaptura === 'antes') throw Object.assign(new Error('captura rejeitada pelo banco'), { code: '23503' });
      if (falhaCaptura === 'indefinida') throw new Error('resposta do banco perdida');
      const [, , posicao, chave] = valores;
      capturas = capturas.map((c) => c.posicao === posicao ? { posicao, chave, chave_tratada: null } : c);
      if (falhaCaptura === 'depois') throw new Error('resposta do banco perdida');
      return [];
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
      if (sql.includes("cadastro_status = 'publicada'") && produto.cadastro_status !== 'publicada') return [];
      return [{ ...produto }];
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

it('mantém a capa quando a publicação ocorre durante a limpeza da foto anterior e a limpeza falha', async () => {
  const arquivos = new Set([foto('frente'), novaChave]);
  let statusPublicacao = 0;
  remover.mockImplementation(async (chaves: string[]) => {
    if (chaves.includes(foto('frente'))) {
      statusPublicacao = (await publicar()).status;
      throw new Error('storage indisponível para remover a anterior');
    }
    chaves.forEach((chave) => arquivos.delete(chave));
  });

  const resposta = await trocarFrente();
  expect(statusPublicacao).toBe(200);
  expect(resposta.status).toBe(201);
  expect(arquivos.has(novaChave)).toBe(true);
  expect(remover).toHaveBeenCalledExactlyOnceWith([foto('frente')]);
  await expect(carregarCatalogo(slug)).resolves.toMatchObject({
    produtos: [{ urlFotoFrente: `https://fotos.exemplo.test/${novaChave}` }],
  });
});

it('remove o upload rejeitado quando a captura nova não é referenciada', async () => {
  falhaCaptura = 'antes';
  await expect(trocarFrente()).rejects.toThrow('captura rejeitada pelo banco');
  expect(remover).toHaveBeenCalledExactlyOnceWith([novaChave]);
  expect(capturas[0].chave).toBe(foto('frente'));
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
