import { describe, it, expect } from "vitest";
import { criarArmazenamentoS3 } from "../src/s3.js";

describe("driver S3 (assinatura e configuracao)", () => {
  const endpoint = "https://exemplo.storage.neon.test";
  const bucket = "bucket-teste-provotica";
  const armS3 = criarArmazenamentoS3({
    region: "us-east-1",
    endpoint,
    accessKeyId: "credencial-falsa-id",
    secretAccessKey: "credencial-falsa-secret",
    bucket,
  });

  const chave = "lojas/11111111-2222-3333-4444-555555555555/foto_frente/oculos.jpg";

  it("gerarUrlUpload devolve URL com X-Amz-Signature, X-Amz-Expires=600, host do endpoint e forcePathStyle", async () => {
    const res = await armS3.gerarUrlUpload({
      chave,
      contentType: "image/jpeg",
      tamanho: 2048,
    });

    expect(res.method).toBe("PUT");
    expect(res.headers).toBeDefined();
    expect(res.headers?.["Content-Type"]).toBe("image/jpeg");
    expect(res.headers?.["Content-Length"]).toBe("2048");

    const parsedUrl = new URL(res.url);

    // Host deve ser exatamente o do endpoint (nao deve prefixar o bucket no subdominio)
    expect(parsedUrl.host).toBe("exemplo.storage.neon.test");
    expect(parsedUrl.protocol).toBe("https:");

    // forcePathStyle coloca o bucket no caminho
    expect(parsedUrl.pathname).toBe(`/${bucket}/${chave}`);

    // Parametros de assinatura SigV4
    expect(parsedUrl.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(parsedUrl.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(parsedUrl.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
  });

  it("urlPublica monta a URL publica com base no endpoint, bucket e chave", () => {
    const url = armS3.urlPublica(chave);
    expect(url).toBe(`${endpoint}/${bucket}/${chave}`);
  });
});
