import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import {
  criarArmazenamentoLocal,
  criarTokenUpload,
  verificarTokenUpload,
  gravarUploadLocal,
  lerArquivoLocal,
  caminhoParaChave,
} from "../src/local";

describe("driver local", () => {
  const dirTeste = join(tmpdir(), `provotica-storage-test-${randomUUID()}`);
  const arm = criarArmazenamentoLocal();
  const lojaId = "loja-teste-local";
  const chaveValida = `lojas/${lojaId}/foto_frente/oculos.jpg`;

  beforeAll(async () => {
    process.env.STORAGE_LOCAL_DIR = dirTeste;
    await mkdir(dirTeste, { recursive: true });
  });

  afterAll(async () => {
    delete process.env.STORAGE_LOCAL_DIR;
    await rm(dirTeste, { recursive: true, force: true }).catch(() => {});
  });

  it("gerar token: gera token valido e url com method PUT", async () => {
    const res = await arm.gerarUrlUpload({
      chave: chaveValida,
      contentType: "image/jpeg",
      tamanho: 100,
    });

    expect(res.method).toBe("PUT");
    expect(res.url).toMatch(/^\/api\/upload\/local\?token=/);
    expect(res.headers).toEqual({ "Content-Type": "image/jpeg" });

    const token = res.url.split("token=")[1];
    const payload = verificarTokenUpload(token);
    expect(payload.chave).toBe(chaveValida);
    expect(payload.contentType).toBe("image/jpeg");
    expect(payload.tamanho).toBe(100);
    expect(payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("gravar com tamanho certo: salva o arquivo e permite leitura posterior", async () => {
    const conteudo = Buffer.from("Conteudo de teste exatamente com 32 bytes!", "utf8");
    const tamanho = conteudo.length;
    const chave = `lojas/${lojaId}/foto_lado/teste-32.jpg`;

    const token = criarTokenUpload({
      chave,
      contentType: "image/jpeg",
      tamanho,
    });

    const gravado = await gravarUploadLocal(token, conteudo);
    expect(gravado.chave).toBe(chave);
    expect(gravado.tamanho).toBe(tamanho);

    const lido = await lerArquivoLocal(chave);
    expect(lido).not.toBeNull();
    expect(lido?.tamanho).toBe(tamanho);
    expect(lido?.contentType).toBe("image/jpeg");
    expect(lido?.conteudo.equals(conteudo)).toBe(true);
  });

  it("recusar tamanho diferente: falha se receber menos ou mais bytes que o declarado", async () => {
    const chaveMenor = `lojas/${lojaId}/foto_lado/menor.jpg`;
    const tokenMenor = criarTokenUpload({
      chave: chaveMenor,
      contentType: "image/jpeg",
      tamanho: 50,
    });

    // Envia apenas 20 bytes quando esperava 50
    const bufferMenor = Buffer.alloc(20, 1);
    await expect(gravarUploadLocal(tokenMenor, bufferMenor)).rejects.toThrow(
      /Tamanho recebido diferente/,
    );

    const chaveMaior = `lojas/${lojaId}/foto_lado/maior.jpg`;
    const tokenMaior = criarTokenUpload({
      chave: chaveMaior,
      contentType: "image/jpeg",
      tamanho: 30,
    });

    // Envia 60 bytes quando esperava 30
    const bufferMaior = Buffer.alloc(60, 2);
    await expect(gravarUploadLocal(tokenMaior, bufferMaior)).rejects.toThrow(
      /Tamanho recebido diferente/,
    );
  });

  it("recusar token adulterado: falha na verificacao quando payload ou assinatura mudam", async () => {
    const tokenOriginal = criarTokenUpload({
      chave: chaveValida,
      contentType: "image/jpeg",
      tamanho: 10,
    });

    const [payloadB64, assinatura] = tokenOriginal.split(".");
    // Modifica a assinatura
    const assinaturaAdulterada = assinatura.replace(/^./, assinatura[0] === "a" ? "b" : "a");
    const tokenAdulterado = `${payloadB64}.${assinaturaAdulterada}`;

    expect(() => verificarTokenUpload(tokenAdulterado)).toThrow(/Token adulterado/);
    await expect(
      gravarUploadLocal(tokenAdulterado, Buffer.alloc(10)),
    ).rejects.toThrow(/Token adulterado/);
  });

  it("recusar token vencido: falha quando expiracao esta no passado", async () => {
    const tokenVencido = criarTokenUpload({
      chave: chaveValida,
      contentType: "image/jpeg",
      tamanho: 10,
      expiraEmSegundos: -30,
    });

    expect(() => verificarTokenUpload(tokenVencido)).toThrow(/Token vencido/);
    await expect(
      gravarUploadLocal(tokenVencido, Buffer.alloc(10)),
    ).rejects.toThrow(/Token vencido/);
  });

  it("recusar caminho fora de .storage-local: rejeita chave com .. ou sequencias proibidas", async () => {
    const chaveProibida = `lojas/${lojaId}/../../fora.txt`;

    expect(() => caminhoParaChave(chaveProibida)).toThrow(
      /Caminho fora do diretorio permitido/,
    );

    expect(() =>
      criarTokenUpload({
        chave: chaveProibida,
        contentType: "text/plain",
        tamanho: 10,
      }),
    ).toThrow(/Caminho fora do diretorio permitido/);
  });

  it("inspecionar devolve tamanho e primeiros 16 bytes", async () => {
    const dados = Buffer.from([
      0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
      0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
      0x10, 0x11, 0x12, 0x13,
    ]);
    const chave = `lojas/${lojaId}/foto_frente/inspecao.png`;

    const token = criarTokenUpload({
      chave,
      contentType: "image/png",
      tamanho: dados.length,
    });

    await gravarUploadLocal(token, dados);

    const insp = await arm.inspecionar(chave);
    expect(insp).not.toBeNull();
    expect(insp?.tamanho).toBe(dados.length);
    expect(insp?.contentType).toBe("image/png");
    expect(insp?.primeirosBytes).toHaveLength(16);
    expect(insp?.primeirosBytes).toEqual(
      new Uint8Array(dados.subarray(0, 16)),
    );
  });

  it("inspecionar de chave inexistente devolve null", async () => {
    const insp = await arm.inspecionar(`lojas/${lojaId}/foto_frente/inexistente.jpg`);
    expect(insp).toBeNull();
  });

  it("remover apaga o arquivo do armazenamento", async () => {
    const conteudo = Buffer.from("Arquivo a ser removido", "utf8");
    const chave = `lojas/${lojaId}/foto_frente/apagar.jpg`;

    const token = criarTokenUpload({
      chave,
      contentType: "image/jpeg",
      tamanho: conteudo.length,
    });

    await gravarUploadLocal(token, conteudo);
    expect(await arm.inspecionar(chave)).not.toBeNull();

    await arm.remover([chave]);

    expect(await arm.inspecionar(chave)).toBeNull();
    expect(await lerArquivoLocal(chave)).toBeNull();
  });

  it("salvar grava no servidor e ler devolve o mesmo conteudo", async () => {
    const chave = `lojas/${lojaId}/tratadas/servidor.png`;
    const conteudo = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

    await arm.salvar(chave, conteudo, "image/png");

    expect(await arm.ler(chave)).toEqual(conteudo);
    expect((await arm.inspecionar(chave))?.contentType).toBe("image/png");
  });

  it("ler de chave inexistente devolve null e salvar recusa caminho fora da pasta", async () => {
    expect(await arm.ler(`lojas/${lojaId}/tratadas/nao-existe.png`)).toBeNull();
    await expect(arm.salvar(`lojas/${lojaId}/../fora.png`, Buffer.from("x"), "image/png")).rejects.toThrow();
  });

  it("urlPublica monta endereco com a base configurada", () => {
    const chave = `lojas/${lojaId}/foto_frente/exemplo.jpg`;
    expect(arm.urlPublica(chave)).toBe(
      `http://app.localhost:3000/api/arquivos/${chave}`,
    );

    process.env.STORAGE_PUBLIC_BASE_URL = "https://cdn.provotica.com.br/arquivos";
    expect(arm.urlPublica(chave)).toBe(
      `https://cdn.provotica.com.br/arquivos/${chave}`,
    );
    delete process.env.STORAGE_PUBLIC_BASE_URL;
  });
});
