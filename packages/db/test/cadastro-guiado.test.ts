/**
 * Cadastro guiado de armacao (packages/db/src/cadastro-guiado.ts):
 * rascunho, 5 capturas, ficha, estado da geracao, publicacao e isolamento por loja.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}
import {
  closeAll,
  getSqlOwner,
  obterCatalogoPorSlug,
  obterCadastro,
  criarRascunho,
  definirEstadoCadastro,
  liberarReservaGeracao,
  listarCadastros,
  listarProdutos,
  contarProdutos,
  publicarCadastro,
  adicionarFotoExtra,
  removerFotoExtra,
  reservarGeracao,
  salvarFichaParcial,
  salvarCaptura,
  validarCadastroParaCaptura,
  salvarDescricao,
  salvarFichaGuiada,
  salvarResultadoGeracao,
} from "../src/index";

const prefixo = `test-cg-${randomUUID().slice(0, 8)}`;
const lojaA = randomUUID();
const lojaB = randomUUID();

describe("Cadastro guiado (@provotica/db)", () => {
  beforeAll(async () => {
    const sql = getSqlOwner();
    for (const [id, sufixo] of [
      [lojaA, "a"],
      [lojaB, "b"],
    ]) {
      await sql`
        INSERT INTO lojas (id, slug, nome, plano, whatsapp)
        VALUES (${id}, ${`${prefixo}-${sufixo}`}, ${`Loja ${sufixo}`}, 'vitrine', '11999990000')
      `;
    }
  });

  afterAll(async () => {
    const sql = getSqlOwner();
    await sql`DELETE FROM produto_capturas WHERE loja_id IN (${lojaA}, ${lojaB})`;
    await sql`DELETE FROM produto_fotos WHERE loja_id IN (${lojaA}, ${lojaB})`;
    await sql`DELETE FROM produtos WHERE loja_id IN (${lojaA}, ${lojaB})`;
    await sql`DELETE FROM configuracoes_loja WHERE loja_id IN (${lojaA}, ${lojaB})`;
    await sql`DELETE FROM slugs_bloqueados WHERE loja_id IN (${lojaA}, ${lojaB})`;
    await sql`DELETE FROM lojas WHERE id IN (${lojaA}, ${lojaB})`;
    await closeAll();
  });

  it("o rascunho nasce vazio e fora do catalogo", async () => {
    const id = await criarRascunho(lojaA);
    const cadastro = await obterCadastro(lojaA, id);
    expect(cadastro).toMatchObject({ id, status: "rascunho", capturas: [], geracaoTentativa: 0 });

    const catalogo = await obterCatalogoPorSlug(`${prefixo}-a`);
    const ids = (catalogo as any)?.produtos?.map((p: { id: string }) => p.id) ?? [];
    expect(ids).not.toContain(id);
  });

  it("guarda uma captura por posicao e devolve a chave que foi trocada", async () => {
    const id = await criarRascunho(lojaA);
    const primeira = await salvarCaptura(lojaA, id, "frente", `lojas/${lojaA}/captura/1.jpg`);
    expect(primeira.chaveAnterior).toBeNull();

    const troca = await salvarCaptura(lojaA, id, "frente", `lojas/${lojaA}/captura/2.jpg`);
    expect(troca.chaveAnterior).toBe(`lojas/${lojaA}/captura/1.jpg`);

    const cadastro = await obterCadastro(lojaA, id);
    expect(cadastro?.capturas).toEqual([
      expect.objectContaining({ posicao: "frente", chave: `lojas/${lojaA}/captura/2.jpg`, chaveTratada: null }),
    ]);
  });

  it("consulta a elegibilidade pela loja e a revalida na escrita", async () => {
    const id = await criarRascunho(lojaA);
    await expect(validarCadastroParaCaptura(lojaA, id)).resolves.toBeUndefined();
    await expect(validarCadastroParaCaptura(lojaB, id)).rejects.toMatchObject({ codigo: "produto_nao_encontrado" });

    await definirEstadoCadastro(lojaA, id, { status: "gerando", tentativa: 1 });
    await expect(validarCadastroParaCaptura(lojaA, id)).rejects.toMatchObject({ codigo: "cadastro_fechado" });
    await expect(salvarCaptura(lojaA, id, "frente", `lojas/${lojaA}/captura/f.jpg`))
      .rejects.toMatchObject({ codigo: "cadastro_fechado" });
    expect((await obterCadastro(lojaA, id))?.capturas).toEqual([]);
  });

  it("reconhece a mesma captura depois da publicação e rejeita uma nova troca", async () => {
    const id = await criarRascunho(lojaA);
    const chave = `lojas/${lojaA}/captura/frente.jpg`;
    await salvarCaptura(lojaA, id, "frente", chave);
    await definirEstadoCadastro(lojaA, id, { status: "pronta" });
    await publicarCadastro(lojaA, id);

    await salvarCaptura(lojaA, id, "frente", chave);
    await expect(salvarCaptura(lojaA, id, "frente", `lojas/${lojaA}/captura/nova.jpg`))
      .rejects.toMatchObject({ codigo: "cadastro_fechado" });
    const cadastro = await obterCadastro(lojaA, id);
    expect(cadastro).toMatchObject({ status: "publicada", capturas: [{ posicao: "frente", chave, chaveTratada: null }] });
  });

  it("recusa posicao desconhecida", async () => {
    const id = await criarRascunho(lojaA);
    await expect(salvarCaptura(lojaA, id, "diagonal" as any, `lojas/${lojaA}/captura/x.jpg`)).rejects.toThrow();
  });

  it("salva a ficha: modelo vira o nome, medidas e material", async () => {
    const id = await criarRascunho(lojaA);
    await salvarFichaGuiada(lojaA, id, {
      marca: "Ray-Ban",
      modelo: "RB3025",
      material: "metal",
      frenteMm: 52,
      ponteMm: 18,
      hasteMm: 140,
      precoCentavos: 28900,
    });
    const cadastro = await obterCadastro(lojaA, id);
    expect(cadastro).toMatchObject({
      marca: "Ray-Ban",
      nome: "RB3025",
      material: "metal",
      medidaFrenteMm: 52,
      medidaPonteMm: 18,
      medidaHasteMm: 140,
      precoCentavos: 28900,
    });
  });

  it("registra o resultado da geracao e depois publica na loja", async () => {
    const id = await criarRascunho(lojaA);
    await salvarCaptura(lojaA, id, "frente", `lojas/${lojaA}/captura/f.jpg`);
    const reserva = randomUUID();
    expect(await reservarGeracao(lojaA, id, 1, reserva)).toBe(true);
    expect((await obterCadastro(lojaA, id))?.geracaoTentativa).toBe(1);

    const resultado = {
      glbChave: `lojas/${lojaA}/glb/m.glb`,
      glbTamanhoBytes: 1234,
      fotoFrenteChave: `lojas/${lojaA}/tratada/f.png`,
      fotoLadoChave: `lojas/${lojaA}/tratada/l.png`,
      tratadas: { frente: `lojas/${lojaA}/tratada/f.png` },
      corArmacao: "Preto fosco",
      corLente: "Transparente",
      descricao: "Armação de acetato preta.",
    };
    await expect(salvarResultadoGeracao(lojaA, id, resultado, { tentativa: 1, reserva: randomUUID() })).rejects.toMatchObject({ codigo: "cadastro_fechado" });
    await expect(salvarResultadoGeracao(lojaA, id, resultado, { tentativa: 0, reserva })).rejects.toMatchObject({ codigo: "cadastro_fechado" });
    await salvarResultadoGeracao(lojaA, id, resultado, { tentativa: 1, reserva });
    const pronta = await obterCadastro(lojaA, id);
    expect(pronta).toMatchObject({
      status: "pronta",
      glbChave: `lojas/${lojaA}/glb/m.glb`,
      corArmacao: "Preto fosco",
      descricao: "Armação de acetato preta.",
    });
    expect(pronta?.capturas[0].chaveTratada).toBe(`lojas/${lojaA}/tratada/f.png`);

    await publicarCadastro(lojaA, id);
    await salvarResultadoGeracao(lojaA, id, resultado, { tentativa: 1, reserva });
    expect((await obterCadastro(lojaA, id))?.status).toBe("publicada");
  });

  it("guarda a descricao da IA e as cores; editar depois nao mexe nas cores", async () => {
    const id = await criarRascunho(lojaA);
    await salvarDescricao(lojaA, id, { descricao: "Texto da IA", corArmacao: "Dourado", corLente: "Verde" });
    expect(await obterCadastro(lojaA, id)).toMatchObject({ descricao: "Texto da IA", corArmacao: "Dourado", corLente: "Verde" });

    await salvarDescricao(lojaA, id, { descricao: "Texto do lojista" });
    expect(await obterCadastro(lojaA, id)).toMatchObject({ descricao: "Texto do lojista", corArmacao: "Dourado" });
  });

  it("so publica o que esta pronto", async () => {
    const id = await criarRascunho(lojaA);
    await expect(publicarCadastro(lojaA, id)).rejects.toThrow();
  });

  it("publica as capturas originais uma vez e preserva o catálogo se o estado for recalculado", async () => {
    const id = await criarRascunho(lojaA);
    const validarFicha = (c: NonNullable<Awaited<ReturnType<typeof obterCadastro>>>) => c.nome === "Solar";
    const chave = (posicao: string) => `lojas/${lojaA}/captura/${posicao}.jpg`;
    await salvarFichaGuiada(lojaA, id, {
      marca: "Exemplo", modelo: "Solar", material: "acetato", frenteMm: 52, ponteMm: 18, hasteMm: 140,
    });
    for (const posicao of ["frente", "lateral_esquerda", "lateral_direita", "tras"] as const) {
      await salvarCaptura(lojaA, id, posicao, chave(posicao));
    }
    await expect(publicarCadastro(lojaA, id, validarFicha)).rejects.toMatchObject({ codigo: "cadastro_nao_pronto" });
    await salvarCaptura(lojaA, id, "cima", chave("cima"));
    await expect(publicarCadastro(lojaB, id, validarFicha)).rejects.toMatchObject({ codigo: "cadastro_nao_pronto" });

    await Promise.all([
      publicarCadastro(lojaA, id, validarFicha),
      publicarCadastro(lojaA, id, validarFicha),
    ]);
    await definirEstadoCadastro(lojaA, id, { status: "fotos_ok" });

    const catalogo = await obterCatalogoPorSlug(`${prefixo}-a`);
    expect(catalogo?.produtos.find((p) => p.id === id)).toMatchObject({
      fotoFrenteChave: chave("frente"), fotoLadoChave: chave("lateral_esquerda"), glbChave: null,
    });
  });

  it("falha na geracao guarda o motivo", async () => {
    const id = await criarRascunho(lojaA);
    await definirEstadoCadastro(lojaA, id, { status: "refazer_foto", erro: "Foto da frente desfocada" });
    expect(await obterCadastro(lojaA, id)).toMatchObject({
      status: "refazer_foto",
      geracaoErro: "Foto da frente desfocada",
    });
  });

  it("lista a fila so da loja, mais novos primeiro, com os produtos do cadastro antigo como publicados", async () => {
    const sql = getSqlOwner();
    const [antigo] = await sql<{ id: string }[]>`
      INSERT INTO produtos (loja_id, nome, marca) VALUES (${lojaB}, 'Antigo', 'X') RETURNING id
    `;
    const novo = await criarRascunho(lojaB);
    await salvarCaptura(lojaB, novo, "frente", `lojas/${lojaB}/captura/f.jpg`);
    const fila = await listarCadastros(lojaB);
    expect(fila.map((c) => c.id)).toEqual([novo, antigo.id]);
    expect(fila[0]).toMatchObject({ status: "rascunho", fotosCapturadas: 1 });
    expect(fila[1]).toMatchObject({ status: "publicada", fotosCapturadas: 0 });
  });

  it("a lista antiga de produtos so mostra os publicados", async () => {
    const id = await criarRascunho(lojaA);
    const antes = await contarProdutos(lojaA);
    expect((await listarProdutos(lojaA)).map((p) => p.id)).not.toContain(id);
    expect(antes).toBe((await listarProdutos(lojaA)).length);
  });

  it("so uma chamada reserva a tentativa de geracao", async () => {
    const id = await criarRascunho(lojaA);
    await definirEstadoCadastro(lojaA, id, { status: "fotos_ok" });
    const resultados = await Promise.all([reservarGeracao(lojaA, id, 1), reservarGeracao(lojaA, id, 1), reservarGeracao(lojaA, id, 1)]);
    expect(resultados.filter(Boolean)).toHaveLength(1);
    expect(await obterCadastro(lojaA, id)).toMatchObject({ status: "gerando", geracaoTentativa: 1 });
  });

  it("só a dona repete e libera a reserva, e a publicação disputa a mesma linha", async () => {
    const id = await criarRascunho(lojaA);
    await salvarFichaGuiada(lojaA, id, {
      marca: "Exemplo", modelo: "Solar", material: "acetato", frenteMm: 52, ponteMm: 18, hasteMm: 140,
    });
    for (const posicao of ["frente", "lateral_esquerda", "lateral_direita", "tras", "cima"] as const) {
      await salvarCaptura(lojaA, id, posicao, `lojas/${lojaA}/captura/${posicao}.jpg`);
    }
    const primeira = randomUUID();
    const outra = randomUUID();
    const validarFicha = (c: NonNullable<Awaited<ReturnType<typeof obterCadastro>>>) => c.nome === "Solar";

    expect(await reservarGeracao(lojaA, id, 1, primeira)).toBe(true);
    expect(await reservarGeracao(lojaA, id, 1, primeira)).toBe(true);
    expect(await reservarGeracao(lojaA, id, 1, outra)).toBe(false);
    await liberarReservaGeracao(lojaA, id, 1, outra, { status: "fotos_ok" });
    expect(await obterCadastro(lojaA, id)).toMatchObject({ status: "gerando", geracaoErro: null });
    await expect(publicarCadastro(lojaA, id, validarFicha)).rejects.toMatchObject({ codigo: "cadastro_nao_pronto" });

    await liberarReservaGeracao(lojaA, id, 1, primeira, { status: "fotos_ok" });
    await publicarCadastro(lojaA, id, validarFicha);
    expect(await reservarGeracao(lojaA, id, 2, outra)).toBe(false);
    expect(await obterCadastro(lojaA, id)).toMatchObject({ status: "publicada", geracaoTentativa: 1, geracaoErro: null });
  });

  it("nao reserva tentativa velha nem cadastro que ja esta gerando, pronto ou publicado", async () => {
    const id = await criarRascunho(lojaA);
    await definirEstadoCadastro(lojaA, id, { status: "refazer_foto", tentativa: 2, erro: "x" });
    expect(await reservarGeracao(lojaA, id, 2)).toBe(false); // a proxima e a 3
    expect(await reservarGeracao(lojaA, id, 3)).toBe(true);
    expect(await reservarGeracao(lojaA, id, 4)).toBe(false); // ja esta gerando
    await definirEstadoCadastro(lojaA, id, { status: "pronta" });
    expect(await reservarGeracao(lojaA, id, 4)).toBe(false);
  });

  it("nao troca foto de cadastro que ja esta gerando, pronto ou publicado", async () => {
    for (const status of ["gerando", "pronta", "publicada"] as const) {
      const id = await criarRascunho(lojaA);
      await definirEstadoCadastro(lojaA, id, { status });
      await expect(salvarCaptura(lojaA, id, "frente", `lojas/${lojaA}/captura/${status}.jpg`)).rejects.toMatchObject({
        codigo: "cadastro_fechado",
      });
    }
  });

  it("a ficha parcial grava so o que veio e nao apaga o resto", async () => {
    const id = await criarRascunho(lojaA);
    await salvarFichaParcial(lojaA, id, { marca: "Oakley", modelo: "Holbrook" });
    await salvarFichaParcial(lojaA, id, { material: "nylon", frenteMm: 55 });
    expect(await obterCadastro(lojaA, id)).toMatchObject({
      marca: "Oakley",
      nome: "Holbrook",
      material: "nylon",
      medidaFrenteMm: 55,
      medidaPonteMm: null,
    });
  });

  it("fotos extras: guarda na ordem, com o tipo, e aparecem no cadastro", async () => {
    const id = await criarRascunho(lojaA);
    const a1 = await adicionarFotoExtra(lojaA, id, `lojas/${lojaA}/extra/1.jpg`, "em_uso");
    await adicionarFotoExtra(lojaA, id, `lojas/${lojaA}/extra/2.jpg`, "detalhe");
    expect(a1.id).toBeTruthy();
    const cadastro = await obterCadastro(lojaA, id);
    expect(cadastro?.extras.map((e) => [e.chave, e.tipo])).toEqual([
      [`lojas/${lojaA}/extra/1.jpg`, "em_uso"],
      [`lojas/${lojaA}/extra/2.jpg`, "detalhe"],
    ]);
  });

  it("fotos extras: no maximo 8 e so os tipos do design", async () => {
    const id = await criarRascunho(lojaA);
    for (let i = 0; i < 8; i++) await adicionarFotoExtra(lojaA, id, `lojas/${lojaA}/extra/m${i}.jpg`, "ambiente");
    await expect(adicionarFotoExtra(lojaA, id, `lojas/${lojaA}/extra/m9.jpg`, "ambiente")).rejects.toMatchObject({ codigo: "limite_fotos" });
    const outro = await criarRascunho(lojaA);
    await expect(adicionarFotoExtra(lojaA, outro, `lojas/${lojaA}/extra/x.jpg`, "selfie" as any)).rejects.toThrow();
  });

  it("fotos extras: remover devolve a chave do arquivo e nao mexe em foto de outra loja", async () => {
    const id = await criarRascunho(lojaA);
    const { id: fotoId } = await adicionarFotoExtra(lojaA, id, `lojas/${lojaA}/extra/r.jpg`, "na_caixa");
    expect(await removerFotoExtra(lojaB, id, fotoId)).toBeNull();
    expect(await removerFotoExtra(lojaA, id, fotoId)).toBe(`lojas/${lojaA}/extra/r.jpg`);
    expect((await obterCadastro(lojaA, id))?.extras).toEqual([]);
  });

  it("uma loja nao enxerga nem mexe no cadastro da outra", async () => {
    const id = await criarRascunho(lojaA);
    expect(await obterCadastro(lojaB, id)).toBeNull();
    await expect(salvarCaptura(lojaB, id, "frente", `lojas/${lojaB}/captura/x.jpg`)).rejects.toThrow();
    expect((await listarCadastros(lojaB)).map((c) => c.id)).not.toContain(id);
  });
});
