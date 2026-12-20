import { exigirConsole } from "@/lib/console-empresa";
import { faturamento } from "@/lib/conta-empresa";
import { salvarFiscal } from "../acoes-conta";
import { Cadastro, Aviso, type Parametros } from "../conta";
function preco(n: number | null) {
  return n == null
    ? "Preço pendente"
    : (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
export default async function Faturamento(props: Parametros) {
  const { empresaId } = await exigirConsole("faturamento");
  const { empresa: e, faturas } = await faturamento(empresaId);
  return (
    <>
      <h1>Faturamento</h1>
      <Aviso {...props} />
      <section className="bloco">
        <h2>Consumo do mês em produção</h2>
        <p>
          Armações geradas · {e.armacoes_usadas_mes} de {e.limite_armacoes_mes}
        </p>
        <p>
          Provas · {e.provas_usadas_mes} de {e.limite_provas_mes}
        </p>
        <p>Forma de pagamento · {e.forma_cobranca}</p>
      </section>
      <section className="bloco">
        <h2>Dados fiscais</h2>
        <form action={salvarFiscal.bind(null, empresaId)}>
          <Cadastro titulo="Razão social" nome={e.razao_social} cnpj={e.cnpj} />
        </form>
      </section>
      <section className="bloco">
        <h2>Faturas</h2>
        {!faturas.length ? (
          "Nenhuma fatura emitida."
        ) : (
          <table>
            <thead>
              <tr>
                <th>Mês</th>
                <th>Valor</th>
                <th>Status</th>
                <th>Documento</th>
              </tr>
            </thead>
            <tbody>
              {faturas.map((f) => (
                <tr key={f.id}>
                  <td>{f.mes}</td>
                  <td>
                    {f.status === "Preço pendente"
                      ? "A calcular"
                      : preco(f.valor_centavos)}
                  </td>
                  <td>{f.status}</td>
                  <td>
                    {f.consumo ? (
                      <details>
                        <summary>Abrir fatura</summary>
                        <p>
                          {f.consumo.nome} {f.consumo.cnpj}
                        </p>
                        <p>
                          Competência {f.mes} · {f.id}
                        </p>
                        <p>
                          Armações: {f.consumo.armacoes} ×{" "}
                          {preco(f.consumo.precoArmacao)}
                        </p>
                        <p>
                          Provas: {f.consumo.provas} ×{" "}
                          {preco(f.consumo.precoProva)}
                        </p>
                        <p>Sem débito automático.</p>
                      </details>
                    ) : (
                      <a href={f.documento_url} rel="noreferrer">
                        Abrir documento
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
