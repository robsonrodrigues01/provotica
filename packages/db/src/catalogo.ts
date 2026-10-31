// catalogo.ts: Consultas publicas do catalogo e produtos da Fase 3
// Executam como provotica_app (RLS ativo) via withLoja, selecionando apenas colunas publicas.

import { resolverLojaPorSlug, withLoja } from "./connection";
import { tratarErroPostgres } from "./lojas";
import { assinaturaDaLoja, type Assinatura } from "./billing";

export interface LojaPublica {
  nome: string;
  slug: string;
  whatsapp: string;
}

export interface ConfigPublica {
  corPrincipal: string;
  layout: string;
  logoChave: string | null;
  mostrarPreco: boolean;
  mostrarDesconto: boolean;
  freteAtivo: boolean;
  freteTexto: string | null;
  freteRegiao: string | null;
  mensagemQueroEste: string;
}

export interface FotoPublica {
  chave: string;
  ordem: number;
}

export interface ProdutoPublico {
  id: string;
  marca: string;
  nome: string;
  tipo: string | null;
  publico: string | null;
  descricao: string | null;
  corArmacao: string | null;
  corLente: string | null;
  material: string | null;
  medidaFrenteMm: number | null;
  medidaHasteMm: number | null;
  medidaPonteMm: number | null;
  fotoFrenteChave: string | null;
  fotoLadoChave: string | null;
  glbChave: string | null;
  fotosExtras?: FotoPublica[];
  precoCentavos?: number | null;
  descontoPercentual?: number | null;
}

export interface CatalogoPublico {
  loja: LojaPublica;
  config: ConfigPublica;
  produtos: ProdutoPublico[];
}

export interface DetalhesProdutoPublico {
  loja: LojaPublica;
  config: ConfigPublica;
  produto: ProdutoPublico;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProdutoDbRow {
  id: string;
  marca: string;
  nome: string;
  tipo: string | null;
  publico: string | null;
  descricao: string | null;
  cor_armacao: string | null;
  cor_lente: string | null;
  material: string | null;
  medida_frente_mm: string | number | null;
  medida_haste_mm: string | number | null;
  medida_ponte_mm: string | number | null;
  foto_frente_chave: string | null;
  foto_lado_chave: string | null;
  glb_chave: string | null;
  preco_centavos: number | null;
  desconto_percentual: number | null;
}

function montarProdutoPublico(
  row: ProdutoDbRow,
  mostrarPreco: boolean,
  mostrarDesconto: boolean,
  fotosExtras?: FotoPublica[],
): ProdutoPublico {
  const p: ProdutoPublico = {
    id: row.id,
    marca: row.marca,
    nome: row.nome,
    tipo: row.tipo ?? null,
    publico: row.publico ?? null,
    descricao: row.descricao ?? null,
    corArmacao: row.cor_armacao ?? null,
    corLente: row.cor_lente ?? null,
    material: row.material ?? null,
    medidaFrenteMm:
      row.medida_frente_mm != null ? Number(row.medida_frente_mm) : null,
    medidaHasteMm:
      row.medida_haste_mm != null ? Number(row.medida_haste_mm) : null,
    medidaPonteMm:
      row.medida_ponte_mm != null ? Number(row.medida_ponte_mm) : null,
    fotoFrenteChave: row.foto_frente_chave ?? null,
    fotoLadoChave: row.foto_lado_chave ?? null,
    glbChave: row.glb_chave ?? null,
  };

  if (fotosExtras !== undefined) {
    p.fotosExtras = fotosExtras;
  }

  if (mostrarPreco) {
    p.precoCentavos =
      row.preco_centavos != null ? Number(row.preco_centavos) : null;
    if (mostrarDesconto) {
      p.descontoPercentual =
        row.desconto_percentual != null
          ? Number(row.desconto_percentual)
          : null;
    }
  }

  return p;
}

/**
 * Carrega catalogo publico da loja a partir do slug.
 * Retorna null se o slug nao resolve para uma loja ativa.
 */
export async function obterCatalogoPorSlug(
  slug: string,
): Promise<CatalogoPublico | null> {
  if (!slug || typeof slug !== "string") {
    return null;
  }

  const lojaResolvida = await resolverLojaPorSlug(slug);
  if (!lojaResolvida) {
    return null;
  }

  return withLoja(lojaResolvida.id, async (sql) => {
    try {
      // (a) Le dados publicos da loja
      const lojasRows = await sql<
        Array<{ nome: string; slug: string; whatsapp: string }>
      >`
        SELECT nome, slug, whatsapp
        FROM lojas
        WHERE id = ${lojaResolvida.id}
      `;

      if (lojasRows.length === 0) {
        return null;
      }

      const lojaPublica: LojaPublica = {
        nome: lojasRows[0].nome,
        slug: lojasRows[0].slug,
        whatsapp: (lojasRows[0].whatsapp ?? "").replace(/\D/g, ""),
      };

      // (b) Le configuracoes da loja com defaults
      const configRows = await sql<
        Array<{
          cor_principal: string | null;
          layout: string | null;
          logo_chave: string | null;
          mostrar_preco: boolean | null;
          mostrar_desconto: boolean | null;
          frete_ativo: boolean | null;
          frete_texto: string | null;
          frete_regiao: string | null;
          mensagem_quero_este: string | null;
        }>
      >`
        SELECT
          cor_principal,
          layout,
          logo_chave,
          mostrar_preco,
          mostrar_desconto,
          frete_ativo,
          frete_texto,
          frete_regiao,
          mensagem_quero_este
        FROM configuracoes_loja
        WHERE loja_id = ${lojaResolvida.id}
      `;

      const cfg = configRows[0];
      const configPublica: ConfigPublica = {
        corPrincipal: cfg?.cor_principal ?? "#002BFD",
        layout: cfg?.layout ?? "classico",
        logoChave: cfg?.logo_chave ?? null,
        mostrarPreco: cfg?.mostrar_preco ?? true,
        mostrarDesconto: cfg?.mostrar_desconto ?? true,
        freteAtivo: cfg?.frete_ativo ?? false,
        freteTexto: cfg?.frete_texto ?? null,
        freteRegiao: cfg?.frete_regiao ?? null,
        mensagemQueroEste:
          cfg?.mensagem_quero_este ?? "Olá! Tenho interesse neste modelo.",
      };

      // (c) Le produtos publicos (mais novos primeiro, sem fotosExtras para leveza)
      const produtosRows = await sql<ProdutoDbRow[]>`
        SELECT
          id,
          marca,
          nome,
          tipo,
          publico,
          descricao,
          cor_armacao,
          cor_lente,
          material,
          medida_frente_mm,
          medida_haste_mm,
          medida_ponte_mm,
          foto_frente_chave,
          foto_lado_chave,
          glb_chave,
          preco_centavos,
          desconto_percentual
        FROM produtos
        WHERE cadastro_status = 'publicada'
        ORDER BY criado_em DESC
      `;

      const produtos = produtosRows.map((row) =>
        montarProdutoPublico(
          row,
          configPublica.mostrarPreco,
          configPublica.mostrarDesconto,
        ),
      );

      return {
        loja: lojaPublica,
        config: configPublica,
        produtos,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Carrega produto publico por slug e id do produto.
 * Retorna null se a loja ou produto nao existirem, se o produto pertencer a outra loja
 * ou se produtoId for invalido (nao uuid).
 */
export async function obterProdutoPublicoPorSlug(
  slug: string,
  produtoId: string,
): Promise<DetalhesProdutoPublico | null> {
  if (!produtoId || typeof produtoId !== "string" || !UUID_REGEX.test(produtoId)) {
    return null;
  }

  if (!slug || typeof slug !== "string") {
    return null;
  }

  const lojaResolvida = await resolverLojaPorSlug(slug);
  if (!lojaResolvida) {
    return null;
  }

  return withLoja(lojaResolvida.id, async (sql) => {
    try {
      // (a) Le dados publicos da loja
      const lojasRows = await sql<
        Array<{ nome: string; slug: string; whatsapp: string }>
      >`
        SELECT nome, slug, whatsapp
        FROM lojas
        WHERE id = ${lojaResolvida.id}
      `;

      if (lojasRows.length === 0) {
        return null;
      }

      const lojaPublica: LojaPublica = {
        nome: lojasRows[0].nome,
        slug: lojasRows[0].slug,
        whatsapp: (lojasRows[0].whatsapp ?? "").replace(/\D/g, ""),
      };

      // (b) Le configuracoes da loja com defaults
      const configRows = await sql<
        Array<{
          cor_principal: string | null;
          layout: string | null;
          logo_chave: string | null;
          mostrar_preco: boolean | null;
          mostrar_desconto: boolean | null;
          frete_ativo: boolean | null;
          frete_texto: string | null;
          frete_regiao: string | null;
          mensagem_quero_este: string | null;
        }>
      >`
        SELECT
          cor_principal,
          layout,
          logo_chave,
          mostrar_preco,
          mostrar_desconto,
          frete_ativo,
          frete_texto,
          frete_regiao,
          mensagem_quero_este
        FROM configuracoes_loja
        WHERE loja_id = ${lojaResolvida.id}
      `;

      const cfg = configRows[0];
      const configPublica: ConfigPublica = {
        corPrincipal: cfg?.cor_principal ?? "#002BFD",
        layout: cfg?.layout ?? "classico",
        logoChave: cfg?.logo_chave ?? null,
        mostrarPreco: cfg?.mostrar_preco ?? true,
        mostrarDesconto: cfg?.mostrar_desconto ?? true,
        freteAtivo: cfg?.frete_ativo ?? false,
        freteTexto: cfg?.frete_texto ?? null,
        freteRegiao: cfg?.frete_regiao ?? null,
        mensagemQueroEste:
          cfg?.mensagem_quero_este ?? "Olá! Tenho interesse neste modelo.",
      };

      // (c) Le o produto especifico sob RLS
      const produtosRows = await sql<ProdutoDbRow[]>`
        SELECT
          id,
          marca,
          nome,
          tipo,
          publico,
          descricao,
          cor_armacao,
          cor_lente,
          material,
          medida_frente_mm,
          medida_haste_mm,
          medida_ponte_mm,
          foto_frente_chave,
          foto_lado_chave,
          glb_chave,
          preco_centavos,
          desconto_percentual
        FROM produtos
        WHERE id = ${produtoId} AND cadastro_status = 'publicada'
      `;

      if (produtosRows.length === 0) {
        return null;
      }

      // Le fotos extras ordenadas por ordem
      const fotosRows = await sql<Array<{ chave: string; ordem: number }>>`
        SELECT chave, ordem
        FROM produto_fotos
        WHERE produto_id = ${produtoId}
        ORDER BY ordem ASC, id ASC
      `;

      const fotosExtras: FotoPublica[] = fotosRows.map((f) => ({
        chave: f.chave,
        ordem: Number(f.ordem),
      }));

      const produto = montarProdutoPublico(
        produtosRows[0],
        configPublica.mostrarPreco,
        configPublica.mostrarDesconto,
        fotosExtras,
      );

      return {
        loja: lojaPublica,
        config: configPublica,
        produto,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export interface DisponibilidadeLojaPublica {
  lojaId: string;
  nome: string;
  slug: string;
  assinatura: Assinatura | null;
}

/**
 * Consulta publica de disponibilidade da loja e estado de assinatura sob RLS.
 */
export async function obterDisponibilidadeLojaPorSlug(
  slug: string,
): Promise<DisponibilidadeLojaPublica | null> {
  if (!slug || typeof slug !== "string") {
    return null;
  }

  const lojaResolvida = await resolverLojaPorSlug(slug);
  if (!lojaResolvida) {
    return null;
  }

  return withLoja(lojaResolvida.id, async (sql) => {
    try {
      const lojasRows = await sql<
        Array<{ id: string; nome: string; slug: string }>
      >`
        SELECT id, nome, slug
        FROM lojas
        WHERE id = ${lojaResolvida.id}
      `;
      if (lojasRows.length === 0) {
        return null;
      }

      const assinatura = await assinaturaDaLoja(lojaResolvida.id);
      return {
        lojaId: lojasRows[0].id,
        nome: lojasRows[0].nome,
        slug: lojasRows[0].slug,
        assinatura,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}
