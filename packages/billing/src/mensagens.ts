import { formatarValorReais } from "./dominio";

export interface PixChegouParams {
  plano: string;
  valor: string | number;
  vencimento: string | Date;
  linkPagamento?: string;
}

export interface MensagemEmail {
  assunto: string;
  texto: string;
}

export function pixChegou(dados: PixChegouParams): MensagemEmail {
  const valorTexto =
    typeof dados.valor === "number"
      ? formatarValorReais(dados.valor)
      : dados.valor;
  const vencimentoTexto =
    dados.vencimento instanceof Date
      ? dados.vencimento.toLocaleDateString("pt-BR")
      : String(dados.vencimento);

  let texto = `A sua cobrança Pix do plano ${dados.plano} no valor de ${valorTexto} foi gerada com vencimento em ${vencimentoTexto}.`;
  if (dados.linkPagamento) {
    texto += ` Para realizar o pagamento, utilize o link a seguir: ${dados.linkPagamento}`;
  }

  return {
    assunto: "Sua cobrança Pix chegou",
    texto,
  };
}

export function pagamentoConfirmado(dados?: {
  plano?: string;
  valor?: string | number;
}): MensagemEmail {
  let texto =
    "O seu pagamento foi confirmado com sucesso. O seu plano já está ativo e todos os recursos da plataforma estão liberados para uso.";
  if (dados?.plano) {
    texto = `O seu pagamento do plano ${dados.plano} foi confirmado com sucesso. A sua assinatura está ativa e todos os recursos da plataforma estão liberados para uso.`;
  }

  return {
    assunto: "Pagamento confirmado",
    texto,
  };
}

export function atrasoAviso(dados: {
  foraDoArEm: string | Date;
}): MensagemEmail {
  const dataTexto =
    dados.foraDoArEm instanceof Date
      ? dados.foraDoArEm.toLocaleDateString("pt-BR")
      : String(dados.foraDoArEm);

  return {
    assunto: "Aviso de pagamento em atraso",
    texto: `Identificamos que o pagamento da sua assinatura está pendente. O acesso ao painel foi bloqueado temporariamente, mas seu catálogo público permanece no ar até ${dataTexto}. Regularize a cobrança para evitar a suspensão completa da sua loja.`,
  };
}

export function lojaForaDoAr(_dados?: { nomeLoja?: string }): MensagemEmail {
  return {
    assunto: "Sua loja está temporariamente fora do ar",
    texto:
      "O prazo para regularização do pagamento expirou e sua loja foi retirada do ar temporariamente. Para reativar o catálogo e restabelecer o acesso ao painel, efetue o pagamento da cobrança pendente.",
  };
}

export function cancelamentoAgendado(dados: {
  fim: string | Date;
}): MensagemEmail {
  const dataTexto =
    dados.fim instanceof Date
      ? dados.fim.toLocaleDateString("pt-BR")
      : String(dados.fim);

  return {
    assunto: "Cancelamento de assinatura agendado",
    texto: `O cancelamento da sua assinatura foi registrado e está agendado para o fim do ciclo atual. Seu acesso e seus créditos permanecem disponíveis até ${dataTexto}. Caso queira reativar antes dessa data, acesse a área de cobrança no painel.`,
  };
}

export function creditosEntregues(dados?: {
  quantidade?: number;
}): MensagemEmail {
  const detalhe = dados?.quantidade
    ? ` Foram adicionados ${dados.quantidade} créditos à sua conta.`
    : "";

  return {
    assunto: "Créditos de 3D disponíveis",
    texto: `Seus créditos para geração de modelos 3D foram disponibilizados com sucesso.${detalhe} Você já pode gerar novas armações 3D no catálogo da sua loja.`,
  };
}

export const mensagensAviso = {
  pixChegou,
  pagamentoConfirmado,
  atrasoAviso,
  lojaForaDoAr,
  cancelamentoAgendado,
  creditosEntregues,
};
