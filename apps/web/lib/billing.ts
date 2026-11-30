import {
  criarDependenciasPadrao,
  criarRelogioAmbiente,
  type Dependencias,
  acessoDaAssinatura,
  estadoDoPlano,
  PLANOS,
  type PlanoId,
  LISTA_PACKS_CREDITOS,
  precoPack,
  limiteArmacoes,
  TEXTO_POLITICA_REEMBOLSO,
  type AcessoLoja,
  type Assinatura,
} from '@provotica/billing';

let dependenciasSingleton: Dependencias | null = null;

// Só o relógio: o catálogo público não pode cair quando o gateway de cobrança não está configurado.
export const agoraDaCobranca = criarRelogioAmbiente();

export function obterDependenciasBilling(): Dependencias {
  if (!dependenciasSingleton) {
    dependenciasSingleton = criarDependenciasPadrao();
  }
  return dependenciasSingleton;
}

export async function obterAcessoDaLoja(lojaId: string): Promise<{
  acesso: AcessoLoja;
  assinatura: Assinatura | null;
}> {
  const deps = obterDependenciasBilling();
  const agora = deps.agora();
  const assinatura = await deps.repo.assinaturaDaLoja(lojaId);
  const acesso = acessoDaAssinatura(assinatura, agora);
  return { acesso, assinatura };
}

export function ehModoTeste(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  const gw = process.env.BILLING_GATEWAY;
  const key = process.env.ABACATEPAY_API_KEY;
  return gw === 'simulado' || !key || key.startsWith('abc_dev_');
}

export {
  PLANOS,
  type PlanoId,
  LISTA_PACKS_CREDITOS,
  precoPack,
  limiteArmacoes,
  acessoDaAssinatura,
  estadoDoPlano,
  TEXTO_POLITICA_REEMBOLSO,
};
