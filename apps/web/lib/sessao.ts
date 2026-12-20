import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth/server";
import { getSqlOwner } from "@provotica/db";
import { caminhoSeguroDoPainel } from "@provotica/shared";

export interface UsuarioSessao {
  id: string;
  email: string;
  name: string;
  emailVerified?: boolean;
}

export interface SessaoResultado {
  usuario: UsuarioSessao;
}

export async function obterSessao(): Promise<SessaoResultado | null> {
  try {
    const { data: session } = await auth.getSession();

    if (session && session.user) {
      const user = session.user as {
        id: string;
        email: string;
        name: string;
        emailVerified?: boolean;
      };
      return {
        usuario: {
          id: user.id,
          email: user.email,
          name: user.name,
          emailVerified: Boolean(user.emailVerified),
        },
      };
    }
  } catch {}

  // Fallback para sessoes ativas em desenvolvimento com navegadores locais.
  // Le o token do cookie sem conferir a assinatura, por isso nunca roda em producao.
  if (process.env.NODE_ENV === "production") return null;
  try {
    const cabecalhos = await headers();
    const cookieHeader = cabecalhos.get("cookie") || "";
    const match = cookieHeader.match(
      /(?:(?:__Secure-)?neon-auth|better-auth)\.session_token=([^;]+)/
    );
    if (match) {
      const rawVal = decodeURIComponent(match[1]);
      const token = rawVal.split(".")[0];
      if (token) {
        const sql = getSqlOwner();
        const rows = await sql<
          { id: string; email: string; name: string; emailVerified?: boolean }[]
        >`
          SELECT u.id, u.email, u.name, u."emailVerified"
          FROM neon_auth.session s
          JOIN neon_auth."user" u ON s."userId" = u.id
          WHERE s.token = ${token} AND s."expiresAt" > now()
          LIMIT 1
        `;
        if (rows && rows.length > 0) {
          return {
            usuario: {
              id: rows[0].id,
              email: rows[0].email,
              name: rows[0].name,
              emailVerified: Boolean(rows[0].emailVerified),
            },
          };
        }
      }
    }
  } catch {}

  return null;
}

export async function exigirSessao(): Promise<SessaoResultado> {
  const sessao = await obterSessao();
  if (!sessao) {
    // Guarda a pagina que a pessoa queria (ex.: o cadastro aberto pelo QR no celular) para voltar depois do login.
    const cabecalhos = await headers();
    const destino = caminhoSeguroDoPainel(cabecalhos.get("x-pathname"));
    redirect(destino === "/painel" ? "/entrar" : `/entrar?proximo=${encodeURIComponent(destino)}`);
  }
  return sessao;
}
