// Ponto de entrada do pacote @provotica/storage

import { carregarEnvLocal } from "./env.js";
import {
  ArmazenamentoLocal,
  criarArmazenamentoLocal,
  verificarTokenUpload,
  criarTokenUpload,
  gravarUploadLocal,
  lerArquivoLocal,
  caminhoParaChave,
  obterDiretorioLocal,
  urlPublicaLocal,
  inspecionarLocal,
  removerLocal,
} from "./local.js";
import {
  ArmazenamentoS3,
  criarArmazenamentoS3,
} from "./s3.js";
import type { Armazenamento } from "./tipos.js";

export * from "./tipos.js";
export * from "./chaves.js";
export * from "./local.js";
export * from "./s3.js";
export * from "./env.js";

/**
 * Verifica se todas as variaveis necessarias para o driver S3 estao presentes.
 */
export function temVariaveisS3(): boolean {
  carregarEnvLocal();

  const temKey = Boolean(
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_ACCESS_KEY_ID.trim(),
  );
  const temSecret = Boolean(
    process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_SECRET_ACCESS_KEY.trim(),
  );
  const temEndpoint = Boolean(
    process.env.AWS_ENDPOINT_URL_S3 && process.env.AWS_ENDPOINT_URL_S3.trim(),
  );
  const temRegion = Boolean(
    process.env.AWS_REGION && process.env.AWS_REGION.trim(),
  );
  const temBucket = Boolean(
    process.env.STORAGE_BUCKET && process.env.STORAGE_BUCKET.trim(),
  );

  return temKey && temSecret && temEndpoint && temRegion && temBucket;
}

/**
 * Cria a instancia de armazenamento apropriada.
 * Escolhe 's3' se todas as variaveis AWS_* e STORAGE_BUCKET existirem, senao 'local'.
 * Permite forcar o driver via argumento se necessario.
 */
export function criarArmazenamento(driver?: "s3" | "local"): Armazenamento {
  // Escolha explicita por argumento ou por STORAGE_DRIVER; sob testes (vitest) o padrao e sempre local,
  // para que testes nunca gravem no bucket real.
  const forcado = process.env.STORAGE_DRIVER;
  if (!driver && (forcado === "s3" || forcado === "local")) {
    driver = forcado;
  }
  if (!driver && process.env.VITEST) {
    driver = "local";
  }

  if (driver === "s3") {
    return criarArmazenamentoS3();
  }
  if (driver === "local") {
    return criarArmazenamentoLocal();
  }

  if (temVariaveisS3()) {
    return criarArmazenamentoS3();
  }

  return criarArmazenamentoLocal();
}
