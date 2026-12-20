import { getSqlApp, getSqlOwner } from '@provotica/db';
import { gerar3dHabilitado } from './gerar-3d';

export type NivelStatus = 'operacional' | 'indisponivel' | 'em_breve';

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

function rotuloPorStatus(status: NivelStatus): string {
  if (status === 'operacional') return 'Operacional';
  if (status === 'em_breve') return 'Em breve';
  return 'Indisponível';
}

export async function consultarStatusServicos(): Promise<RelatorioStatusEmpresas> {
  const banco = await sondarBanco();
  const statusBanco: NivelStatus = banco.ok ? 'operacional' : 'indisponivel';
  const detalheBanco = banco.ok
    ? `Latência ${banco.latenciaMs} ms`
    : banco.configurado
      ? 'Falha na conexão com o banco de dados'
      : 'Banco não configurado neste ambiente';

  // Servico que ainda nao existe aparece como "Em breve", nunca como operacional.
  // Quem lancar embed ou console troca a linha pela sondagem real.
  const emBreve = (id: ComponenteStatus['id'], nome: string): ComponenteStatus => ({
    id,
    nome,
    status: 'em_breve',
    rotulo: rotuloPorStatus('em_breve'),
    detalhe: 'Ainda não lançado',
    latenciaMs: 0,
  });

  // A API publica, a fila e os webhooks dependem da mesma geracao de 3D e do mesmo banco.
  const geracao3d = (id: ComponenteStatus['id'], nome: string): ComponenteStatus =>
    gerar3dHabilitado()
      ? { id, nome, status: statusBanco, rotulo: rotuloPorStatus(statusBanco), detalhe: detalheBanco, latenciaMs: banco.latenciaMs }
      : emBreve(id, nome);

  const componentes: ComponenteStatus[] = [
    geracao3d('api_3d', 'API de geração de 3D'),
    geracao3d('fila_3d', 'Fila de produção de 3D'),
    emBreve('embed_cdn', 'Embed do provador (CDN)'),
    geracao3d('webhooks', 'Webhooks'),
    emBreve('console', 'Console'),
  ];

  return {
    geral: {
      status: statusBanco,
      titulo: banco.ok ? 'Nenhum problema detectado' : 'Indisponibilidade parcial',
    },
    verificadoEm: new Date().toISOString(),
    componentes,
    incidentes: banco.ok
      ? []
      : [{ titulo: `Banco de dados: ${detalheBanco}`, status: 'indisponivel', rotulo: 'Em investigação' }],
  };
}
