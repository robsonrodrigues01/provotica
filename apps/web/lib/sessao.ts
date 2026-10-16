import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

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
    const cabecalhos = await headers();
    const sessao = await auth.api.getSession({
      headers: cabecalhos,
    });

    if (!sessao || !sessao.user) {
      return null;
    }

    return {
      usuario: {
        id: sessao.user.id,
        email: sessao.user.email,
        name: sessao.user.name,
      },
    };
  } catch {
    return null;
  }
}

export async function exigirSessao(): Promise<SessaoResultado> {
  const sessao = await obterSessao();
  if (!sessao) {
    redirect("/entrar");
  }
  return sessao;
}
