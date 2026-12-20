export type Parametros = {
  searchParams: Promise<Record<string, string | undefined>>;
};
export async function Aviso({ searchParams }: Parametros) {
  const p = await searchParams;
  if (p.envio)
    return (
      <p role="alert">
        Convite pendente. A entrega por e-mail falhou. Verifique o serviço de
        e-mail antes de reenviar.
      </p>
    );
  if (p.erro)
    return (
      <p role="alert">
        Não foi possível salvar. Confira os dados e o limite do plano.
      </p>
    );
  if (p.ok) return <p role="status">Alterações salvas.</p>;
  return null;
}
export function Cadastro({
  nome,
  cnpj,
  titulo,
}: {
  nome?: string;
  cnpj?: string;
  titulo: string;
}) {
  return (
    <>
      <label>
        {titulo}{" "}
        <input name="nome" maxLength={160} required defaultValue={nome ?? ""} />
      </label>
      <label>
        CNPJ{" "}
        <input
          name="cnpj"
          inputMode="numeric"
          required
          maxLength={18}
          defaultValue={cnpj ?? ""}
        />
      </label>
      <button>Salvar</button>
    </>
  );
}
