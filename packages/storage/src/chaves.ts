// Gerenciamento e validacao de chaves de arquivos por loja

import { randomUUID } from "node:crypto";

/**
 * Gera uma chave no formato padrao:
 * lojas/<loja_id>/<finalidade>/<uuid>.<ext>
 */
export function chaveParaLoja(
  lojaId: string,
  finalidade: string,
  extensao: string,
): string {
  const ext = extensao.replace(/^\./, "").trim();
  const id = randomUUID();
  const sufixoExt = ext ? `.${ext}` : "";
  return `lojas/${lojaId}/${finalidade}/${id}${sufixoExt}`;
}

/**
 * Valida se uma chave pertence a uma loja especifica.
 * Rejeita chaves vazias, com '..', barras duplas '//', barras invertidas '\\' ou prefixo diferente.
 */
export function chavePertenceALoja(chave: string, lojaId: string): boolean {
  if (!chave || typeof chave !== "string") return false;
  if (!lojaId || typeof lojaId !== "string") return false;

  const chaveAparada = chave.trim();
  if (chaveAparada === "") return false;

  if (chave.includes("..")) return false;
  if (chave.includes("//")) return false;
  if (chave.includes("\\")) return false;

  if (lojaId.includes("/") || lojaId.includes("\\") || lojaId.includes("..")) {
    return false;
  }

  const prefixo = `lojas/${lojaId}/`;
  if (!chave.startsWith(prefixo)) return false;

  const resto = chave.slice(prefixo.length);
  if (!resto || resto.trim() === "") return false;

  return true;
}

/** Arquivos de uma Empresa: empresas/<empresa_id>/<finalidade>/<uuid>.<ext> */
export function chaveParaEmpresa(empresaId: string, finalidade: string, extensao: string): string {
  return chaveParaLoja(empresaId, finalidade, extensao).replace(/^lojas\//, "empresas/");
}
