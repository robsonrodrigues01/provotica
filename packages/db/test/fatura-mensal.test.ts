import { it, expect } from "vitest";
import { getSqlOwner } from "../src/index";
it("fecha todo o consumo uma vez com os preços do mês encerrado", async () => {
  const sql = getSqlOwner();
  await sql.begin(async (t) => {
    const [{ id }] =
      await t`insert into empresas(nome,uso_competencia,armacoes_usadas_mes,provas_usadas_mes,preco_armacao_centavos,preco_prova_centavos) values ('Teste mensal',competencia_atual()-interval '1 month',2,5,1500,12) returning id`;
    await t`update empresas set uso_competencia=competencia_atual(),armacoes_usadas_mes=0,provas_usadas_mes=0 where id=${id}`;
    await t`update empresas set uso_competencia=competencia_atual() where id=${id}`;
    const rows =
      await t`select valor_centavos,status from empresa_faturas where empresa_id=${id}`;
    expect([...rows]).toEqual([{ valor_centavos: 3060, status: "Emitida" }]);
    await t`delete from empresas where id=${id}`;
  });
});
