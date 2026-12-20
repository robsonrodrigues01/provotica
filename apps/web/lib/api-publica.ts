// API publica /v1: autenticacao por chave secreta, limite por conta, erros em JSON e envio de armacoes.

import { createHash } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import { NextResponse } from 'next/server';
import {
  criarJob3dComFranquia,
  listarDominios,
  listarEmpresasComPendencias,
  listarJobs3dParados,
  marcarDominioVerificado,
  recusaDaConta,
  registrarChamadaApi,
  removerArmacaoEmpresa,
  resolverChaveApi,
  type DominioEmpresa,
  type Job3d,
} from '@provotica/db';
import {
  ANGULOS_API,
  ANGULOS_API_OBRIGATORIOS,
  LIMITE_FOTO_BYTES,
  ROTULO_ANGULO,
  detectarTipoArquivo,
  idPublicoJob3d,
  validarFichaParcial,
  validarSku,
  type AmbienteEmpresa,
} from '@provotica/shared';
import { chaveParaEmpresa, criarArmazenamento } from '@provotica/storage';
import { gerar3dHabilitado } from './gerar-3d';
import { processarJob3d } from './jobs-3d';
import { despacharWebhooks } from './webhooks-empresa';

// A Vercel recusa corpo acima de 4,5 MB antes de chegar aqui; o mesmo teto vale em qualquer ambiente.
export const LIMITE_ENVIO_BYTES = 4_500_000;

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
    readonly cabecalhos?: Record<string, string>,
  ) {
    super(mensagem);
  }
}

const RECUSAS = {
  conta_suspensa: ['account_suspended', 'Conta suspensa. Fale com a Provótica para reativar.'],
  contrato_inativo: ['contract_inactive', 'A conta ainda não tem contrato ativo. Use uma chave sk_test_.'],
  franquia_esgotada: ['quota_exceeded', 'A franquia de armações do mês acabou.'],
} as const;

const recusar = (motivo: keyof typeof RECUSAS) => new ErroApi(402, RECUSAS[motivo][0], RECUSAS[motivo][1]);

export interface ContaApi {
  empresaId: string;
  ambiente: AmbienteEmpresa;
}

async function autenticar(request: Request, envio: boolean): Promise<ContaApi> {
  const chave = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const resolvida = chave ? await resolverChaveApi(chave) : null;
  if (resolvida?.tipo !== 'secreta') {
    throw new ErroApi(
      401,
      'invalid_api_key',
      chave?.startsWith('pk_')
        ? 'Chaves pk_ são só para o embed. Use uma chave secreta sk_.'
        : 'Chave de API ausente, inválida ou revogada.',
    );
  }
  const { status, excedeu, esperarSegundos } = await registrarChamadaApi(resolvida);
  if (excedeu) {
    throw new ErroApi(429, 'rate_limited', 'Limite de chamadas por minuto excedido.', {
      'Retry-After': String(esperarSegundos),
    });
  }
  // Consultar e apagar exigem so que a conta nao esteja suspensa; enviar em producao exige contrato.
  const recusa = recusaDaConta(status, envio ? resolvida.ambiente : 'test');
  if (recusa) throw recusar(recusa);
  return { empresaId: resolvida.empresaId, ambiente: resolvida.ambiente };
}

/** Autentica a chamada e transforma qualquer falha em `{ error, message }`. */
export function rotaApi<P = unknown>(
  tratar: (conta: ContaApi, request: Request, params: P) => Promise<Response>,
  opcoes: { envio?: boolean } = {},
) {
  return async (request: Request, contexto: { params: Promise<P> }): Promise<Response> => {
    try {
      return await tratar(await autenticar(request, opcoes.envio ?? false), request, await contexto.params);
    } catch (err) {
      if (err instanceof ErroApi) {
        return NextResponse.json({ error: err.codigo, message: err.message }, { status: err.status, headers: err.cabecalhos });
      }
      console.error('Falha na API publica:', err);
      return NextResponse.json({ error: 'internal_error', message: 'Erro interno. Tente de novo.' }, { status: 500 });
    }
  };
}

/** Job no formato publico. O GLB so aparece depois de aprovado. */
export function jobPublico(job: Job3d) {
  return {
    id: idPublicoJob3d(job.id),
    sku: job.sku,
    status: job.status,
    ...(job.status === 'done' && { glb_url: criarArmazenamento().urlPublica(job.glbChave!) }),
    ...(job.status === 'failed' && { reason: job.motivoFalha }),
    watermark: job.marcaDagua,
    created_at: job.criadoEm,
  };
}

async function lerFormulario(request: Request): Promise<FormData> {
  const tipo = request.headers.get('content-type') ?? '';
  if (!tipo.startsWith('multipart/form-data')) {
    throw new ErroApi(400, 'invalid_request', 'Envie os campos como multipart/form-data.');
  }
  const pedacos: Uint8Array[] = [];
  let bytes = 0;
  for await (const pedaco of (request.body ?? []) as AsyncIterable<Uint8Array>) {
    bytes += pedaco.byteLength;
    if (bytes > LIMITE_ENVIO_BYTES) {
      throw new ErroApi(413, 'payload_too_large', 'O envio passa de 4,5 MB no total. Reduza as fotos.');
    }
    pedacos.push(pedaco);
  }
  try {
    return await new Response(Buffer.concat(pedacos), { headers: { 'content-type': tipo } }).formData();
  } catch {
    throw new ErroApi(400, 'invalid_request', 'Não foi possível ler o formulário enviado.');
  }
}

export interface EnvioArmacao {
  sku: string;
  /** Na ordem de ANGULOS_API; as 3 primeiras sao obrigatorias. */
  fotos: Buffer[];
  material?: string;
  frenteMm?: number;
  ponteMm?: number;
  hasteMm?: number;
}

/** Campos publicos -> envio. Aceita `photos`, `photos[]` e `photos[0]` (PHP), na ordem em que chegam. */
export async function lerEnvio(request: Request): Promise<EnvioArmacao> {
  const form = await lerFormulario(request);
  const fotos: Buffer[] = [];
  for (const [campo, valor] of form) {
    if (!/^photos(\[\d*\])?$/.test(campo)) continue;
    if (typeof valor === 'string') throw new ErroApi(422, 'invalid_photos', 'O campo photos precisa ser um arquivo.');
    fotos.push(Buffer.from(await valor.arrayBuffer()));
  }
  const texto = (campo: string) => {
    const v = form.get(campo);
    return typeof v === 'string' && v.trim() ? v.trim() : undefined;
  };
  const numero = (campo: string) => {
    const v = texto(campo);
    return v === undefined ? undefined : Number(v);
  };
  return {
    sku: texto('sku') ?? '',
    fotos,
    material: texto('material'),
    frenteMm: numero('lens_width_mm'),
    ponteMm: numero('bridge_mm'),
    hasteMm: numero('temple_mm'),
  };
}

const ARQUIVO = { jpeg: { ext: 'jpg', mime: 'image/jpeg' }, png: { ext: 'png', mime: 'image/png' } } as const;

/** Valida, guarda as fotos e cria o job em queued. Quem chama agenda `concluirEnvio`. Lanca ErroApi. */
export async function enviarArmacao(conta: ContaApi, envio: EnvioArmacao): Promise<Job3d> {
  if (!gerar3dHabilitado()) {
    throw new ErroApi(503, 'service_unavailable', 'A geração de 3D ainda não está disponível.');
  }
  const { sku, fotos, ...ficha } = envio;
  if (!validarSku(sku)) {
    throw new ErroApi(400, 'invalid_sku', 'Informe o sku com até 100 caracteres, sem barras.');
  }
  const { ok, erros } = validarFichaParcial(ficha);
  if (!ok) throw new ErroApi(400, 'invalid_request', Object.values(erros).join(' '));

  const invalidas = (mensagem: string) => new ErroApi(422, 'invalid_photos', mensagem);
  if (fotos.length < ANGULOS_API_OBRIGATORIOS.length) {
    const faltando = ANGULOS_API_OBRIGATORIOS.slice(fotos.length).map((a) => ROTULO_ANGULO[a]);
    throw invalidas(`Faltam fotos obrigatórias: ${faltando.join(', ')}.`);
  }
  if (fotos.length > ANGULOS_API.length) throw invalidas(`Envie no máximo ${ANGULOS_API.length} fotos.`);
  const vistos = new Set<string>();
  const arquivos = fotos.map((conteudo, i) => {
    const angulo = ANGULOS_API[i];
    const tipo = detectarTipoArquivo(new Uint8Array(conteudo.subarray(0, 16)));
    if (tipo !== 'jpeg' && tipo !== 'png') throw invalidas(`A foto "${ROTULO_ANGULO[angulo]}" não é um JPG ou PNG válido.`);
    if (conteudo.length > LIMITE_FOTO_BYTES) throw invalidas(`A foto "${ROTULO_ANGULO[angulo]}" passa do tamanho permitido.`);
    const digest = createHash('sha256').update(conteudo).digest('hex');
    if (vistos.has(digest)) throw invalidas(`A foto "${ROTULO_ANGULO[angulo]}" repete outra foto do envio.`);
    vistos.add(digest);
    return { posicao: angulo, conteudo, ...ARQUIVO[tipo], chave: chaveParaEmpresa(conta.empresaId, 'capturas', ARQUIVO[tipo].ext) };
  });

  const armazenamento = criarArmazenamento();
  const descartar = () => armazenamento.remover(arquivos.map((a) => a.chave)).catch((e) => console.error('Fotos sem dono:', e));
  let criado;
  try {
    await Promise.all(arquivos.map((a) => armazenamento.salvar(a.chave, a.conteudo, a.mime)));
    criado = await criarJob3dComFranquia(conta.empresaId, {
      ambiente: conta.ambiente,
      sku,
      nome: sku,
      ficha: {
        marca: null,
        modelo: sku,
        material: ficha.material ?? null,
        frenteMm: ficha.frenteMm ?? null,
        ponteMm: ficha.ponteMm ?? null,
        hasteMm: ficha.hasteMm ?? null,
      },
      fotos: arquivos.map(({ posicao, chave }) => ({ posicao, chave })),
    });
  } catch (err) {
    await descartar();
    throw err;
  }
  if (!criado.ok) {
    await descartar();
    throw recusar(criado.erro);
  }
  return criado.job;
}

/** Trabalho que roda depois da resposta (use com `after`). Se o processo cair, o cron retoma. */
export async function concluirEnvio(job: Job3d): Promise<void> {
  await processarJob3d(job.empresaId, job.id);
  await despacharWebhooks(job.empresaId);
}

/** Apaga a armacao, as fotos e os modelos do ambiente. Devolve false se o SKU nao existe. */
export async function removerArmacao({ empresaId, ambiente }: ContaApi, sku: string): Promise<boolean> {
  const chaves = await removerArmacaoEmpresa(empresaId, ambiente, sku);
  if (!chaves) return false;
  // O registro ja saiu: uma falha aqui deixa arquivo sem dono, nao armacao pela metade.
  await criarArmazenamento().remover(chaves).catch((e) => console.error('Arquivos sem dono:', chaves, e));
  return true;
}

/** Retoma jobs parados e envia webhooks vencidos de uma Empresa. */
export async function processarPendenciasEmpresa(empresaId: string, ate = Date.now() + 40_000): Promise<void> {
  if (gerar3dHabilitado()) {
    for (const jobId of await listarJobs3dParados(empresaId)) {
      if (Date.now() >= ate) return;
      await processarJob3d(empresaId, jobId);
    }
  }
  await despacharWebhooks(empresaId, { ate });
}

export async function processarPendenciasDeTodas(ate = Date.now() + 40_000): Promise<{ empresas: number; falhas: number }> {
  let falhas = 0;
  const empresas = await listarEmpresasComPendencias();
  for (const id of empresas) {
    if (Date.now() >= ate) break;
    await processarPendenciasEmpresa(id, ate).catch((err) => {
      falhas++;
      console.error(`Pendencias da Empresa ${id}:`, err);
    });
  }
  return { empresas: empresas.length, falhas };
}

/** Registro TXT que o cliente cria para provar a posse do dominio. */
export const registroTxtDominio = (d: Pick<DominioEmpresa, 'dominio' | 'token'>) => ({
  nome: `_provotica.${d.dominio}`,
  valor: `provotica-verificacao=${d.token}`,
});

/** Consulta o TXT e marca como verificado. Devolve o dominio no estado atual, ou null se nao existir. */
export async function verificarDominio(
  empresaId: string,
  dominioId: string,
  consultar: (nome: string) => Promise<string[][]> = resolveTxt,
): Promise<DominioEmpresa | null> {
  const dominio = (await listarDominios(empresaId)).find((d) => d.id === dominioId);
  if (!dominio) return null;
  const { nome, valor } = registroTxtDominio(dominio);
  const registros = await consultar(nome).catch(() => []);
  return registros.some((partes) => partes.join('') === valor) ? marcarDominioVerificado(empresaId, dominioId) : dominio;
}
