// Driver de armazenamento local para desenvolvimento
// Salva arquivos em .storage-local na raiz do repositorio

import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { resolve, dirname, join } from "node:path";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mkdir,
  writeFile,
  readFile,
  stat,
  unlink,
  rename,
  open,
} from "node:fs/promises";
import { carregarEnvLocal } from "./env";
import type {
  Armazenamento,
  ParametrosGerarUrlUpload,
  ResultadoUrlUpload,
  ResultadoInspecao,
} from "./tipos";

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface TokenUploadPayload {
  chave: string;
  contentType: string;
  tamanho: number;
  exp: number;
}

export interface ArquivoLocalLido extends Buffer {
  conteudo: Buffer;
  contentType: string;
  tamanho: number;
}

/**
 * Obtem o diretorio base local de armazenamento.
 * Respeita a variavel STORAGE_LOCAL_DIR (usada em testes) ou usa .storage-local na raiz.
 */
export function obterDiretorioLocal(): string {
  carregarEnvLocal();
  if (process.env.STORAGE_LOCAL_DIR && process.env.STORAGE_LOCAL_DIR.trim() !== "") {
    return resolve(process.env.STORAGE_LOCAL_DIR);
  }
  return resolve(__dirname, "..", "..", "..", ".storage-local");
}

/**
 * Obtem o segredo para assinatura HMAC do token de upload local.
 */
function obterSegredoAssinatura(): string {
  carregarEnvLocal();
  const segredo = process.env.STORAGE_SIGNING_SECRET;
  if (segredo) return segredo;
  // O segredo padrao e publico (esta no codigo): so serve fora de producao.
  if (process.env.NODE_ENV === "production") {
    throw new Error("STORAGE_SIGNING_SECRET nao configurado em producao");
  }
  return "provotica-storage-secret-local-dev-fallback";
}

/**
 * Valida e converte uma chave relativa para caminho absoluto seguro dentro de .storage-local.
 * Recusa chaves vazias, caminhos com '..', barras invertidas '\\' e acessos fora do diretorio.
 */
export function caminhoParaChave(chave: string): string {
  if (!chave || typeof chave !== "string") {
    throw new Error("Chave vazia ou invalida");
  }

  const chaveAparada = chave.trim();
  if (chaveAparada === "") {
    throw new Error("Chave vazia");
  }

  if (chaveAparada.includes("..")) {
    throw new Error("Caminho fora do diretorio permitido: sequencia proibida");
  }

  if (chaveAparada.includes("\\")) {
    throw new Error("Caminho fora do diretorio permitido: barra invertida");
  }

  const baseDir = obterDiretorioLocal();
  const chaveLimpa = chaveAparada.replace(/^\/+/, "");
  const caminhoCompleto = resolve(baseDir, chaveLimpa);

  // Garante que o caminho resultante esteja contido em baseDir
  if (
    !caminhoCompleto.startsWith(baseDir + path.sep) &&
    caminhoCompleto !== baseDir
  ) {
    throw new Error("Caminho fora do diretorio permitido");
  }

  return caminhoCompleto;
}

/**
 * Cria token HMAC-SHA256 para autorizacao de upload direto no driver local.
 */
export function criarTokenUpload(params: {
  chave: string;
  contentType: string;
  tamanho: number;
  expiraEmSegundos?: number;
}): string {
  // Valida antecipadamente se o caminho seria permitido
  caminhoParaChave(params.chave);

  const expSegundos =
    Math.floor(Date.now() / 1000) + (params.expiraEmSegundos ?? 600);
  const payload: TokenUploadPayload = {
    chave: params.chave,
    contentType: params.contentType,
    tamanho: params.tamanho,
    exp: expSegundos,
  };

  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson, "utf8").toString("base64url");
  const secret = obterSegredoAssinatura();
  const assinatura = createHmac("sha256", secret)
    .update(payloadB64)
    .digest("hex");

  return `${payloadB64}.${assinatura}`;
}

/**
 * Verifica e decodifica o token de upload local.
 * Recusa token adulterado, token vencido ou chave fora do diretorio permitido.
 */
export function verificarTokenUpload(token: string): TokenUploadPayload {
  if (!token || typeof token !== "string") {
    throw new Error("Token invalido");
  }

  const partes = token.split(".");
  if (partes.length !== 2) {
    throw new Error("Token malformado");
  }

  const [payloadB64, assinaturaRecebida] = partes;
  const secret = obterSegredoAssinatura();
  const assinaturaEsperada = createHmac("sha256", secret)
    .update(payloadB64)
    .digest("hex");

  const bufEsperada = Buffer.from(assinaturaEsperada, "hex");
  const bufRecebida = Buffer.from(assinaturaRecebida, "hex");

  if (
    bufEsperada.length !== bufRecebida.length ||
    !timingSafeEqual(bufEsperada, bufRecebida)
  ) {
    throw new Error("Token adulterado");
  }

  let payload: TokenUploadPayload;
  try {
    const jsonStr = Buffer.from(payloadB64, "base64url").toString("utf8");
    payload = JSON.parse(jsonStr);
  } catch {
    throw new Error("Token malformado");
  }

  if (
    !payload ||
    !payload.chave ||
    typeof payload.tamanho !== "number" ||
    typeof payload.exp !== "number"
  ) {
    throw new Error("Token invalido");
  }

  // Verifica caminho seguro
  caminhoParaChave(payload.chave);

  // Verifica expiracao
  const agoraEmSegundos = Math.floor(Date.now() / 1000);
  const expSegundos =
    payload.exp > 1e11 ? Math.floor(payload.exp / 1000) : payload.exp;

  if (expSegundos <= agoraEmSegundos) {
    throw new Error("Token vencido");
  }

  return payload;
}

/**
 * Converte diferentes formatos de entrada (ReadableStream web, Node Stream, Buffer, Uint8Array)
 * em um gerador assincrono de pedacos Uint8Array.
 */
async function* converterParaAsyncIterable(
  stream: unknown,
): AsyncIterable<Uint8Array> {
  if (Buffer.isBuffer(stream)) {
    yield new Uint8Array(stream);
    return;
  }

  if (stream instanceof Uint8Array) {
    yield stream;
    return;
  }

  // Web ReadableStream (ex: Request body do Fetch API)
  if (
    stream &&
    typeof (stream as { getReader?: unknown }).getReader === "function"
  ) {
    const reader = (stream as ReadableStream<Uint8Array>).getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) yield value;
      }
    } finally {
      reader.releaseLock();
    }
    return;
  }

  // Node.js Readable ou qualquer AsyncIterable
  if (
    stream &&
    typeof (stream as Record<symbol, unknown>)[Symbol.asyncIterator] ===
      "function"
  ) {
    for await (const chunk of stream as AsyncIterable<Uint8Array | Buffer>) {
      if (chunk instanceof Uint8Array) {
        yield chunk;
      } else if (Buffer.isBuffer(chunk)) {
        yield new Uint8Array(chunk);
      } else {
        yield new Uint8Array(Buffer.from(chunk));
      }
    }
    return;
  }

  throw new Error("Formato de stream nao suportado");
}

/**
 * Grava o upload no disco local validando o token e o tamanho exato declarado.
 * Recusa se os bytes recebidos forem diferentes do tamanho declarado ou se o token for invalido.
 */
export async function gravarUploadLocal(
  token: string,
  stream: unknown,
): Promise<{ chave: string; tamanho: number }> {
  const payload = verificarTokenUpload(token);
  const caminhoDestino = caminhoParaChave(payload.chave);
  const dirDestino = dirname(caminhoDestino);

  await mkdir(dirDestino, { recursive: true });

  const caminhoTemp = join(
    dirDestino,
    `.upload-${randomUUID()}.tmp`,
  );

  const pedacos: Buffer[] = [];
  let bytesRecebidos = 0;

  try {
    for await (const chunk of converterParaAsyncIterable(stream)) {
      bytesRecebidos += chunk.length;
      if (bytesRecebidos > payload.tamanho) {
        throw new Error(
          "Tamanho recebido diferente do tamanho declarado: excesso de bytes",
        );
      }
      pedacos.push(Buffer.from(chunk));
    }

    if (bytesRecebidos !== payload.tamanho) {
      throw new Error(
        "Tamanho recebido diferente do tamanho declarado: bytes incompletos",
      );
      }

    const bufferFinal = Buffer.concat(pedacos);
    await writeFile(caminhoTemp, bufferFinal);
    await rename(caminhoTemp, caminhoDestino);

    // Salva metadados auxiliares (content-type e tamanho original)
    const metadados = {
      contentType: payload.contentType,
      tamanho: payload.tamanho,
      salvoEm: new Date().toISOString(),
    };
    await writeFile(
      `${caminhoDestino}.meta.json`,
      JSON.stringify(metadados),
      "utf8",
    );

    return {
      chave: payload.chave,
      tamanho: bytesRecebidos,
    };
  } catch (erro) {
    await unlink(caminhoTemp).catch(() => {});
    throw erro;
  }
}

/**
 * Tenta inferir o contentType a partir da extensao ou assinatura do arquivo.
 */
function inferirContentType(chave: string, primeirosBytes?: Uint8Array): string {
  const extensao = chave.split(".").pop()?.toLowerCase();
  if (extensao === "jpg" || extensao === "jpeg") return "image/jpeg";
  if (extensao === "png") return "image/png";
  if (extensao === "webp") return "image/webp";
  if (extensao === "glb") return "model/gltf-binary";

  if (primeirosBytes && primeirosBytes.length >= 4) {
    if (
      primeirosBytes[0] === 0xff &&
      primeirosBytes[1] === 0xd8 &&
      primeirosBytes[2] === 0xff
    ) {
      return "image/jpeg";
    }
    if (
      primeirosBytes[0] === 0x89 &&
      primeirosBytes[1] === 0x50 &&
      primeirosBytes[2] === 0x4e &&
      primeirosBytes[3] === 0x47
    ) {
      return "image/png";
    }
    const assinaturaGlb = String.fromCharCode(...primeirosBytes.subarray(0, 4));
    if (assinaturaGlb === "glTF") {
      return "model/gltf-binary";
    }
  }

  return "application/octet-stream";
}

/**
 * Le o arquivo local completo e seus metadados.
 * Retorna um Buffer com propriedades auxiliares .conteudo, .contentType e .tamanho.
 * Devolve null se o arquivo nao for encontrado.
 */
export async function lerArquivoLocal(
  chave: string,
): Promise<ArquivoLocalLido | null> {
  let caminho: string;
  try {
    caminho = caminhoParaChave(chave);
  } catch {
    return null;
  }

  let conteudo: Buffer;
  try {
    conteudo = await readFile(caminho);
  } catch (erro: unknown) {
    const cod = (erro as { code?: string })?.code;
    if (cod === "ENOENT" || cod === "ENOTDIR") {
      return null;
    }
    throw erro;
  }

  let contentType: string | undefined;
  try {
    const metaRaw = await readFile(`${caminho}.meta.json`, "utf8");
    const meta = JSON.parse(metaRaw);
    contentType = meta.contentType;
  } catch {
    // ignora se nao houver arquivo de metadados
  }

  if (!contentType) {
    contentType = inferirContentType(chave, new Uint8Array(conteudo.subarray(0, 16)));
  }

  const arquivoLido = Object.assign(conteudo, {
    conteudo,
    contentType,
    tamanho: conteudo.length,
  }) as ArquivoLocalLido;

  return arquivoLido;
}

/**
 * Inspeciona o arquivo local, retornando o tamanho total e os primeiros 16 bytes.
 * Devolve null se a chave nao existir.
 */
export async function inspecionarLocal(
  chave: string,
): Promise<ResultadoInspecao | null> {
  let caminho: string;
  try {
    caminho = caminhoParaChave(chave);
  } catch {
    return null;
  }

  let info;
  try {
    info = await stat(caminho);
  } catch (erro: unknown) {
    const cod = (erro as { code?: string })?.code;
    if (cod === "ENOENT" || cod === "ENOTDIR") {
      return null;
    }
    throw erro;
  }

  if (!info.isFile()) {
    return null;
  }

  const tamanhoLeitura = Math.min(16, info.size);
  const bufferBytes = Buffer.alloc(tamanhoLeitura);

  if (tamanhoLeitura > 0) {
    const fileHandle = await open(caminho, "r");
    try {
      await fileHandle.read(bufferBytes, 0, tamanhoLeitura, 0);
    } finally {
      await fileHandle.close();
    }
  }

  let contentType: string | undefined;
  try {
    const metaRaw = await readFile(`${caminho}.meta.json`, "utf8");
    const meta = JSON.parse(metaRaw);
    contentType = meta.contentType;
  } catch {
    // ignora
  }

  const primeirosBytes = new Uint8Array(bufferBytes);
  if (!contentType) {
    contentType = inferirContentType(chave, primeirosBytes);
  }

  return {
    tamanho: info.size,
    contentType,
    primeirosBytes,
  };
}

/**
 * Remove uma ou mais chaves do armazenamento local.
 * Apaga o arquivo e o arquivo de metadados, se existirem.
 */
export async function removerLocal(chaves: string[]): Promise<void> {
  for (const chave of chaves) {
    try {
      const caminho = caminhoParaChave(chave);
      await unlink(caminho).catch(() => {});
      await unlink(`${caminho}.meta.json`).catch(() => {});
    } catch {
      // Ignora chave com formato invalido
    }
  }
}

/**
 * Calcula a URL publica para uma chave no driver local.
 */
export function urlPublicaLocal(chave: string): string {
  carregarEnvLocal();
  const base = (
    process.env.STORAGE_PUBLIC_BASE_URL ||
    "http://app.localhost:3000/api/arquivos"
  ).replace(/\/+$/, "");
  const chaveLimpa = chave.replace(/^\/+/, "");
  return `${base}/${chaveLimpa}`;
}

/**
 * Classe concreta do driver local de armazenamento.
 */
export class ArmazenamentoLocal implements Armazenamento {
  async gerarUrlUpload(
    params: ParametrosGerarUrlUpload,
  ): Promise<ResultadoUrlUpload> {
    const token = criarTokenUpload({
      chave: params.chave,
      contentType: params.contentType,
      tamanho: params.tamanho,
    });

    return {
      url: `/api/upload/local?token=${token}`,
      method: "PUT",
      headers: {
        "Content-Type": params.contentType,
      },
    };
  }

  async inspecionar(chave: string): Promise<ResultadoInspecao | null> {
    return inspecionarLocal(chave);
  }

  async salvar(chave: string, conteudo: Buffer, contentType: string): Promise<void> {
    const destino = caminhoParaChave(chave);
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, conteudo);
    await writeFile(
      `${destino}.meta.json`,
      JSON.stringify({ contentType, tamanho: conteudo.length, salvoEm: new Date().toISOString() }),
      "utf8",
    );
  }

  async ler(chave: string): Promise<Buffer | null> {
    const arquivo = await lerArquivoLocal(chave);
    // lerArquivoLocal devolve um Buffer com propriedades extras que apontam para ele mesmo: copia limpa.
    return arquivo ? Buffer.from(arquivo) : null;
  }

  async remover(chaves: string[]): Promise<void> {
    return removerLocal(chaves);
  }

  urlPublica(chave: string): string {
    return urlPublicaLocal(chave);
  }
}

/**
 * Fabrica para criar instancia do ArmazenamentoLocal.
 */
export function criarArmazenamentoLocal(): Armazenamento {
  return new ArmazenamentoLocal();
}
