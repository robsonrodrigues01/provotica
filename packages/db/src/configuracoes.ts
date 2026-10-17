// Gestao de configuracoes da loja no banco: funcoes da Fase 2
// Executam sob withLoja(lojaId) com RLS ativo.

import { withLoja } from "./connection";
import { tratarErroPostgres } from "./lojas";

export interface ConfiguracoesLoja {
  lojaId: string;
  corPrincipal: string;
  layout: string;
  logoChave: string | null;
  freteTexto: string | null;
  freteAtivo: boolean;
  freteRegiao: string | null;
  mostrarPreco: boolean;
  mostrarDesconto: boolean;
  mensagemQueroEste: string;
  loja_id?: string;
  cor_principal?: string;
  logo_chave?: string | null;
  frete_texto?: string | null;
  frete_ativo?: boolean;
  frete_regiao?: string | null;
  mostrar_preco?: boolean;
  mostrar_desconto?: boolean;
  mensagem_quero_este?: string;
}

export interface SalvarConfiguracoesDados {
  corPrincipal?: string | null;
  layout?: string | null;
  logoChave?: string | null;
  freteTexto?: string | null;
  freteAtivo?: boolean | null;
  freteRegiao?: string | null;
  mostrarPreco?: boolean | null;
  mostrarDesconto?: boolean | null;
  mensagemQueroEste?: string | null;
  cor_principal?: string | null;
  logo_chave?: string | null;
  frete_texto?: string | null;
  frete_ativo?: boolean | null;
  frete_regiao?: string | null;
  mostrar_preco?: boolean | null;
  mostrar_desconto?: boolean | null;
  mensagem_quero_este?: string | null;
}

export interface ResultadoSalvarConfiguracoes extends ConfiguracoesLoja {
  chavesRemovidas: string[];
}

export const CONFIGURACOES_PADRAO: Omit<ConfiguracoesLoja, "lojaId"> = {
  corPrincipal: "#002BFD",
  layout: "classico",
  logoChave: null,
  freteTexto: null,
  freteAtivo: false,
  freteRegiao: null,
  mostrarPreco: true,
  mostrarDesconto: true,
  mensagemQueroEste: "Olá! Tenho interesse neste modelo.",
};

/**
 * Obtem as configuracoes da loja.
 * Caso a loja ainda nao possua linha cadastrada, retorna os valores padrao do sistema.
 */
export async function obterConfiguracoes(
  lojaId: string,
): Promise<ConfiguracoesLoja> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<
        {
          loja_id: string;
          cor_principal: string | null;
          layout: string | null;
          logo_chave: string | null;
          frete_texto: string | null;
          frete_ativo: boolean | null;
          frete_regiao: string | null;
          mostrar_preco: boolean | null;
          mostrar_desconto: boolean | null;
          mensagem_quero_este: string | null;
        }[]
      >`
        SELECT
          loja_id,
          cor_principal,
          layout,
          logo_chave,
          frete_texto,
          frete_ativo,
          frete_regiao,
          mostrar_preco,
          mostrar_desconto,
          mensagem_quero_este
        FROM configuracoes_loja
        WHERE loja_id = ${lojaId}
      `;

      if (rows.length === 0) {
        return {
          lojaId,
          corPrincipal: CONFIGURACOES_PADRAO.corPrincipal,
          layout: CONFIGURACOES_PADRAO.layout,
          logoChave: CONFIGURACOES_PADRAO.logoChave,
          freteTexto: CONFIGURACOES_PADRAO.freteTexto,
          freteAtivo: CONFIGURACOES_PADRAO.freteAtivo,
          freteRegiao: CONFIGURACOES_PADRAO.freteRegiao,
          mostrarPreco: CONFIGURACOES_PADRAO.mostrarPreco,
          mostrarDesconto: CONFIGURACOES_PADRAO.mostrarDesconto,
          mensagemQueroEste: CONFIGURACOES_PADRAO.mensagemQueroEste,
          loja_id: lojaId,
          cor_principal: CONFIGURACOES_PADRAO.corPrincipal,
          logo_chave: CONFIGURACOES_PADRAO.logoChave,
          frete_texto: CONFIGURACOES_PADRAO.freteTexto,
          frete_ativo: CONFIGURACOES_PADRAO.freteAtivo,
          frete_regiao: CONFIGURACOES_PADRAO.freteRegiao,
          mostrar_preco: CONFIGURACOES_PADRAO.mostrarPreco,
          mostrar_desconto: CONFIGURACOES_PADRAO.mostrarDesconto,
          mensagem_quero_este: CONFIGURACOES_PADRAO.mensagemQueroEste,
        };
      }

      const r = rows[0];
      const corPrincipal = r.cor_principal ?? CONFIGURACOES_PADRAO.corPrincipal;
      const layout = r.layout ?? CONFIGURACOES_PADRAO.layout;
      const logoChave = r.logo_chave ?? null;
      const freteTexto = r.frete_texto ?? null;
      const freteAtivo = r.frete_ativo ?? false;
      const freteRegiao = r.frete_regiao ?? null;
      const mostrarPreco = r.mostrar_preco ?? true;
      const mostrarDesconto = r.mostrar_desconto ?? true;
      const mensagemQueroEste = r.mensagem_quero_este ?? CONFIGURACOES_PADRAO.mensagemQueroEste;

      return {
        lojaId: r.loja_id,
        corPrincipal,
        layout,
        logoChave,
        freteTexto,
        freteAtivo,
        freteRegiao,
        mostrarPreco,
        mostrarDesconto,
        mensagemQueroEste,
        loja_id: r.loja_id,
        cor_principal: corPrincipal,
        logo_chave: logoChave,
        frete_texto: freteTexto,
        frete_ativo: freteAtivo,
        frete_regiao: freteRegiao,
        mostrar_preco: mostrarPreco,
        mostrar_desconto: mostrarDesconto,
        mensagem_quero_este: mensagemQueroEste,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Salva as configuracoes da loja (upsert).
 * Retorna as configuracoes atualizadas e as chaves de arquivo que deixaram de ser usadas.
 */
export async function salvarConfiguracoes(
  lojaId: string,
  dados: SalvarConfiguracoesDados,
): Promise<ResultadoSalvarConfiguracoes> {
  return withLoja(lojaId, async (sql) => {
    try {
      const atual = await obterConfiguracoes(lojaId);
      const chavesRemovidas: string[] = [];

      const novaLogoChave =
        dados.logoChave !== undefined
          ? dados.logoChave
          : dados.logo_chave !== undefined
            ? dados.logo_chave
            : atual.logoChave;

      if (atual.logoChave && novaLogoChave !== atual.logoChave) {
        chavesRemovidas.push(atual.logoChave);
      }

      const corPrincipal =
        dados.corPrincipal !== undefined
          ? (dados.corPrincipal ?? CONFIGURACOES_PADRAO.corPrincipal)
          : dados.cor_principal !== undefined
            ? (dados.cor_principal ?? CONFIGURACOES_PADRAO.corPrincipal)
            : atual.corPrincipal;

      const layout =
        dados.layout !== undefined
          ? (dados.layout ?? CONFIGURACOES_PADRAO.layout)
          : atual.layout;

      const freteTexto =
        dados.freteTexto !== undefined
          ? dados.freteTexto
          : dados.frete_texto !== undefined
            ? dados.frete_texto
            : atual.freteTexto;

      const freteAtivo =
        dados.freteAtivo !== undefined
          ? (dados.freteAtivo ?? false)
          : dados.frete_ativo !== undefined
            ? (dados.frete_ativo ?? false)
            : atual.freteAtivo;

      const freteRegiao =
        dados.freteRegiao !== undefined
          ? dados.freteRegiao
          : dados.frete_regiao !== undefined
            ? dados.frete_regiao
            : atual.freteRegiao;

      const mostrarPreco =
        dados.mostrarPreco !== undefined
          ? (dados.mostrarPreco ?? true)
          : dados.mostrar_preco !== undefined
            ? (dados.mostrar_preco ?? true)
            : atual.mostrarPreco;

      const mostrarDesconto =
        dados.mostrarDesconto !== undefined
          ? (dados.mostrarDesconto ?? true)
          : dados.mostrar_desconto !== undefined
            ? (dados.mostrar_desconto ?? true)
            : atual.mostrarDesconto;

      const mensagemQueroEste =
        dados.mensagemQueroEste !== undefined
          ? (dados.mensagemQueroEste ?? CONFIGURACOES_PADRAO.mensagemQueroEste)
          : dados.mensagem_quero_este !== undefined
            ? (dados.mensagem_quero_este ?? CONFIGURACOES_PADRAO.mensagemQueroEste)
            : atual.mensagemQueroEste;

      await sql`
        INSERT INTO configuracoes_loja (
          loja_id,
          cor_principal,
          layout,
          logo_chave,
          frete_texto,
          frete_ativo,
          frete_regiao,
          mostrar_preco,
          mostrar_desconto,
          mensagem_quero_este
        ) VALUES (
          ${lojaId},
          ${corPrincipal},
          ${layout},
          ${novaLogoChave},
          ${freteTexto},
          ${freteAtivo},
          ${freteRegiao},
          ${mostrarPreco},
          ${mostrarDesconto},
          ${mensagemQueroEste}
        )
        ON CONFLICT (loja_id) DO UPDATE SET
          cor_principal = EXCLUDED.cor_principal,
          layout = EXCLUDED.layout,
          logo_chave = EXCLUDED.logo_chave,
          frete_texto = EXCLUDED.frete_texto,
          frete_ativo = EXCLUDED.frete_ativo,
          frete_regiao = EXCLUDED.frete_regiao,
          mostrar_preco = EXCLUDED.mostrar_preco,
          mostrar_desconto = EXCLUDED.mostrar_desconto,
          mensagem_quero_este = EXCLUDED.mensagem_quero_este
      `;

      return {
        lojaId,
        corPrincipal,
        layout,
        logoChave: novaLogoChave,
        freteTexto,
        freteAtivo,
        freteRegiao,
        mostrarPreco,
        mostrarDesconto,
        mensagemQueroEste,
        loja_id: lojaId,
        cor_principal: corPrincipal,
        logo_chave: novaLogoChave,
        frete_texto: freteTexto,
        frete_ativo: freteAtivo,
        frete_regiao: freteRegiao,
        mostrar_preco: mostrarPreco,
        mostrar_desconto: mostrarDesconto,
        mensagem_quero_este: mensagemQueroEste,
        chavesRemovidas,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}
