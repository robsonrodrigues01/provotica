import { afterAll, beforeAll, expect, it } from "vitest";
import { getSqlOwner, closeAll } from "@provotica/db";
import { criarEmpresaTeste } from "./helpers/empresa";

let ctx: Awaited<ReturnType<typeof criarEmpresaTeste>>;
const get = (area: string, cookie: string) =>
  fetch(
    "http://127.0.0.1:" +
      process.env.TEST_SERVER_PORT +
      "/api/console/conta/" +
      area,
    { headers: { cookie } },
  );
beforeAll(async () => {
  ctx = await criarEmpresaTeste();
  const id = ctx.empresaId;
  await getSqlOwner()`INSERT INTO embed_eventos(empresa_id,ambiente,sessao,origem,sku,tipo,criado_em) VALUES
  (${id},'test','1','a','SKU1','abertura',now()),
  (${id},'test','1','a','SKU1','prova',now()),
  (${id},'test','1','a','SKU1','prova',now()),
  (${id},'test','1','a','SKU1','conversao',now()),
  (${id},'test','2','b',null,'visita',now()),
  (${id},'test','3','b','=x','prova',now()-interval '12 days'),
  (${id},'live','4','b','LIVE','prova',now())`;
}, 180000);
afterAll(async () => {
  await ctx?.limpar();
  await closeAll();
}, 90000);
it.each([
  ["equipe", ["admin"]],
  ["marcas", ["admin"]],
  ["uso", ["admin", "marketing"]],
  ["faturamento", ["admin", "financeiro"]],
] as const)(
  "RBAC de %s",
  async (area, permitidos) => {
    for (const papel of ["admin", "dev", "marketing", "financeiro"] as const) {
      expect((await get(area, ctx[papel])).status, papel).toBe(
        permitidos.some((p) => p === papel) ? 200 : 403,
      );
    }
  },
  90000,
);
it("filtra período e ambiente, conta visitas distintas e protege o CSV", async () => {
  const r = await (await get("uso?dias=7", ctx.marketing)).json();
  expect(r.totais).toEqual({ provas: 2, visitas: 1, com: 100, sem: 0 });
  expect(r.diario).toHaveLength(7);
  expect(r.diario[6].provas).toBe(2);
  expect(r.ranking).toEqual([{ sku: "SKU1", origem: "a", provas: 2 }]);
  const csv = await (await get("uso?dias=30&csv=1", ctx.admin)).text();
  expect(csv).toEqual('SKU,Origem,Provas\r\n"SKU1","a",2\r\n"\'=x","b",1');
}, 60000);
