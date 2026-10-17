import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth/server";
import { getSqlOwner } from "@provotica/db";

export interface UsuarioSessao {
  id: string;
  email: string;
  name: string;
}

export interface SessaoResultado {
  usuario: UsuarioSessao;
}

export async function obterSessao(): Promise<SessaoResultado | null> {
  try {
    const { data: session } = await auth.getSession();

    if (session && session.user) {
      return {
        usuario: {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name,
        },
      };
    }
  } catch {}

  // Fallback para sessoes ativas em desenvolvimento com navegadores locais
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
          { id: string; email: string; name: string }[]
        >`
          SELECT u.id, u.email, u.name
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
    redirect("/entrar");
  }
  return sessao;
}
