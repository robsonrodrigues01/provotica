import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { POST } from '@/app/api/cadastro-guiado/[id]/publicar/route';
import { carregarCatalogo } from '@/lib/catalogo-publico';
import LojaPage from '@/app/(loja)/loja-site/[slug]/page';
import ProdutoPage, { generateMetadata } from '@/app/(loja)/loja-site/[slug]/p/[id]/page';
import { obterDependenciasBilling } from '@/lib/billing';

const { lojaId, produtoId, slug, sessao, consultar } = vi.hoisted(() => ({
  lojaId: '00000000-0000-4000-8000-000000000001',
  produtoId: '00000000-0000-4000-8000-000000000002',
  slug: 'otica-exemplo',
  sessao: vi.fn(),
  consultar: vi.fn(),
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
vi.mock('@provotica/storage', () => ({
  criarArmazenamento: () => ({ urlPublica: (chave: string) => `https://fotos.exemplo.test/${chave}` }),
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

beforeEach(() => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'nao');
  sessao.mockResolvedValue({ ok: true, loja: { id: lojaId } });
  produto = { ...cadastro };
  capturas = POSICOES_FOTO.map((posicao) => ({ posicao, chave: foto(posicao), chave_tratada: null }));
  escritas = 0;
  consultar.mockImplementation(async (loja: string, consulta: string, valores: string[]) => {
    const sql = consulta.trim().replace(/\s+/g, ' ');
    if (sql.includes('FROM lojas')) return [{ id: lojaId, nome: 'Ótica Exemplo', slug, whatsapp: '551100000000' }];
    if (sql.includes('FROM assinaturas')) return [{ loja_id: lojaId, status: 'ativa', periodo_fim: '2026-12-31' }];
    if (sql.includes('FROM configuracoes_loja')) return [];
    if (sql.includes('FROM produto_fotos')) return [];
    if (loja !== produto.loja_id) return [];
    if (sql.includes('FROM produto_capturas')) return capturas.map((c) => ({ ...c }));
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
