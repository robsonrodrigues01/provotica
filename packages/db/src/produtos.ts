// Gestao de produtos no banco: funcoes da Fase 2
// Todas as funcoes executam sob withLoja(lojaId) com RLS ativo
// e traduzem erros do banco para ErroLoja.

import { withLoja } from "./connection";
import { tratarErroPostgres } from "./lojas";

export interface FotoExtra {
  id?: string;
  chave: string;
  ordem: number;
}

export interface ProdutoResumo {
  id: string;
  marca: string;
  nome: string;
  tipo: string | null;
  publico: string | null;
  precoCentavos: number | null;
  fotoFrenteChave: string | null;
  temGlb: boolean;
  criadoEm: Date;
  preco_centavos?: number | null;
  foto_frente_chave?: string | null;
  tem_glb?: boolean;
  criado_em?: Date;
}

export interface ProdutoDetalhes {
  id: string;
  lojaId: string;
  marca: string;
  nome: string;
  descricao: string | null;
  tipo: string | null;
  publico: string | null;
  precoCentavos: number | null;
  descontoPercentual: number | null;
  corArmacao: string | null;
  corLente: string | null;
  material: string | null;
  medidaFrenteMm: number | null;
  medidaHasteMm: number | null;
  medidaPonteMm: number | null;
  fotoFrenteChave: string | null;
  fotoLadoChave: string | null;
  glbChave: string | null;
  glbTamanhoBytes: number | null;
  criadoEm: Date;
  atualizadoEm: Date;
  fotosExtras: FotoExtra[];
  loja_id?: string;
  preco_centavos?: number | null;
  desconto_percentual?: number | null;
  cor_armacao?: string | null;
  cor_lente?: string | null;
  medida_frente_mm?: number | null;
  medida_haste_mm?: number | null;
  medida_ponte_mm?: number | null;
  foto_frente_chave?: string | null;
  foto_lado_chave?: string | null;
  glb_chave?: string | null;
  glb_tamanho_bytes?: number | null;
  criado_em?: Date;
  atualizado_em?: Date;
}

export interface CriarProdutoDados {
  marca: string;
  nome: string;
  descricao?: string | null;
  tipo?: string | null;
  publico?: string | null;
  precoCentavos?: number | null;
  descontoPercentual?: number | null;
  corArmacao?: string | null;
  corLente?: string | null;
  material?: string | null;
  medidaFrenteMm?: number | null;
  medidaHasteMm?: number | null;
  medidaPonteMm?: number | null;
  fotoFrenteChave?: string | null;
  fotoLadoChave?: string | null;
  glbChave?: string | null;
  glbTamanhoBytes?: number | null;
  fotosExtras?: Array<{ chave: string; ordem?: number }>;
}

export interface AtualizarProdutoDados {
  marca?: string;
  nome?: string;
  descricao?: string | null;
  tipo?: string | null;
  publico?: string | null;
  precoCentavos?: number | null;
  descontoPercentual?: number | null;
  corArmacao?: string | null;
  corLente?: string | null;
  material?: string | null;
  medidaFrenteMm?: number | null;
  medidaHasteMm?: number | null;
  medidaPonteMm?: number | null;
  fotoFrenteChave?: string | null;
  fotoLadoChave?: string | null;
  glbChave?: string | null;
  glbTamanhoBytes?: number | null;
  fotosExtras?: Array<{ chave: string; ordem?: number }>;
}

export interface ResultadoAtualizacaoProduto {
  chavesRemovidas: string[];
}

/**
 * Retorna a contagem total de produtos pertencentes a loja.
 */
export async function contarProdutos(lojaId: string): Promise<number> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ count: string | number }[]>`
        SELECT count(*) AS count FROM produtos
        WHERE cadastro_status = 'publicada'
      `;
      return Number(rows[0]?.count ?? 0);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Lista todos os produtos da loja informada.
 */
export async function listarProdutos(lojaId: string): Promise<ProdutoResumo[]> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<
        {
          id: string;
          marca: string;
          nome: string;
          tipo: string | null;
          publico: string | null;
          preco_centavos: number | null;
          foto_frente_chave: string | null;
          glb_chave: string | null;
          criado_em: Date;
        }[]
      >`
        SELECT
          id,
          marca,
          nome,
          tipo,
          publico,
          preco_centavos,
          foto_frente_chave,
          glb_chave,
          criado_em
        FROM produtos
        WHERE cadastro_status = 'publicada'
        ORDER BY criado_em DESC
      `;

      return rows.map((r) => {
        const precoCentavos = r.preco_centavos != null ? Number(r.preco_centavos) : null;
        const temGlb = Boolean(r.glb_chave && r.glb_chave.trim() !== "");
        return {
          id: r.id,
          marca: r.marca,
          nome: r.nome,
          tipo: r.tipo,
          publico: r.publico,
          precoCentavos,
          fotoFrenteChave: r.foto_frente_chave,
          temGlb,
          criadoEm: r.criado_em,
          preco_centavos: precoCentavos,
          foto_frente_chave: r.foto_frente_chave,
          tem_glb: temGlb,
          criado_em: r.criado_em,
        };
      });
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Obtem os detalhes de um produto especifico com suas fotos extras ordenadas.
 * Retorna null se o produto nao existir ou pertencer a outra loja.
 */
export async function obterProduto(
  lojaId: string,
  id: string,
): Promise<ProdutoDetalhes | null> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<
        {
          id: string;
          loja_id: string;
          marca: string;
          nome: string;
          descricao: string | null;
          tipo: string | null;
          publico: string | null;
          preco_centavos: number | null;
          desconto_percentual: number | null;
          cor_armacao: string | null;
          cor_lente: string | null;
          material: string | null;
          medida_frente_mm: string | number | null;
          medida_haste_mm: string | number | null;
          medida_ponte_mm: string | number | null;
          foto_frente_chave: string | null;
          foto_lado_chave: string | null;
          glb_chave: string | null;
          glb_tamanho_bytes: string | number | null;
          criado_em: Date;
          atualizado_em: Date;
        }[]
      >`
        SELECT *
        FROM produtos
        WHERE id = ${id}
      `;

      if (rows.length === 0) return null;
      const r = rows[0];

      const fotosRows = await sql<
        {
          id: string;
          chave: string;
          ordem: number;
        }[]
      >`
        SELECT id, chave, ordem
        FROM produto_fotos
        WHERE produto_id = ${id}
        ORDER BY ordem ASC, id ASC
      `;

      const fotosExtras: FotoExtra[] = fotosRows.map((f) => ({
        id: f.id,
        chave: f.chave,
        ordem: Number(f.ordem),
      }));

      const precoCentavos = r.preco_centavos != null ? Number(r.preco_centavos) : null;
      const descontoPercentual = r.desconto_percentual != null ? Number(r.desconto_percentual) : null;
      const medidaFrenteMm = r.medida_frente_mm != null ? Number(r.medida_frente_mm) : null;
      const medidaHasteMm = r.medida_haste_mm != null ? Number(r.medida_haste_mm) : null;
      const medidaPonteMm = r.medida_ponte_mm != null ? Number(r.medida_ponte_mm) : null;
      const glbTamanhoBytes = r.glb_tamanho_bytes != null ? Number(r.glb_tamanho_bytes) : null;

      return {
        id: r.id,
        lojaId: r.loja_id,
        marca: r.marca,
        nome: r.nome,
        descricao: r.descricao,
        tipo: r.tipo,
        publico: r.publico,
        precoCentavos,
        descontoPercentual,
        corArmacao: r.cor_armacao,
        corLente: r.cor_lente,
        material: r.material,
        medidaFrenteMm,
        medidaHasteMm,
        medidaPonteMm,
        fotoFrenteChave: r.foto_frente_chave,
        fotoLadoChave: r.foto_lado_chave,
        glbChave: r.glb_chave,
        glbTamanhoBytes,
        criadoEm: r.criado_em,
        atualizadoEm: r.atualizado_em,
        fotosExtras,
        loja_id: r.loja_id,
        preco_centavos: precoCentavos,
        desconto_percentual: descontoPercentual,
        cor_armacao: r.cor_armacao,
        cor_lente: r.cor_lente,
        medida_frente_mm: medidaFrenteMm,
        medida_haste_mm: medidaHasteMm,
        medida_ponte_mm: medidaPonteMm,
        foto_frente_chave: r.foto_frente_chave,
        foto_lado_chave: r.foto_lado_chave,
        glb_chave: r.glb_chave,
        glb_tamanho_bytes: glbTamanhoBytes,
        criado_em: r.criado_em,
        atualizado_em: r.atualizado_em,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Cria um novo produto para a loja.
 * Insere fotos extras em produto_fotos se fornecidas.
 * Lanca ErroLoja('limite_do_plano') se atingir limite do plano.
 * Lanca ErroLoja('limite_fotos') se passar de 8 fotos.
 */
export async function criarProduto(
  lojaId: string,
  dados: CriarProdutoDados,
): Promise<string> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ id: string }[]>`
        INSERT INTO produtos (
          loja_id,
          marca,
          nome,
          descricao,
          tipo,
          publico,
          preco_centavos,
          desconto_percentual,
          cor_armacao,
          cor_lente,
          material,
          medida_frente_mm,
          medida_haste_mm,
          medida_ponte_mm,
          foto_frente_chave,
          foto_lado_chave,
          glb_chave,
          glb_tamanho_bytes
        ) VALUES (
          ${lojaId},
          ${dados.marca ?? ""},
          ${dados.nome},
          ${dados.descricao ?? null},
          ${dados.tipo ?? null},
          ${dados.publico ?? null},
          ${dados.precoCentavos ?? null},
          ${dados.descontoPercentual ?? null},
          ${dados.corArmacao ?? null},
          ${dados.corLente ?? null},
          ${dados.material ?? null},
          ${dados.medidaFrenteMm ?? null},
          ${dados.medidaHasteMm ?? null},
          ${dados.medidaPonteMm ?? null},
          ${dados.fotoFrenteChave ?? null},
          ${dados.fotoLadoChave ?? null},
          ${dados.glbChave ?? null},
          ${dados.glbTamanhoBytes ?? null}
        )
        RETURNING id
      `;

      const id = rows[0].id;

      if (dados.fotosExtras && dados.fotosExtras.length > 0) {
        for (let i = 0; i < dados.fotosExtras.length; i++) {
          const f = dados.fotosExtras[i];
          await sql`
            INSERT INTO produto_fotos (
              loja_id,
              produto_id,
              chave,
              ordem
            ) VALUES (
              ${lojaId},
              ${id},
              ${f.chave},
              ${f.ordem ?? i}
            )
          `;
        }
      }

      return id;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Atualiza os campos de um produto da loja.
 * Substitui fotos extras se fotosExtras for fornecido.
 * Retorna as chaves desvinculadas deste produto. Outros registros podem referenciá-las.
 */
export async function atualizarProduto(
  lojaId: string,
  id: string,
  dados: AtualizarProdutoDados,
): Promise<ResultadoAtualizacaoProduto> {
  return withLoja(lojaId, async (sql) => {
    try {
      const existentes = await sql<
        {
          id: string;
          foto_frente_chave: string | null;
          foto_lado_chave: string | null;
          glb_chave: string | null;
        }[]
      >`
        SELECT id, foto_frente_chave, foto_lado_chave, glb_chave
        FROM produtos
        WHERE id = ${id}
      `;

      if (existentes.length === 0) {
        return { chavesRemovidas: [] };
      }

      const existente = existentes[0];
      const chavesRemovidas: string[] = [];

      if (
        dados.fotoFrenteChave !== undefined &&
        existente.foto_frente_chave &&
        dados.fotoFrenteChave !== existente.foto_frente_chave
      ) {
        chavesRemovidas.push(existente.foto_frente_chave);
      }

      if (
        dados.fotoLadoChave !== undefined &&
        existente.foto_lado_chave &&
        dados.fotoLadoChave !== existente.foto_lado_chave
      ) {
        chavesRemovidas.push(existente.foto_lado_chave);
      }

      if (
        dados.glbChave !== undefined &&
        existente.glb_chave &&
        dados.glbChave !== existente.glb_chave
      ) {
        chavesRemovidas.push(existente.glb_chave);
      }

      await sql`
        UPDATE produtos SET
          marca = CASE WHEN ${dados.marca !== undefined} THEN ${dados.marca ?? ""} ELSE marca END,
          nome = CASE WHEN ${dados.nome !== undefined} THEN ${dados.nome ?? ""} ELSE nome END,
          descricao = CASE WHEN ${dados.descricao !== undefined} THEN ${dados.descricao ?? null} ELSE descricao END,
          tipo = CASE WHEN ${dados.tipo !== undefined} THEN ${dados.tipo ?? null} ELSE tipo END,
          publico = CASE WHEN ${dados.publico !== undefined} THEN ${dados.publico ?? null} ELSE publico END,
          preco_centavos = CASE WHEN ${dados.precoCentavos !== undefined} THEN ${dados.precoCentavos ?? null} ELSE preco_centavos END,
          desconto_percentual = CASE WHEN ${dados.descontoPercentual !== undefined} THEN ${dados.descontoPercentual ?? null} ELSE desconto_percentual END,
          cor_armacao = CASE WHEN ${dados.corArmacao !== undefined} THEN ${dados.corArmacao ?? null} ELSE cor_armacao END,
          cor_lente = CASE WHEN ${dados.corLente !== undefined} THEN ${dados.corLente ?? null} ELSE cor_lente END,
          material = CASE WHEN ${dados.material !== undefined} THEN ${dados.material ?? null} ELSE material END,
          medida_frente_mm = CASE WHEN ${dados.medidaFrenteMm !== undefined} THEN ${dados.medidaFrenteMm ?? null} ELSE medida_frente_mm END,
          medida_haste_mm = CASE WHEN ${dados.medidaHasteMm !== undefined} THEN ${dados.medidaHasteMm ?? null} ELSE medida_haste_mm END,
          medida_ponte_mm = CASE WHEN ${dados.medidaPonteMm !== undefined} THEN ${dados.medidaPonteMm ?? null} ELSE medida_ponte_mm END,
          foto_frente_chave = CASE WHEN ${dados.fotoFrenteChave !== undefined} THEN ${dados.fotoFrenteChave ?? null} ELSE foto_frente_chave END,
          foto_lado_chave = CASE WHEN ${dados.fotoLadoChave !== undefined} THEN ${dados.fotoLadoChave ?? null} ELSE foto_lado_chave END,
          glb_chave = CASE WHEN ${dados.glbChave !== undefined} THEN ${dados.glbChave ?? null} ELSE glb_chave END,
          glb_tamanho_bytes = CASE WHEN ${dados.glbTamanhoBytes !== undefined} THEN ${dados.glbTamanhoBytes ?? null} ELSE glb_tamanho_bytes END,
          atualizado_em = now()
        WHERE id = ${id}
      `;

      if (dados.fotosExtras !== undefined) {
        const fotosAntigas = await sql<{ chave: string }[]>`
          SELECT chave FROM produto_fotos WHERE produto_id = ${id}
        `;
        const novasChaves = new Set(dados.fotosExtras.map((f) => f.chave));
        for (const foto of fotosAntigas) {
          if (foto.chave && !novasChaves.has(foto.chave)) {
            chavesRemovidas.push(foto.chave);
          }
        }

        await sql`DELETE FROM produto_fotos WHERE produto_id = ${id}`;

        for (let i = 0; i < dados.fotosExtras.length; i++) {
          const f = dados.fotosExtras[i];
          await sql`
            INSERT INTO produto_fotos (loja_id, produto_id, chave, ordem)
            VALUES (${lojaId}, ${id}, ${f.chave}, ${f.ordem ?? i})
          `;
        }
      }

      return { chavesRemovidas };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/**
 * Remove um produto e suas fotos extras vinculadas.
 * Retorna as chaves desvinculadas deste produto. Outros registros podem referenciá-las.
 */
export async function removerProduto(
  lojaId: string,
  id: string,
): Promise<{ chavesRemovidas: string[] }> {
  return withLoja(lojaId, async (sql) => {
    try {
      const existentes = await sql<
        {
          id: string;
          foto_frente_chave: string | null;
          foto_lado_chave: string | null;
          glb_chave: string | null;
        }[]
      >`
        SELECT id, foto_frente_chave, foto_lado_chave, glb_chave
        FROM produtos
        WHERE id = ${id}
      `;

      if (existentes.length === 0) {
        return { chavesRemovidas: [] };
      }

      const prod = existentes[0];
      const fotos = await sql<{ chave: string }[]>`
        SELECT chave FROM produto_fotos WHERE produto_id = ${id}
      `;

      const chavesRemovidas: string[] = [];
      if (prod.foto_frente_chave) chavesRemovidas.push(prod.foto_frente_chave);
      if (prod.foto_lado_chave) chavesRemovidas.push(prod.foto_lado_chave);
      if (prod.glb_chave) chavesRemovidas.push(prod.glb_chave);
      for (const f of fotos) {
        if (f.chave) chavesRemovidas.push(f.chave);
      }

      await sql`DELETE FROM produto_fotos WHERE produto_id = ${id}`;
      await sql`DELETE FROM produtos WHERE id = ${id}`;

      return { chavesRemovidas };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}
