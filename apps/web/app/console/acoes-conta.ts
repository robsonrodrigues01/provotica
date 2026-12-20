"use server";
import { createHash, randomBytes } from "node:crypto";
import { withEmpresa, ehPapelEmpresaValido } from "@provotica/db";
import { redirect } from "next/navigation";
import { exigirConsole } from "@/lib/console-empresa";

function campo(f: FormData, k: string) {
  return String(f.get(k) ?? "").trim();
}
function fiscal(f: FormData, pagina: string) {
  const nome = campo(f, "nome");
  const cnpj = campo(f, "cnpj").replace(/[.\s/-]/g, "");
  if (!nome || nome.length > 160 || !/^\d{14}$/.test(cnpj))
    redirect("/console/" + pagina + "?erro=1");
  return { nome, cnpj };
}
export async function salvarFiscal(empresaDoFormulario: string, f: FormData) {
  const { empresaId } = await exigirConsole("faturamento");
  if (empresaId !== empresaDoFormulario) redirect("/console");
  const { nome, cnpj } = fiscal(f, "faturamento");
  await withEmpresa(
    empresaId,
    (sql) =>
      sql`UPDATE empresas SET razao_social=${nome},cnpj=${cnpj},atualizado_em=now() WHERE id=${empresaId}`,
  );
  redirect("/console/faturamento?ok=1");
}
export async function salvarMarca(empresaDoFormulario: string, f: FormData) {
  const { empresaId } = await exigirConsole("marcas");
  if (empresaId !== empresaDoFormulario) redirect("/console");
  const id = campo(f, "id");
  const unica = f.has("unica");
  if (campo(f, "acao") === "fatura") {
    await withEmpresa(
      empresaId,
      (sql) =>
        sql`UPDATE empresas SET fatura_unica=${unica} WHERE id=${empresaId}`,
    );
  } else {
    const { nome, cnpj } = fiscal(f, "lojas");
    const ok = await withEmpresa(empresaId, async (sql) => {
      const [e] =
        await sql`SELECT max_marcas FROM empresas WHERE id=${empresaId} FOR UPDATE`;
      if (id)
        return (
          await sql`UPDATE empresa_marcas SET nome=${nome},cnpj=${cnpj} WHERE id::text=${id}`
        ).count;
      const [{ n }] = await sql`SELECT count(*)::int n FROM empresa_marcas`;
      if (n >= e.max_marcas) return 0;
      return (
        await sql`INSERT INTO empresa_marcas(empresa_id,nome,cnpj) VALUES(${empresaId},${nome},${cnpj})`
      ).count;
    });
    if (!ok) redirect("/console/lojas?erro=1");
  }
  redirect("/console/lojas?ok=1");
}
export async function mudarEquipe(empresaDoFormulario: string, f: FormData) {
  const { empresaId, usuarioId } = await exigirConsole("equipe");
  if (empresaId !== empresaDoFormulario) redirect("/console");
  const id = campo(f, "id"),
    papel = campo(f, "papel"),
    acao = campo(f, "acao");
  const email = campo(f, "email").toLowerCase();
  const erro = "/console/equipe?erro=1";
  if (!ehPapelEmpresaValido(papel)) redirect(erro);
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  const destino = await withEmpresa(empresaId, async (sql) => {
    await sql`SELECT id FROM empresas WHERE id=${empresaId} FOR UPDATE`;
    const [admin] =
      await sql`SELECT id FROM empresa_membros WHERE user_id=${usuarioId} AND status='ativo' AND papel='admin'`;
    if (!admin) return false;
    if (acao === "convidar") {
      if (
        email.length > 254 ||
        !/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/.test(email)
      )
        return false;
      const [m] =
        await sql`INSERT INTO empresa_membros(empresa_id,email,papel,status,convite_hash,convite_ate)
        VALUES(${empresaId},${email},${papel},'convite_enviado',${hash},now()+interval '7 days')
        ON CONFLICT(empresa_id,email) DO UPDATE SET user_id=null,papel=excluded.papel,status=excluded.status,
        convite_hash=excluded.convite_hash,convite_ate=excluded.convite_ate
        WHERE empresa_membros.status='revogado' RETURNING email`;
      return m?.email ?? false;
    }
    const [m] =
      await sql`SELECT email,status FROM empresa_membros WHERE id::text=${id} AND user_id IS DISTINCT FROM ${usuarioId} AND status<>'revogado' FOR UPDATE`;
    if (!m) return false;
    if (acao === "remover")
      await sql`UPDATE empresa_membros SET status='revogado',convite_hash=NULL WHERE id::text=${id}`;
    else if (acao === "editar")
      await sql`UPDATE empresa_membros SET papel=${papel} WHERE id::text=${id}`;
    else if (acao === "reenviar" && m.status === "convite_enviado") {
      await sql`UPDATE empresa_membros SET convite_hash=${hash},convite_ate=now()+interval '7 days' WHERE id::text=${id}`;
      return m.email;
    } else return false;
    return true;
  });
  if (!destino) redirect(erro);
  if (typeof destino === "string") {
    const { RESEND_API_KEY, EMAIL_FROM, APP_URL_BASE } = process.env;
    if (!RESEND_API_KEY || !EMAIL_FROM || !APP_URL_BASE)
      redirect("/console/equipe?envio=1");
    const link = new URL("/convite-empresa", APP_URL_BASE);
    link.searchParams.set("empresa", empresaId);
    link.searchParams.set("token", token);
    const enviado = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: destino,
        subject: "Convite para o Console da Provótica",
        text:
          "Entre com este e-mail e aceite seu convite em até 7 dias. " + link,
      }),
      signal: AbortSignal.timeout(10000),
    })
      .then((r) => r.ok)
      .catch(() => false);
    if (!enviado) redirect("/console/equipe?envio=1");
  }
  redirect("/console/equipe?ok=1");
}
