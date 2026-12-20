import { exigirConsole } from "@/lib/console-empresa";
import { uso, periodo } from "@/lib/conta-empresa";
import type { Parametros } from "../conta";
export default async function Uso({ searchParams }: Parametros) {
  const { empresaId, ambiente } = await exigirConsole("uso");
  const dias = periodo((await searchParams).dias);
  const { totais, diario, ranking } = await uso(empresaId, ambiente, dias);
  const max = Math.max(1, ...diario.map((d) => d.provas));
  const percentual = (p: number | null) =>
    p === null ? "Sem visitas" : p.toLocaleString("pt-BR") + "%";
  return (
    <>
      <h1>Uso do provador</h1>
      <div className="linha">
        {[7, 30, 90].map((d) =>
          d === dias ? (
            <strong key={d}>{d} dias</strong>
          ) : (
            <a key={d} href={"?dias=" + d}>
              {d} dias
            </a>
          ),
        )}
      </div>
      <section className="bloco">
        <h2>{totais.provas} provas</h2>
        <p>{totais.visitas} visitas com provador aberto</p>
        <p>Conversão com prova · {percentual(totais.com)}</p>
        <p>Conversão sem prova · {percentual(totais.sem)}</p>
        <div
          style={{ display: "flex", alignItems: "end", height: 160, gap: 2 }}
        >
          {diario.map((d) => (
            <div
              key={d.dia}
              title={d.dia + " · " + d.provas + " provas"}
              role="img"
              aria-label={d.dia + " · " + d.provas + " provas"}
              style={{
                flex: 1,
                height: Math.max(1, (150 * d.provas) / max),
                background: "#0028ed",
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>{diario[0].dia}</span>
          <span>Hoje</span>
        </div>
      </section>
      <section className="bloco">
        <h2>Mais provadas</h2>
        <a href={"/api/console/conta/uso?csv=1&dias=" + dias}>Exportar CSV</a>
        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Origem</th>
              <th>Provas</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((r) => (
              <tr key={JSON.stringify([r.sku, r.origem])}>
                <td>{r.sku}</td>
                <td>{r.origem}</td>
                <td>{r.provas}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!ranking.length && <p>Nenhuma prova neste período.</p>}
      </section>
    </>
  );
}
