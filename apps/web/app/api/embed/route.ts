import {
  resolverChaveApi,
  withEmpresa,
  obterModeloArmacao,
} from '@provotica/db';
import { validarSku } from '@provotica/shared';
import { criarArmazenamento } from '@provotica/storage';
import { obterEstilo } from '@/lib/embed-dados';

const negar = () =>
  new Response(null, {
    status: 403,
    headers: { 'Content-Security-Policy': "frame-ancestors 'none'" },
  });

async function acesso(req: Request) {
  const p = new URL(req.url).searchParams;
  const origem = p.get('origin') ?? '';
  const sku = p.get('sku') ?? '';
  if (!URL.canParse(origem) || !validarSku(sku)) return;
  const url = new URL(origem);
  if (
    url.origin !== origem ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && url.hostname.endsWith('.localhost')))
  )
    return;
  if (!p.has('frame') && req.headers.get('origin') !== origem) return;
  const chave = await resolverChaveApi(p.get('key') ?? '');
  if (!chave || chave.tipo !== 'publicavel') return;
  const { empresaId, ambiente } = chave;
  const ok = await withEmpresa(empresaId, async (tx) => {
    const [row] =
      await tx`SELECT 1 FROM empresa_dominios d JOIN empresas e ON e.id=d.empresa_id
      JOIN empresa_chaves_api c ON c.empresa_id=d.empresa_id AND c.id=${chave.id} AND c.revogada_em IS NULL AND c.marca_id IS NOT DISTINCT FROM d.marca_id WHERE d.empresa_id=${empresaId} AND d.ambiente=${ambiente} AND dominio=${url.hostname}
      AND verificado_em IS NOT NULL AND e.status <> 'suspensa'`;
    return !!row;
  });
  if (!ok) return;
  const headers = {
    'Access-Control-Allow-Origin': origem,
    Vary: 'Origin',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': 'frame-ancestors ' + origem,
    'Referrer-Policy': 'no-referrer',
  };
  return { empresaId, ambiente, sku, origem, headers, p };
}

export async function GET(req: Request) {
  const ctx = await acesso(req);
  if (!ctx) return negar();
  const { empresaId, ambiente, sku, origem, headers, p } = ctx;
  const estilo = await obterEstilo(empresaId);
  if (!p.has('frame')) return Response.json(estilo, { headers });
  const { glbChave } = await obterModeloArmacao(empresaId, ambiente, sku);
  const modelo = glbChave ? criarArmazenamento().urlPublica(glbChave) : null;
  const dados = JSON.stringify({ estilo, sku, origem, modelo }).replaceAll(
    '<',
    '\\u003c',
  );
  return new Response(
    `<!doctype html><html lang="${estilo.idioma}"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Provótica</title>
    <style>
    body{margin:0;font:16px system-ui;color:#192647;text-align:center;display:grid;align-content:center;min-height:100dvh}
    main{padding:20px}button{font:inherit;font-weight:600;cursor:pointer;padding:13px 20px;border:0;border-radius:12px;margin:5px}
    #close{position:fixed;top:6px;right:6px;z-index:2}#stage{position:relative;height:54dvh;overflow:hidden}
    #stage canvas{width:100%;height:100%;object-fit:contain}input[type=range]{vertical-align:middle;width:55%}
    footer,p{font-size:14px;color:#4a5872}footer{padding-bottom:12px}
    </style>
    <body><script type="application/json" id="data">${dados}</script><script src="/tryon/embed.js" defer></script></body></html>`,
    { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

export async function POST(req: Request) {
  const ctx = await acesso(req);
  if (!ctx || ctx.p.has('frame')) return negar();
  const { empresaId, ambiente, origem, sku, headers, p } = ctx;
  const tipo = p.get('event') ?? '';
  const sessao = p.get('session') ?? '';
  if (
    !['visita', 'abertura', 'prova', 'conversao'].includes(tipo) ||
    !/^[a-f0-9]{32}$/.test(sessao)
  )
    return negar();
  await withEmpresa(empresaId, async (tx) => {
    await tx`INSERT INTO embed_eventos (empresa_id,ambiente,sessao,origem,sku,tipo)
      VALUES (${empresaId},${ambiente},${sessao},${origem},${sku},${tipo})`;
    if (tipo === 'prova' && ambiente === 'live') {
      await tx`UPDATE empresas SET provas_usadas_mes=CASE WHEN uso_competencia<competencia_atual() THEN 1 ELSE provas_usadas_mes+1 END,
        armacoes_usadas_mes=CASE WHEN uso_competencia<competencia_atual() THEN 0 ELSE armacoes_usadas_mes END,
        uso_competencia=competencia_atual() WHERE id=${empresaId}`;
    }
  });
  return new Response(null, { status: 204, headers });
}
