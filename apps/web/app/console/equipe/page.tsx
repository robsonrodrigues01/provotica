import { exigirConsole } from "@/lib/console-empresa";
import { equipe } from "@/lib/conta-empresa";
import { mudarEquipe } from "../acoes-conta";
import { Aviso, type Parametros } from "../conta";

function Papel({ valor = "dev" }: { valor?: string }) {
  return (
    <label>
      Papel{" "}
      <select name="papel" defaultValue={valor}>
        <option value="admin">Administrador</option>
        <option value="dev">Desenvolvedor</option>
        <option value="marketing">Marketing</option>
        <option value="financeiro">Financeiro</option>
      </select>
    </label>
  );
}
export default async function Equipe(props: Parametros) {
  const { empresaId, usuarioId } = await exigirConsole("equipe");
  const membros = await equipe(empresaId);
  return (
    <>
      <h1>Equipe</h1>
      <Aviso {...props} />
      <section className="bloco">
        <h2>Convidar pessoa</h2>
        <form action={mudarEquipe.bind(null, empresaId)}>
          <label>
            E-mail <input name="email" type="email" required maxLength={254} />
          </label>
          <Papel />
          <button name="acao" value="convidar">
            Enviar convite
          </button>
        </form>
      </section>
      <section className="bloco">
        <h2>Acesso ao console</h2>
        {membros.map((m) => (
          <form key={m.id} action={mudarEquipe.bind(null, empresaId)}>
            <input type="hidden" name="id" value={m.id} />
            <b>{m.email}</b>
            {m.user_id === usuarioId ? (
              "Você · Administrador"
            ) : (
              <>
                <Papel valor={m.papel} />
                <button name="acao" value="editar">
                  Salvar
                </button>
                {m.status === "convite_enviado" && (
                  <button name="acao" value="reenviar">
                    Reenviar convite
                  </button>
                )}
                <button name="acao" value="remover">
                  Remover acesso
                </button>
              </>
            )}
          </form>
        ))}
      </section>
    </>
  );
}
