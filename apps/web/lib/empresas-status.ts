import { access } from 'node:fs/promises';
import path from 'node:path';
import { getSqlApp, getSqlOwner } from '@provotica/db';

export type NivelStatus = 'operacional' | 'degradado' | 'indisponivel';

export interface ComponenteStatus {
  id: 'api_3d' | 'fila_3d' | 'embed_cdn' | 'webhooks' | 'console';
  nome: string;
  status: NivelStatus;
  rotulo: string;
  detalhe: string;
  latenciaMs: number;
}

export interface IncidenteStatus {
  titulo: string;
  status: NivelStatus;
  rotulo: string;
}

export interface RelatorioStatusEmpresas {
  geral: {
    status: NivelStatus;
    titulo: string;
  };
  verificadoEm: string;
  componentes: ComponenteStatus[];
  incidentes: IncidenteStatus[];
}

interface SondagemBanco {
  ok: boolean;
  configurado: boolean;
  latenciaMs: number;
}

async function sondarBanco(): Promise<SondagemBanco> {
  const temUrl = Boolean(process.env.DATABASE_URL_APP || process.env.DATABASE_URL);
  if (!temUrl) {
    return { ok: false, configurado: false, latenciaMs: 0 };
  }
  const inicio = Date.now();
  try {
    const sql = process.env.DATABASE_URL_APP ? getSqlApp() : getSqlOwner();
    await Promise.race([
      sql`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
    ]);
    return { ok: true, configurado: true, latenciaMs: Date.now() - inicio };
  } catch {
    return { ok: false, configurado: true, latenciaMs: Date.now() - inicio };
  }
}

async function sondarAssetsEmbed(): Promise<{ ok: boolean; latenciaMs: number }> {
  const inicio = Date.now();
  try {
    const caminhoWorker = path.join(process.cwd(), 'public', 'tryon', 'worker.js');
    await access(caminhoWorker);
    return { ok: true, latenciaMs: Date.now() - inicio };
  } catch {
    return { ok: false, latenciaMs: Date.now() - inicio };
  }
}

function rotuloPorStatus(status: NivelStatus): string {
  if (status === 'operacional') return 'Operacional';
  if (status === 'degradado') return 'Degradado';
  return 'Indisponível';
}

export async function consultarStatusServicos(): Promise<RelatorioStatusEmpresas> {
  const [banco, embed] = await Promise.all([sondarBanco(), sondarAssetsEmbed()]);

  const statusBanco: NivelStatus = banco.ok
    ? 'operacional'
    : banco.configurado
      ? 'indisponivel'
      : 'degradado';

  const detalheBanco = banco.ok
    ? `Latência ${banco.latenciaMs} ms`
    : banco.configurado
      ? 'Falha na conexão com o banco de dados'
      : 'Banco não configurado neste ambiente';

  const statusEmbed: NivelStatus = embed.ok ? 'operacional' : 'degradado';
  const detalheEmbed = embed.ok
    ? `Assets prontos (${embed.latenciaMs} ms)`
    : 'Assets do provador indisponíveis localmente';

  const componentes: ComponenteStatus[] = [
    {
      id: 'api_3d',
      nome: 'API de geração de 3D',
      status: statusBanco,
      rotulo: rotuloPorStatus(statusBanco),
      detalhe: detalheBanco,
      latenciaMs: banco.latenciaMs,
    },
    {
      id: 'fila_3d',
      nome: 'Fila de produção de 3D',
      status: statusBanco,
      rotulo: rotuloPorStatus(statusBanco),
      detalhe: detalheBanco,
      latenciaMs: banco.latenciaMs,
    },
    {
      id: 'embed_cdn',
      nome: 'Embed do provador (CDN)',
      status: statusEmbed,
      rotulo: rotuloPorStatus(statusEmbed),
      detalhe: detalheEmbed,
      latenciaMs: embed.latenciaMs,
    },
    {
      id: 'webhooks',
      nome: 'Webhooks',
      status: statusBanco,
      rotulo: rotuloPorStatus(statusBanco),
      detalhe: detalheBanco,
      latenciaMs: banco.latenciaMs,
    },
    {
      id: 'console',
      nome: 'Console',
      status: statusBanco,
      rotulo: rotuloPorStatus(statusBanco),
      detalhe: detalheBanco,
      latenciaMs: banco.latenciaMs,
    },
  ];

  const temIndisponivel = componentes.some((c) => c.status === 'indisponivel');
  const temDegradado = componentes.some((c) => c.status === 'degradado');

  const statusGeral: NivelStatus = temIndisponivel
    ? 'indisponivel'
    : temDegradado
      ? 'degradado'
      : 'operacional';

  const tituloGeral =
    statusGeral === 'operacional'
      ? 'Todos os serviços operacionais'
      : statusGeral === 'degradado'
        ? 'Degradação parcial'
        : 'Indisponibilidade parcial';

  const incidentes: IncidenteStatus[] = componentes
    .filter((c) => c.status !== 'operacional')
    .map((c) => ({
      titulo: `${c.nome}: ${c.detalhe}`,
      status: c.status,
      rotulo: c.status === 'indisponivel' ? 'Em investigação' : 'Em monitoramento',
    }));

  return {
    geral: {
      status: statusGeral,
      titulo: tituloGeral,
    },
    verificadoEm: new Date().toISOString(),
    componentes,
    incidentes,
  };
}
