// Cadastro guiado de armacao: rascunho, 5 fotos da camera, ficha, geracao do 3D e publicacao.
// Todas as funcoes rodam sob withLoja (RLS). O estado do cadastro e calculado em apps/web
// (statusDoCadastro, em @provotica/shared); aqui so se grava o que ja foi decidido.

import type { Sql } from "postgres";
import { withLoja } from "./connection";
import { ErroLoja, tratarErroPostgres } from "./lojas";

export type PosicaoCaptura = "frente" | "lateral_esquerda" | "lateral_direita" | "tras" | "cima";

export type StatusCadastroDb = "rascunho" | "fotos_ok" | "gerando" | "refazer_foto" | "pronta" | "publicada";

const ORDEM_POSICOES: PosicaoCaptura[] = ["frente", "lateral_esquerda", "lateral_direita", "tras", "cima"];

export interface Captura {
  posicao: PosicaoCaptura;
  chave: string;
  chaveTratada: string | null;
}

export type TipoFotoExtra = "em_uso" | "na_caixa" | "detalhe" | "ambiente";

export interface FotoExtraCadastro {
  id: string;
  chave: string;
  tipo: TipoFotoExtra | null;
  ordem: number;
}

export interface Cadastro {
  id: string;
  lojaId: string;
  status: StatusCadastroDb;
  marca: string;
  nome: string;
  descricao: string | null;
  tipo: string | null;
  precoCentavos: number | null;
  corArmacao: string | null;
  corLente: string | null;
  material: string | null;
  medidaFrenteMm: number | null;
  medidaPonteMm: number | null;
  medidaHasteMm: number | null;
  glbChave: string | null;
  glbTamanhoBytes: number | null;
  fotoFrenteChave: string | null;
  fotoLadoChave: string | null;
  geracaoTentativa: number;
  geracaoErro: string | null;
  criadoEm: Date;
  capturas: Captura[];
  extras: FotoExtraCadastro[];
}

export interface CadastroResumo {
  id: string;
  marca: string;
  nome: string;
  status: StatusCadastroDb;
  fotosCapturadas: number;
  temGlb: boolean;
  fotoFrenteChave: string | null;
  criadoEm: Date;
}

export interface FichaGuiadaDados {
  marca: string;
  modelo: string;
  material: string;
  frenteMm: number;
  ponteMm: number;
  hasteMm: number;
  precoCentavos?: number | null;
  tipo?: string | null;
}

export interface ResultadoGeracaoDados {
  glbChave: string;
  glbTamanhoBytes: number;
  fotoFrenteChave: string | null;
  fotoLadoChave: string | null;
  tratadas: Partial<Record<PosicaoCaptura, string>>;
  corArmacao?: string | null;
  corLente?: string | null;
  descricao?: string | null;
}

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

async function lerCapturas(sql: Sql, produtoId: string): Promise<Captura[]> {
  const capturas = await sql<{ posicao: PosicaoCaptura; chave: string; chave_tratada: string | null }[]>`
    SELECT posicao, chave, chave_tratada FROM produto_capturas WHERE produto_id = ${produtoId}
  `;
  return capturas
    .map((c) => ({ posicao: c.posicao, chave: c.chave, chaveTratada: c.chave_tratada }))
    .sort((a, b) => ORDEM_POSICOES.indexOf(a.posicao) - ORDEM_POSICOES.indexOf(b.posicao));
}

function mapearCadastro(row: Record<string, any>, capturas: Captura[], extras: FotoExtraCadastro[]): Cadastro {
  return {
    id: row.id,
    lojaId: row.loja_id,
    status: row.cadastro_status,
    marca: row.marca ?? "",
    nome: row.nome ?? "",
    descricao: row.descricao ?? null,
    tipo: row.tipo ?? null,
    precoCentavos: num(row.preco_centavos),
    corArmacao: row.cor_armacao ?? null,
    corLente: row.cor_lente ?? null,
    material: row.material ?? null,
    medidaFrenteMm: num(row.medida_frente_mm),
    medidaPonteMm: num(row.medida_ponte_mm),
    medidaHasteMm: num(row.medida_haste_mm),
    glbChave: row.glb_chave ?? null,
    glbTamanhoBytes: num(row.glb_tamanho_bytes),
    fotoFrenteChave: row.foto_frente_chave ?? null,
    fotoLadoChave: row.foto_lado_chave ?? null,
    geracaoTentativa: Number(row.geracao_tentativa ?? 0),
    geracaoErro: row.cadastro_status === "gerando" ? null : row.geracao_erro ?? null,
    criadoEm: row.criado_em,
    capturas,
    extras,
  };
}

export async function criarRascunho(lojaId: string): Promise<string> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ id: string }[]>`
        INSERT INTO produtos (loja_id, nome, marca, cadastro_status)
        VALUES (${lojaId}, '', '', 'rascunho')
        RETURNING id
      `;
      return rows[0].id;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function obterCadastro(lojaId: string, id: string): Promise<Cadastro | null> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<Record<string, any>[]>`SELECT * FROM produtos WHERE id = ${id}`;
      if (rows.length === 0) return null;

      const capturas = await lerCapturas(sql, id);

      const extras = await sql<{ id: string; chave: string; tipo: TipoFotoExtra | null; ordem: number }[]>`
        SELECT id, chave, tipo, ordem FROM produto_fotos WHERE produto_id = ${id} ORDER BY ordem, id
      `;

      return mapearCadastro(
        rows[0],
        capturas,
        extras.map((e) => ({ id: e.id, chave: e.chave, tipo: e.tipo, ordem: Number(e.ordem) })),
      );
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function listarCadastros(lojaId: string): Promise<CadastroResumo[]> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<Record<string, any>[]>`
        SELECT p.id, p.marca, p.nome, p.cadastro_status, p.glb_chave, p.foto_frente_chave, p.criado_em,
               (SELECT count(*) FROM produto_capturas c WHERE c.produto_id = p.id) AS fotos
        FROM produtos p
        ORDER BY p.criado_em DESC, p.id DESC
      `;
      return rows.map((r) => ({
        id: r.id,
        marca: r.marca ?? "",
        nome: r.nome ?? "",
        status: r.cadastro_status,
        fotosCapturadas: Number(r.fotos),
        temGlb: Boolean(r.glb_chave),
        fotoFrenteChave: r.foto_frente_chave ?? null,
        criadoEm: r.criado_em,
      }));
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

function exigirCadastroEditavelParaCaptura(status: StatusCadastroDb | undefined): void {
  if (!status) throw new ErroLoja("produto_nao_encontrado");
  if (!["rascunho", "fotos_ok", "refazer_foto"].includes(status)) {
    throw new ErroLoja("cadastro_fechado");
  }
}

/** Verifica se vale iniciar o upload. A gravação repete a verificação sob bloqueio. */
export async function validarCadastroParaCaptura(lojaId: string, produtoId: string): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    const [produto] = await sql<{ cadastro_status: StatusCadastroDb }[]>`
      SELECT cadastro_status FROM produtos WHERE id = ${produtoId}
    `;
    exigirCadastroEditavelParaCaptura(produto?.cadastro_status);
  });
}

/** Guarda a foto de uma posição e retorna as chaves que a captura deixou de usar. */
export async function salvarCaptura(
  lojaId: string,
  produtoId: string,
  posicao: PosicaoCaptura,
  chave: string,
): Promise<{ chaveAnterior: string | null; chaveTratadaAnterior: string | null }> {
  type FotoAnterior = { chave: string; chave_tratada: string | null; versao: string };
  let primeiraLeitura: FotoAnterior | null | undefined;
  return withLoja(lojaId, async (sql) => {
    try {
      // FOR UPDATE: a geracao e a troca de foto nao andam juntas.
      const produto = await sql<{ cadastro_status: StatusCadastroDb }[]>`
        SELECT cadastro_status FROM produtos WHERE id = ${produtoId} FOR UPDATE
      `;
      if (produto.length === 0) throw new ErroLoja("produto_nao_encontrado");
      const [anterior] = await sql<FotoAnterior[]>`
        SELECT chave, chave_tratada, xmin::text AS versao FROM produto_capturas
        WHERE produto_id = ${produtoId} AND posicao = ${posicao}
      `;
      const chaveAtual = anterior?.chave ?? null;
      if (chaveAtual === chave) {
        const original = primeiraLeitura === undefined ? anterior : primeiraLeitura;
        return { chaveAnterior: original?.chave ?? null, chaveTratadaAnterior: original?.chave_tratada ?? null };
      }
      // Uma repetição de withLoja não reaplica o upload sobre uma troca posterior.
      if (primeiraLeitura !== undefined
        && (chaveAtual !== (primeiraLeitura?.chave ?? null) || anterior?.versao !== primeiraLeitura?.versao)) {
        throw new ErroLoja("captura_substituida");
      }
      exigirCadastroEditavelParaCaptura(produto[0].cadastro_status);
      primeiraLeitura ??= anterior ?? null;

      await sql`
        INSERT INTO produto_capturas (loja_id, produto_id, posicao, chave)
        VALUES (${lojaId}, ${produtoId}, ${posicao}, ${chave})
        ON CONFLICT (produto_id, posicao)
        DO UPDATE SET chave = EXCLUDED.chave, chave_tratada = NULL, criado_em = now()
      `;

      return {
        chaveAnterior: chaveAtual,
        chaveTratadaAnterior: anterior?.chave_tratada ?? null,
      };
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

export async function salvarFichaGuiada(lojaId: string, produtoId: string, ficha: FichaGuiadaDados): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ id: string }[]>`
        UPDATE produtos SET
          marca = ${ficha.marca},
          nome = ${ficha.modelo},
          material = ${ficha.material},
          medida_frente_mm = ${ficha.frenteMm},
          medida_ponte_mm = ${ficha.ponteMm},
          medida_haste_mm = ${ficha.hasteMm},
          preco_centavos = ${ficha.precoCentavos ?? null},
          tipo = ${ficha.tipo ?? null},
          atualizado_em = now()
        WHERE id = ${produtoId}
        RETURNING id
      `;
      if (rows.length === 0) throw new ErroLoja("produto_nao_encontrado");
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

export async function definirEstadoCadastro(
  lojaId: string,
  produtoId: string,
  estado: { status: StatusCadastroDb; tentativa?: number; erro?: string | null },
): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      const recalculo = (estado.status === "rascunho" || estado.status === "fotos_ok")
        && estado.tentativa === undefined && estado.erro === undefined;
      const rows = await sql<{ id: string }[]>`
        UPDATE produtos SET
          cadastro_status = ${estado.status},
          geracao_tentativa = COALESCE(${estado.tentativa ?? null}::int, geracao_tentativa),
          geracao_erro = ${estado.erro ?? null},
          atualizado_em = now()
        WHERE id = ${produtoId}
          AND (cadastro_status <> 'publicada' OR ${estado.status} = 'publicada')
          AND (NOT ${recalculo} OR cadastro_status IN ('rascunho', 'fotos_ok', 'refazer_foto'))
        RETURNING id
      `;
      // Um recálculo atrasado pode chegar depois da publicação ou da reserva do motor.
      if (rows.length === 0) {
        const existe = await sql`SELECT id FROM produtos WHERE id = ${produtoId}`;
        if (existe.length === 0) throw new ErroLoja("produto_nao_encontrado");
      }
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

/** O motor terminou: grava o GLB, as fotos tratadas e o que a IA descreveu, e marca como pronta. */
export async function salvarResultadoGeracao(
  lojaId: string,
  produtoId: string,
  r: ResultadoGeracaoDados,
  dona: { tentativa: number; reserva: string },
): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      const [produto] = await sql<{
        cadastro_status: StatusCadastroDb;
        geracao_tentativa: number;
        geracao_erro: string | null;
        glb_chave: string | null;
      }[]>`
        SELECT cadastro_status, geracao_tentativa, geracao_erro, glb_chave
        FROM produtos WHERE id = ${produtoId} FOR UPDATE
      `;
      if (!produto) throw new ErroLoja("produto_nao_encontrado");
      const mesmaTentativa = produto.geracao_tentativa === dona.tentativa;
      if (mesmaTentativa && produto.glb_chave === r.glbChave
        && (produto.cadastro_status === "pronta" || produto.cadastro_status === "publicada")) return;
      if (!mesmaTentativa || produto.cadastro_status !== "gerando" || produto.geracao_erro !== dona.reserva) {
        throw new ErroLoja("cadastro_fechado");
      }
      await sql`
        UPDATE produtos SET
          glb_chave = ${r.glbChave},
          glb_tamanho_bytes = ${r.glbTamanhoBytes},
          foto_frente_chave = ${r.fotoFrenteChave},
          foto_lado_chave = ${r.fotoLadoChave},
          cor_armacao = COALESCE(${r.corArmacao ?? null}, cor_armacao),
          cor_lente = COALESCE(${r.corLente ?? null}, cor_lente),
          descricao = COALESCE(${r.descricao ?? null}, descricao),
          cadastro_status = 'pronta',
          geracao_erro = NULL,
          atualizado_em = now()
        WHERE id = ${produtoId}
      `;

      for (const [posicao, chaveTratada] of Object.entries(r.tratadas)) {
        await sql`
          UPDATE produto_capturas SET chave_tratada = ${chaveTratada}
          WHERE produto_id = ${produtoId} AND posicao = ${posicao}
        `;
      }
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

export async function publicarCadastro(
  lojaId: string,
  produtoId: string,
  validarFichaSem3d?: (cadastro: Cadastro) => boolean,
): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      // A captura também bloqueia esta linha antes de trocar a chave da foto.
      const [produto] = await sql<(Record<string, any> & {
        cadastro_status: StatusCadastroDb;
        foto_frente_chave: string | null;
        foto_lado_chave: string | null;
        glb_chave: string | null;
      })[]>`
        SELECT * FROM produtos WHERE id = ${produtoId} FOR UPDATE
      `;
      if (!produto) throw new ErroLoja("cadastro_nao_pronto");
      if (produto.cadastro_status === "publicada") return;

      let frente = produto.foto_frente_chave;
      let lado = produto.foto_lado_chave;
      if (validarFichaSem3d) {
        if (produto.cadastro_status === "gerando") throw new ErroLoja("cadastro_nao_pronto");
        const capturas = await lerCapturas(sql, produtoId);
        const fotos = new Map(capturas.map((c) => [c.posicao, c.chave]));
        if (!ORDEM_POSICOES.every((posicao) => fotos.get(posicao)?.trim())
          || !validarFichaSem3d(mapearCadastro(produto, capturas, []))) {
          throw new ErroLoja("cadastro_nao_pronto");
        }
        frente = (produto.glb_chave ? frente : null) ?? fotos.get("frente")!;
        lado = (produto.glb_chave ? lado : null) ?? fotos.get("lateral_esquerda")!;
      } else if (produto.cadastro_status !== "pronta") {
        throw new ErroLoja("cadastro_nao_pronto");
      }

      await sql`
        UPDATE produtos SET cadastro_status = 'publicada', foto_frente_chave = ${frente},
          foto_lado_chave = ${lado}, atualizado_em = now()
        WHERE id = ${produtoId}
      `;
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

/** Descricao (da IA ou editada pelo lojista). Cores so mudam quando vierem no argumento. */
export async function salvarDescricao(
  lojaId: string,
  produtoId: string,
  dados: { descricao: string; corArmacao?: string | null; corLente?: string | null },
): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ id: string }[]>`
        UPDATE produtos SET
          descricao = ${dados.descricao},
          cor_armacao = COALESCE(${dados.corArmacao ?? null}, cor_armacao),
          cor_lente = COALESCE(${dados.corLente ?? null}, cor_lente),
          atualizado_em = now()
        WHERE id = ${produtoId}
        RETURNING id
      `;
      if (rows.length === 0) throw new ErroLoja("produto_nao_encontrado");
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

/**
 * Reserva a próxima tentativa de forma atômica. Só o mesmo identificador pode repetir a reserva;
 * chamadas concorrentes com identificadores diferentes recebem false.
 */
export async function reservarGeracao(
  lojaId: string,
  produtoId: string,
  tentativa: number,
  reserva: string | null = null,
): Promise<boolean> {
  return withLoja(lojaId, async (sql) => {
    try {
      // Durante 'gerando', geracao_erro guarda o identificador privado da reserva para repetir um commit ambíguo.
      const rows = await sql<{ id: string }[]>`
        UPDATE produtos SET
          cadastro_status = 'gerando',
          geracao_tentativa = ${tentativa},
          geracao_erro = ${reserva},
          atualizado_em = now()
        WHERE id = ${produtoId}
          AND (
            (cadastro_status IN ('rascunho', 'fotos_ok', 'refazer_foto') AND geracao_tentativa = ${tentativa - 1})
            OR (cadastro_status = 'gerando' AND geracao_tentativa = ${tentativa} AND geracao_erro = ${reserva})
          )
        RETURNING id
      `;
      return rows.length > 0;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function liberarReservaGeracao(
  lojaId: string,
  produtoId: string,
  tentativa: number,
  reserva: string,
  estado: { status: "rascunho" | "fotos_ok" | "refazer_foto"; erro?: string | null },
): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      await sql`
        UPDATE produtos SET cadastro_status = ${estado.status}, geracao_erro = ${estado.erro ?? null}, atualizado_em = now()
        WHERE id = ${produtoId} AND cadastro_status = 'gerando'
          AND geracao_tentativa = ${tentativa} AND geracao_erro = ${reserva}
      `;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

/** Salva so os campos que vieram, para o lojista poder sair no meio da ficha sem perder o que digitou. */
export async function salvarFichaParcial(
  lojaId: string,
  produtoId: string,
  ficha: Partial<Omit<FichaGuiadaDados, "tipo">>,
): Promise<void> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ id: string }[]>`
        UPDATE produtos SET
          marca = COALESCE(${ficha.marca ?? null}::text, marca),
          nome = COALESCE(${ficha.modelo ?? null}::text, nome),
          material = COALESCE(${ficha.material ?? null}::text, material),
          medida_frente_mm = COALESCE(${ficha.frenteMm ?? null}::numeric, medida_frente_mm),
          medida_ponte_mm = COALESCE(${ficha.ponteMm ?? null}::numeric, medida_ponte_mm),
          medida_haste_mm = COALESCE(${ficha.hasteMm ?? null}::numeric, medida_haste_mm),
          preco_centavos = COALESCE(${ficha.precoCentavos ?? null}::int, preco_centavos),
          atualizado_em = now()
        WHERE id = ${produtoId}
        RETURNING id
      `;
      if (rows.length === 0) throw new ErroLoja("produto_nao_encontrado");
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

/** Foto extra (em uso, na caixa, detalhe, ambiente): aparece no catalogo e nao entra no 3D. Maximo de 8 por armacao. */
export async function adicionarFotoExtra(
  lojaId: string,
  produtoId: string,
  chave: string,
  tipo: TipoFotoExtra,
): Promise<{ id: string }> {
  return withLoja(lojaId, async (sql) => {
    try {
      const produto = await sql`SELECT id FROM produtos WHERE id = ${produtoId} FOR UPDATE`;
      if (produto.length === 0) throw new ErroLoja("produto_nao_encontrado");

      const [{ proxima }] = await sql<{ proxima: number }[]>`
        SELECT COALESCE(MAX(ordem), -1) + 1 AS proxima FROM produto_fotos WHERE produto_id = ${produtoId}
      `;
      const rows = await sql<{ id: string }[]>`
        INSERT INTO produto_fotos (loja_id, produto_id, chave, ordem, tipo)
        VALUES (${lojaId}, ${produtoId}, ${chave}, ${Number(proxima)}, ${tipo})
        RETURNING id
      `;
      return { id: rows[0].id };
    } catch (err) {
      if (err instanceof ErroLoja) throw err;
      tratarErroPostgres(err);
    }
  });
}

/** Remove uma foto extra e devolve a chave do arquivo, para quem chama apagar do armazenamento. */
export async function removerFotoExtra(lojaId: string, produtoId: string, fotoId: string): Promise<string | null> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ chave: string }[]>`
        DELETE FROM produto_fotos WHERE id = ${fotoId} AND produto_id = ${produtoId} RETURNING chave
      `;
      return rows[0]?.chave ?? null;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}
