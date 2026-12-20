import { NextResponse, after } from 'next/server';
import { verificarDominio } from '@/lib/api-publica';
import * as db from '@provotica/db';
import { autorizarConsole } from '@/lib/console-empresa';
import {
  criarWebhook,
  rotacionarSegredoWebhook,
  reenviarEntrega,
} from '@/lib/webhooks-empresa';
import {
  enviarArmacao,
  concluirEnvio,
  lerEnvio,
  ErroApi,
} from '@/lib/api-publica';
import { gerar3dHabilitado } from '@/lib/gerar-3d';

const recursos = new Map<string, db.RecursoConsoleEmpresa>([
  ['criar', 'chaves'],
  ['revogar', 'chaves'],
  ['adicionar', 'dominios'],
  ['verificar', 'dominios'],
  ['remover', 'dominios'],
  ['webhook', 'webhooks'],
  ['excluir', 'webhooks'],
  ['rotacionar', 'webhooks'],
  ['reenviar', 'webhooks'],
  ['enviar', 'jobs'],
  ['reprocessar', 'jobs'],
]);
const erro = (erro: string, status = 400) =>
  NextResponse.json({ erro }, { status });
const sucesso = (segredo?: string) =>
  NextResponse.json(
    { ok: true, segredo },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
export async function POST(
  req: Request,
  { params }: { params: Promise<{ acao: string }> },
) {
  const { acao } = await params;
  const recurso = recursos.get(acao);
  if (!recurso) return erro('Ação desconhecida.', 404);
  const a = await autorizarConsole(recurso);
  if (a instanceof NextResponse) return a;
  const { empresaId: e, ambiente } = a;
  // Cabeçalhos personalizados exigem preflight e impedem envios de formulários de outra origem.
  if (req.headers.get('x-console') !== e + ':' + ambiente)
    return erro('Conta ou ambiente mudou. Atualize a página.', 409);
  try {
    if (acao === 'enviar') {
      const job = await enviarArmacao(a, await lerEnvio(req));
      after(() => concluirEnvio(job));
      return sucesso();
    }
    const form = await req.formData();
    const campo = (nome: string) => String(form.get(nome) ?? '').trim();
    const id = campo('id');
    const marcaId = campo('marca') || undefined;
    const ausente = () => erro('Registro indisponível.', 404);
    switch (acao) {
      case 'criar': {
        const tipo = campo('tipo');
        if (tipo !== 'secreta' && tipo !== 'publicavel')
          return erro('Tipo inválido.');
        return sucesso(
          (
            await db.criarChaveApi(e, {
              tipo,
              nome: campo('nome'),
              ambiente,
              marcaId,
            })
          ).chave,
        );
      }
      case 'revogar':
        if (
          !(await db.listarChavesApi(e, ambiente)).some(
            (c) => c.id === id && !c.revogadaEm,
          )
        )
          return ausente();
        await db.revogarChaveApi(e, id);
        break;
      case 'adicionar':
        await db.adicionarDominio(e, {
          dominio: campo('dominio'),
          ambiente,
          marcaId,
        });
        break;
      case 'verificar':
      case 'remover': {
        const d = (await db.listarDominios(e, ambiente)).find(
          (d) => d.id === id,
        );
        if (!d) return ausente();
        if (acao === 'remover') {
          await db.removerDominio(e, id);
          break;
        }
        if (!(await verificarDominio(e, id))?.verificadoEm)
          return erro('Registro TXT ainda não encontrado.');
        break;
      }
      case 'webhook': {
        const w = await criarWebhook(e, {
          url: campo('url'),
          eventos: form.getAll('evento').map(String),
          ambiente,
        });
        return w.ok
          ? sucesso(w.segredo)
          : erro('Confira a URL HTTPS e os eventos.');
      }
      case 'rotacionar':
      case 'excluir':
        if (
          !(await db.selecionarWebhooks(e, ambiente)).some((w) => w.id === id)
        )
          return ausente();
        if (acao === 'rotacionar')
          return sucesso((await rotacionarSegredoWebhook(e, id))!.segredo);
        await db.removerWebhook(e, id);
        break;
      case 'reenviar':
        if (
          !(
            await db.listarEntregasWebhook(e, { ambiente, entregaId: id })
          ).some((d) => d.status === 'falhou')
        )
          return ausente();
        if (!(await reenviarEntrega(e, id))) return ausente();
        break;
      case 'reprocessar': {
        const j = await db.obterJob3d(e, id);
        if (!j || j.ambiente !== ambiente || j.status !== 'failed')
          return ausente();
        if (!gerar3dHabilitado()) return erro('Geração indisponível.', 503);
        const novo = await db.criarJob3dComFranquia(e, j);
        if (!novo.ok) return erro(novo.erro, 402);
        after(() => concluirEnvio(novo.job));
        break;
      }
    }
    return sucesso();
  } catch (ex) {
    if (ex instanceof ErroApi) return erro(ex.message, ex.status);
    return erro(
      'Não foi possível concluir. Confira os dados e tente novamente.',
    );
  }
}
