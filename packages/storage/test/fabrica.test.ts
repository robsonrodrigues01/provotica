import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  criarArmazenamento,
  ArmazenamentoS3,
  ArmazenamentoLocal,
  temVariaveisS3,
  carregarEnvLocal,
} from "../src/index";

describe("fabrica criarArmazenamento", () => {
  const envOriginal = { ...process.env };

  beforeEach(() => {
    // Carrega o .env.local uma vez (marca como carregado) e depois limpa, para o estado ser previsivel
    carregarEnvLocal();
    delete process.env.VITEST;
    delete process.env.STORAGE_DRIVER;
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    delete process.env.AWS_ENDPOINT_URL_S3;
    delete process.env.AWS_REGION;
    delete process.env.STORAGE_BUCKET;
  });

  afterEach(() => {
    process.env = { ...envOriginal };
  });

  it("escolhe 'local' quando nao ha variaveis AWS e STORAGE_BUCKET", () => {
    expect(temVariaveisS3()).toBe(false);
    const arm = criarArmazenamento();
    expect(arm).toBeInstanceOf(ArmazenamentoLocal);
  });

  it("escolhe 'local' se faltar qualquer uma das variaveis AWS_* ou STORAGE_BUCKET", () => {
    process.env.AWS_ACCESS_KEY_ID = "key";
    process.env.AWS_SECRET_ACCESS_KEY = "secret";
    process.env.AWS_ENDPOINT_URL_S3 = "https://exemplo.storage.neon.test";
    process.env.AWS_REGION = "us-east-1";
    // Sem STORAGE_BUCKET
    expect(temVariaveisS3()).toBe(false);
    expect(criarArmazenamento()).toBeInstanceOf(ArmazenamentoLocal);

    // Sem AWS_REGION
    process.env.STORAGE_BUCKET = "bucket";
    delete process.env.AWS_REGION;
    expect(temVariaveisS3()).toBe(false);
    expect(criarArmazenamento()).toBeInstanceOf(ArmazenamentoLocal);

    // Sem AWS_ENDPOINT_URL_S3
    process.env.AWS_REGION = "us-east-1";
    delete process.env.AWS_ENDPOINT_URL_S3;
    expect(temVariaveisS3()).toBe(false);
    expect(criarArmazenamento()).toBeInstanceOf(ArmazenamentoLocal);

    // Sem AWS_SECRET_ACCESS_KEY
    process.env.AWS_ENDPOINT_URL_S3 = "https://exemplo.storage.neon.test";
    delete process.env.AWS_SECRET_ACCESS_KEY;
    expect(temVariaveisS3()).toBe(false);
    expect(criarArmazenamento()).toBeInstanceOf(ArmazenamentoLocal);

    // Sem AWS_ACCESS_KEY_ID
    process.env.AWS_SECRET_ACCESS_KEY = "secret";
    delete process.env.AWS_ACCESS_KEY_ID;
    expect(temVariaveisS3()).toBe(false);
    expect(criarArmazenamento()).toBeInstanceOf(ArmazenamentoLocal);
  });

  it("escolhe 's3' somente quando todas as 5 variaveis estao definidas", () => {
    process.env.AWS_ACCESS_KEY_ID = "key";
    process.env.AWS_SECRET_ACCESS_KEY = "secret";
    process.env.AWS_ENDPOINT_URL_S3 = "https://exemplo.storage.neon.test";
    process.env.AWS_REGION = "us-east-1";
    process.env.STORAGE_BUCKET = "meu-bucket";

    expect(temVariaveisS3()).toBe(true);
    const arm = criarArmazenamento();
    expect(arm).toBeInstanceOf(ArmazenamentoS3);
  });

  it("permite forcar driver local mesmo com variaveis S3 presentes", () => {
    process.env.AWS_ACCESS_KEY_ID = "key";
    process.env.AWS_SECRET_ACCESS_KEY = "secret";
    process.env.AWS_ENDPOINT_URL_S3 = "https://exemplo.storage.neon.test";
    process.env.AWS_REGION = "us-east-1";
    process.env.STORAGE_BUCKET = "meu-bucket";

    const arm = criarArmazenamento("local");
    expect(arm).toBeInstanceOf(ArmazenamentoLocal);
  });

  describe("em producao (NODE_ENV=production)", () => {
    const aws = {
      AWS_ACCESS_KEY_ID: "key",
      AWS_SECRET_ACCESS_KEY: "secret",
      AWS_ENDPOINT_URL_S3: "https://exemplo.storage.neon.test",
      AWS_REGION: "us-east-1",
      STORAGE_BUCKET: "bucket",
    };

    it("sem STORAGE_DRIVER falha dizendo qual variavel falta", () => {
      process.env.NODE_ENV = "production";
      expect(() => criarArmazenamento()).toThrow(/STORAGE_DRIVER=s3/);
    });

    it("com STORAGE_DRIVER=local falha, mesmo com as variaveis AWS", () => {
      process.env.NODE_ENV = "production";
      Object.assign(process.env, aws, { STORAGE_DRIVER: "local" });
      expect(() => criarArmazenamento()).toThrow(/STORAGE_DRIVER=s3/);
    });

    it("com s3 e uma variavel faltando falha citando a variavel", () => {
      process.env.NODE_ENV = "production";
      Object.assign(process.env, aws, { STORAGE_DRIVER: "s3" });
      delete process.env.STORAGE_BUCKET;
      expect(() => criarArmazenamento()).toThrow(/STORAGE_BUCKET/);
    });

    it("com s3 e todas as variaveis usa o S3", () => {
      process.env.NODE_ENV = "production";
      Object.assign(process.env, aws, { STORAGE_DRIVER: "s3" });
      expect(criarArmazenamento()).toBeInstanceOf(ArmazenamentoS3);
    });
  });
});
