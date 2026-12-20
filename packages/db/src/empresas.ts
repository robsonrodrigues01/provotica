// Modelo B2B (Empresas, marcas, membros e matriz RBAC)

export const PAPEL_EMPRESA_VALIDOS = [
  "admin",
  "dev",
  "marketing",
  "financeiro",
] as const;

export type PapelEmpresa = (typeof PAPEL_EMPRESA_VALIDOS)[number];

export const STATUS_EMPRESA_VALIDOS = [
  "ativa",
  "em_teste",
  "limite_atingido",
  "suspensa",
] as const;

export type StatusEmpresa = (typeof STATUS_EMPRESA_VALIDOS)[number];

export type RecursoConsoleEmpresa =
  | "visao_geral"
  | "chaves"
  | "dominios"
  | "webhooks"
  | "jobs"
  | "biblioteca"
  | "sandbox"
  | "embed"
  | "uso"
  | "faturamento"
  | "equipe"
  | "marcas";

const PERMISSOES_POR_PAPEL: Record<PapelEmpresa, ReadonlySet<RecursoConsoleEmpresa>> = {
  admin: new Set([
    "visao_geral",
    "chaves",
    "dominios",
    "webhooks",
    "jobs",
    "biblioteca",
    "sandbox",
    "embed",
    "uso",
    "faturamento",
    "equipe",
    "marcas",
  ]),
  dev: new Set([
    "visao_geral",
    "chaves",
    "dominios",
    "webhooks",
    "jobs",
    "biblioteca",
    "sandbox",
  ]),
  marketing: new Set([
    "visao_geral",
    "embed",
    "uso",
    "biblioteca",
  ]),
  financeiro: new Set([
    "visao_geral",
    "faturamento",
  ]),
};

export function ehPapelEmpresaValido(valor: string): valor is PapelEmpresa {
  return (PAPEL_EMPRESA_VALIDOS as readonly string[]).includes(valor);
}

export function ehStatusEmpresaValido(valor: string): valor is StatusEmpresa {
  return (STATUS_EMPRESA_VALIDOS as readonly string[]).includes(valor);
}

export function papelEmpresaTemPermissao(
  papel: PapelEmpresa,
  recurso: RecursoConsoleEmpresa,
): boolean {
  return PERMISSOES_POR_PAPEL[papel].has(recurso);
}

export interface EmpresaMarca {
  id: string;
  empresaId: string;
  nome: string;
  cnpj: string | null;
  status: "ativa" | "configurando" | "inativa";
  criadoEm: string;
}

export interface EmpresaMembro {
  id: string;
  empresaId: string;
  userId: string | null;
  email: string;
  nome: string | null;
  papel: PapelEmpresa;
  status: "ativo" | "convite_enviado" | "revogado";
  criadoEm: string;
}
