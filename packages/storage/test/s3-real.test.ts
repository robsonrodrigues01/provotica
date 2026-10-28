import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { criarArmazenamento, chaveParaLoja, temVariaveisS3 } from "../src/index";

// Teste REAL contra o armazenamento S3. O bucket do .env.local e o mesmo do site no ar, entao o teste
// so roda quando pedido: S3_REAL=1 npm test -w @provotica/storage (alem das variaveis AWS_* e STORAGE_BUCKET).
const temS3 = temVariaveisS3() && process.env.S3_REAL === "1";
if (!temS3) {
  console.warn("[s3-real] PULADO: rode com S3_REAL=1 para gravar no bucket real.");
}

// PNG 1x1 valido
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);

describe.skipIf(!temS3)("armazenamento S3 real (Neon)", () => {
  it("envia por URL assinada, inspeciona, le pela URL publica e remove", async () => {
    const arm = criarArmazenamento("s3");
    const lojaId = randomUUID();
    const chave = chaveParaLoja(lojaId, "foto_frente", "png");
    try {
      const up = await arm.gerarUrlUpload({ chave, contentType: "image/png", tamanho: PNG.length });
      expect(up.url.startsWith("https://")).toBe(true);
      expect(up.method).toBe("PUT");

      const put = await fetch(up.url, { method: "PUT", headers: up.headers, body: PNG });
      expect(put.status).toBe(200);

      const info = await arm.inspecionar(chave);
      expect(info).not.toBeNull();
      expect(info!.tamanho).toBe(PNG.length);
      expect(info!.contentType).toBe("image/png");
      expect(Buffer.from(info!.primeirosBytes.slice(0, 4)).toString("hex")).toBe("89504e47");

      const publico = await fetch(arm.urlPublica(chave));
      expect(publico.status).toBe(200);
      expect(publico.headers.get("content-type")).toBe("image/png");
      expect((await publico.arrayBuffer()).byteLength).toBe(PNG.length);
    } finally {
      await arm.remover([chave]);
    }
    expect(await arm.inspecionar(chave)).toBeNull();
    const depois = await fetch(arm.urlPublica(chave));
    expect(depois.status).toBeGreaterThanOrEqual(400);
  }, 60_000);

  it("recusa envio quando o tamanho real difere do tamanho assinado", async () => {
    const arm = criarArmazenamento("s3");
    const chave = chaveParaLoja(randomUUID(), "foto_frente", "png");
    try {
      // assina para um tamanho maior do que o corpo que sera enviado
      const up = await arm.gerarUrlUpload({ chave, contentType: "image/png", tamanho: PNG.length + 10 });
      // remove o content-length assinado para o cliente enviar o tamanho real; o Neon deve recusar (assinatura nao confere)
      const headers = Object.fromEntries(Object.entries(up.headers ?? {}).filter(([k]) => k.toLowerCase() !== "content-length"));
      const put = await fetch(up.url, {
        method: "PUT",
        headers,
        body: new Uint8Array(PNG),
        signal: AbortSignal.timeout(20_000),
      });
      expect(put.status).toBeGreaterThanOrEqual(400);
      expect(await arm.inspecionar(chave)).toBeNull();
    } finally {
      await arm.remover([chave]);
    }
  }, 60_000);
});
