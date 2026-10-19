// Rota publica para coleta de eventos anonimos no catalogo
// POST /api/eventos
// Resposta 204 para sucesso e robos; 400 para corpo invalido; 429 para taxa excedida; 404 para loja inexistente ou indisponivel.

import { NextRequest } from 'next/server';
import { resolverDestinoHost } from '@/lib/host';
import { obterDisponibilidadeLojaPorSlug } from '@provotica/db';
import { obterDependenciasBilling } from '@/lib/billing';
import { acessoDaAssinatura } from '@provotica/billing';
import {
  ehRobo,
  validarCorpo,
  criarLimitador,
} from '@/lib/eventos-guarda';
import * as db from '@provotica/db';

export const dynamic = 'force-dynamic';

// Limites em memoria conforme o briefing:
// 60 req/min por origem (IP) e 600 req/min por loja
export const limitadorOrigem = criarLimitador({ janelaMs: 60_000, max: 60 });
export const limitadorLoja = criarLimitador({ janelaMs: 60_000, max: 600 });

interface CacheLojaItem {
  lojaId: string;
  disponivel: boolean;
  expiraEm: number;
}
const cacheLojas = new Map<string, CacheLojaItem>();

export function limparLimitadores(): void {
  limitadorOrigem.limpar();
  limitadorLoja.limpar();
  cacheLojas.clear();
}

async function resolverLojaAtiva(slug: string): Promise<{ lojaId: string; disponivel: boolean } | null> {
  const agora = Date.now();
  const emCache = cacheLojas.get(slug);
  if (emCache && emCache.expiraEm > agora) {
    return emCache;
  }

  const info = await obterDisponibilidadeLojaPorSlug(slug);
  if (!info) {
    return null;
  }

  const deps = obterDependenciasBilling();
  const acesso = acessoDaAssinatura(info.assinatura as any, deps.agora());
  const disponivel = acesso === 'liberado' || acesso === 'painel_bloqueado';

  const resultado = {
    lojaId: info.lojaId,
    disponivel,
    expiraEm: agora + 15_000,
  };
  cacheLojas.set(slug, resultado);
  return resultado;
}

export async function HEAD(request: NextRequest): Promise<Response> {
  // Metodo HEAD e tratado como robo e retorna 204 silencioso sem processar
  return new Response(null, { status: 204 });
}

export async function POST(request: NextRequest): Promise<Response> {
  const userAgent = request.headers.get('user-agent');

  // Filtro de robos: responde 204 imediatamente e nao contabiliza
  if (ehRobo(userAgent, request.headers, request.method)) {
    return new Response(null, { status: 204 });
  }

  // Limitacao de taxa por origem (IP) em memoria:
  // IP obtido de x-forwarded-for usado apenas como chave do mapa, nunca logado nem gravado
  const xForwardedFor = request.headers.get('x-forwarded-for');
  const ipOrigem = xForwardedFor
    ? xForwardedFor.split(',')[0].trim()
    : request.headers.get('x-real-ip') || 'origem_padrao';

  if (!limitadorOrigem.consumir(ipOrigem)) {
    return new Response('Limite de requisicoes por minuto excedido', {
      status: 429,
    });
  }

  // A loja e descoberta unicamente pelo host, nunca pelo corpo
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');
  const destino = resolverDestinoHost(host);

  if (destino.tipo !== 'loja' || !destino.slug) {
    return new Response('Loja nao encontrada', { status: 404 });
  }

  // Verifica se a loja existe e se esta no ar (disponibilidade de assinatura)
  let lojaId: string;
  try {
    const lojaResolvida = await resolverLojaAtiva(destino.slug);
    if (!lojaResolvida) {
      return new Response('Loja nao encontrada', { status: 404 });
    }

    if (!lojaResolvida.disponivel) {
      return new Response('Loja indisponivel', { status: 404 });
    }

    lojaId = lojaResolvida.lojaId;
  } catch {
    return new Response('Loja nao encontrada', { status: 404 });
  }

  // Validacao de tamanho do corpo (limite maximo de 1 KB)
  const contentLength = request.headers.get('content-length');
  if (contentLength && parseInt(contentLength, 10) > 1024) {
    return new Response('Corpo da requisicao excede 1 KB', { status: 400 });
  }

  let textoCorpo = '';
  try {
    textoCorpo = await request.text();
  } catch {
    return new Response('Falha ao ler o corpo da requisicao', { status: 400 });
  }

  if (Buffer.byteLength(textoCorpo, 'utf-8') > 1024) {
    return new Response('Corpo da requisicao excede 1 KB', { status: 400 });
  }

  let json: unknown;
  try {
    json = JSON.parse(textoCorpo);
  } catch {
    return new Response('JSON invalido', { status: 400 });
  }

  // Validacao estrita do conteudo (sem campos extras, tipo valido, produtoId e termo validados)
  const validacao = validarCorpo(json);
  if (!validacao.valido || !validacao.dados) {
    return new Response(validacao.erro || 'Corpo invalido', { status: 400 });
  }

  // Limitacao de taxa por loja
  if (!limitadorLoja.consumir(lojaId)) {
    return new Response('Limite de requisicoes da loja excedido', {
      status: 429,
    });
  }

  // Gravacao segura via registrarEvento de @provotica/db
  try {
    const fnRegistrar = (db as any).registrarEvento;
    if (typeof fnRegistrar === 'function') {
      await fnRegistrar(lojaId, {
        tipo: validacao.dados.tipo,
        produtoId: validacao.dados.produtoId ?? null,
        termo: validacao.dados.termo ?? null,
      });
    }
  } catch (err: unknown) {
    // Falhas de banco nao quebram o catalogo: log sem dados pessoais e retorno 204
    const mensagem =
      err instanceof Error ? err.message : 'Falha interna do banco';
    console.error('Falha ao registrar evento:', mensagem);
  }

  return new Response(null, { status: 204 });
}
