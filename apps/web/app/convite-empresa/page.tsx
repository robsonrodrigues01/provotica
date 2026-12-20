import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { obterSessao } from "@/lib/sessao";
import { withEmpresa } from "@provotica/db";

export default async function Convite({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; token?: string; erro?: string }>;
}) {
  const { empresa, token, erro } = await searchParams;
  if (
    erro ||
    !empresa ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(empresa) ||
    !token ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    return (
      <p>
        Convite inválido ou expirado. Confira a conta utilizada ou peça um novo
        convite.
      </p>
    );
  const usuario = (await obterSessao())?.usuario;
  async function aceitar() {
    "use server";
    const u = (await obterSessao())?.usuario;
    if (!empresa || !token || !u?.emailVerified)
      redirect("/convite-empresa?erro=1");
    const hash = createHash("sha256").update(token).digest("hex");
    const atualizado = await withEmpresa(
      empresa,
      (sql) => sql`
      UPDATE empresa_membros SET user_id=${u.id},status='ativo',convite_hash=null,convite_ate=null
      WHERE status='convite_enviado' AND lower(email)=${u.email.toLowerCase()}
        AND convite_hash=${hash} AND convite_ate>now()
        AND NOT EXISTS (SELECT 1 FROM empresa_membros WHERE user_id=${u.id} AND status='ativo')`,
    );
    if (!atualizado.count) redirect("/convite-empresa?erro=1");
    (await cookies()).set("console_empresa", empresa, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
    });
    redirect("/console");
  }
  return (
    <main style={{ margin: "10vh auto", padding: 24, maxWidth: 520 }}>
      <h1>Convite para o Console da Provótica</h1>
      {usuario?.emailVerified ? (
        <form action={aceitar}>
          <button>Aceitar como {usuario.email}</button>
        </form>
      ) : (
        <p>
          <a href="/entrar" target="_blank" rel="noreferrer">
            Entre na sua conta
          </a>{" "}
          com o e-mail do convite, verifique seu endereço e recarregue esta
          página.
        </p>
      )}
    </main>
  );
}
