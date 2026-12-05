import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import PainelPage from '@/app/(painel)/painel/page';
import type { CadastroResumo } from '@provotica/db';

const listarCadastros = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

vi.mock('@/lib/sessao', () => ({ exigirSessao: async () => ({ usuario: { id: 'lojista' } }) }));
vi.mock('@/lib/billing', () => ({ obterAcessoDaLoja: async () => ({ acesso: 'liberado' }) }));
vi.mock('@/lib/produtos-api', () => ({ obterArmazenamento: () => null }));
vi.mock('@provotica/db', () => ({
  listarCadastros,
  lojaDoUsuario: async () => ({ id: 'loja', nome: 'Ótica Exemplo', slug: 'exemplo' }),
  listarProdutos: async () => [],
  indicadoresDaLoja: async () => ({
    totais: { provasCamera: 0, provasFoto: 0, cliquesQueroEste: 0 },
    uso: { saldoCreditos: 10 },
  }),
}));

afterEach(() => vi.unstubAllEnvs());

function cadastro(status: CadastroResumo['status'], temGlb = false): CadastroResumo {
  return { id: 'armacao', marca: 'Exemplo', nome: 'Solar', status, fotosCapturadas: 5, temGlb, fotoFrenteChave: null, criadoEm: new Date('2026-12-01') };
}

async function painel(flag: string, cadastros: CadastroResumo[]) {
  vi.stubEnv('GERAR_3D_HABILITADO', flag);
  listarCadastros.mockResolvedValue(cadastros);
  return renderToStaticMarkup(await PainelPage());
}

it('com a flag desligada, leva a cadastrar e publicar e encerra após a primeira publicação', async () => {
  const vazio = await painel('nao', []);
  expect(vazio).toContain('1 de 3 passos concluídos');
  expect(vazio).toContain('Cadastrar a primeira armação');
  expect(vazio).not.toMatch(/a IA|Gerar o 3D|10 de boas-vindas/);

  const fichaCompleta = await painel('nao', [cadastro('fotos_ok')]);
  expect(fichaCompleta).toContain('2 de 3 passos concluídos');
  expect(fichaCompleta).toMatch(/Publicar na loja.*href="\/painel\/armacoes"[^>]*>Continuar/);
  expect(fichaCompleta).not.toContain('filtro=prontas');

  const publicada = await painel('nao', [cadastro('publicada')]);
  expect(publicada).not.toContain('Vamos colocar sua loja no ar');
});

it('com a flag ligada, exige um GLB no passo de geração e preserva o link para publicar', async () => {
  const apenasFotos = await painel('sim', [cadastro('publicada')]);
  expect(apenasFotos).toContain('2 de 4 passos concluídos');
  expect(apenasFotos).toMatch(/Gerar o 3D.*href="\/painel\/armacoes"[^>]*>Continuar/);

  const pronta = await painel('sim', [cadastro('pronta', true)]);
  expect(pronta).toMatch(/Publicar na loja.*href="\/painel\/armacoes\?filtro=prontas"[^>]*>Continuar/);

  const publicada = await painel('sim', [cadastro('publicada', true)]);
  expect(publicada).not.toContain('Vamos colocar sua loja no ar');
});

it('com 3D ligado, oferece a publicação da armação com GLB mesmo se outra já está publicada só com fotos', async () => {
  const cadastros = [cadastro('publicada'), { ...cadastro('pronta', true), id: 'segunda-armacao' }];
  const html = await painel('sim', cadastros);
  expect(html).toContain('3 de 4 passos concluídos');
  expect(html).toMatch(/Publicar na loja.*href="\/painel\/armacoes\?filtro=prontas"[^>]*>Continuar/);
  expect(await painel('nao', cadastros)).not.toContain('Vamos colocar sua loja no ar');
});
