import { withEmpresa } from "@provotica/db";

export function equipe(id: string) {
  return withEmpresa(
    id,
    (sql) => sql`
    SELECT id,email,papel,status,user_id FROM empresa_membros
    WHERE status <> 'revogado' ORDER BY email`,
  );
}
export function marcas(id: string, ambiente: string) {
  return withEmpresa(id, async (sql) => {
    const [empresa] = await sql`SELECT fatura_unica,max_marcas FROM empresas`;
    const lista = await sql`
      SELECT m.id,m.nome,m.cnpj,m.status,
        (SELECT count(*) FROM empresa_chaves_api WHERE marca_id=m.id AND ambiente=${ambiente} AND revogada_em IS NULL) chaves,
        (SELECT string_agg(dominio, ', ') FROM empresa_dominios WHERE marca_id=m.id AND ambiente=${ambiente}) dominios
      FROM empresa_marcas m ORDER BY m.nome`;
    return { empresa, lista };
  });
}
export function faturamento(id: string) {
  return withEmpresa(id, async (sql) => {
    const [empresa] = await sql`
      SELECT razao_social,cnpj,forma_cobranca,armacoes_usadas_mes,provas_usadas_mes,
        limite_armacoes_mes,limite_provas_mes FROM empresas`;
    const faturas = await sql`
      SELECT id,to_char(referencia,'MM/YYYY') mes,valor_centavos,status,documento_url,consumo
      FROM empresa_faturas ORDER BY referencia DESC`;
    return { empresa, faturas };
  });
}

export function periodo(valor?: string | null) {
  return valor === "7" || valor === "90" ? Number(valor) : 30;
}

export function uso(id: string, ambiente: string, dias: number) {
  return withEmpresa(id, async (sql) => {
    const eventos = sql`SELECT tipo,sessao,sku,origem, (criado_em AT TIME ZONE 'America/Sao_Paulo')::date dia
      FROM embed_eventos WHERE ambiente=${ambiente} AND criado_em >=
      (((now() AT TIME ZONE 'America/Sao_Paulo')::date - ${dias - 1}::int)::timestamp AT TIME ZONE 'America/Sao_Paulo')
      AND criado_em <= now()`;
    const [totais] = await sql`
      WITH sessoes AS (
        SELECT origem,sessao,bool_or(tipo='abertura') abriu,count(*) FILTER(WHERE tipo='prova') provas,
          bool_or(tipo='conversao') converteu
        FROM (${eventos}) e GROUP BY origem,sessao
      )
      SELECT coalesce(sum(provas),0)::int provas,count(*) FILTER(WHERE abriu)::int visitas,
        round(100 * avg(converteu::int) FILTER(WHERE provas>0),2)::float com,
        round(100 * avg(converteu::int) FILTER(WHERE provas=0),2)::float sem FROM sessoes`;
    const diario = await sql`
      SELECT to_char(d.dia,'DD/MM') dia, count(e.tipo)::int provas
      FROM (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date - generate_series(0,${dias - 1}::int) dia) d
      LEFT JOIN (${eventos}) e ON d.dia=e.dia AND e.tipo='prova' GROUP BY d.dia ORDER BY d.dia`;
    const ranking = await sql`
      SELECT sku,origem,count(*)::int provas FROM (${eventos}) e WHERE tipo='prova'
      GROUP BY sku,origem ORDER BY provas DESC,sku,origem`;
    return { totais, diario, ranking };
  });
}

function campo(valor: string) {
  const seguro = /^[\s=+@-]/.test(valor) ? "'" + valor : valor;
  return '"' + seguro.replaceAll('"', '""') + '"';
}
export function csvUso(
  ranking: { sku?: string; origem?: string; provas?: number }[],
) {
  return [
    "SKU,Origem,Provas",
    ...ranking.map((r) =>
      [campo(r.sku ?? ""), campo(r.origem ?? ""), r.provas].join(","),
    ),
  ].join("\r\n");
}
