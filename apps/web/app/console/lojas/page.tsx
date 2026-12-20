import { exigirConsole } from "@/lib/console-empresa";
import { marcas } from "@/lib/conta-empresa";
import { salvarMarca } from "../acoes-conta";
import { Cadastro, Aviso, type Parametros } from "../conta";
export default async function Lojas(props: Parametros) {
  const { empresaId, ambiente } = await exigirConsole("marcas");
  const { empresa, lista } = await marcas(empresaId, ambiente);
  return (
    <>
      <h1>Lojas e marcas</h1>
      <Aviso {...props} />
      <form action={salvarMarca.bind(null, empresaId)}>
        <label>
          <input
            type="checkbox"
            name="unica"
            defaultChecked={empresa.fatura_unica}
          />{" "}
          Fatura única para todas as marcas
        </label>
        <button name="acao" value="fatura">
          Salvar preferência
        </button>
      </form>
      <p>
        {lista.length} de {empresa.max_marcas} marcas cadastradas
      </p>
      {lista.map((m) => (
        <section className="bloco" key={m.id}>
          <h2>{m.nome}</h2>
          <a href="/console/chaves">{m.chaves} chaves ativas</a> ·{" "}
          <a href="/console/dominios">{m.dominios || "Adicionar domínio"}</a>
          <form action={salvarMarca.bind(null, empresaId)}>
            <input type="hidden" name="id" value={m.id} />
            <Cadastro nome={m.nome} cnpj={m.cnpj} titulo="Marca" />
          </form>
        </section>
      ))}
      {lista.length < empresa.max_marcas && (
        <form className="bloco" action={salvarMarca.bind(null, empresaId)}>
          <Cadastro titulo="Nova marca" />
        </form>
      )}
    </>
  );
}
