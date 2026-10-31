// Driver de armazenamento compativel com S3 (Neon Object Storage)

import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { carregarEnvLocal } from "./env";
import type {
  Armazenamento,
  ParametrosGerarUrlUpload,
  ResultadoUrlUpload,
  ResultadoInspecao,
} from "./tipos";

export interface ConfiguracaoS3 {
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  bucket?: string;
}

export class ArmazenamentoS3 implements Armazenamento {
  private client: S3Client;
  private bucket: string;
  private endpoint: string;

  constructor(config?: ConfiguracaoS3) {
    carregarEnvLocal();

    const region = config?.region || process.env.AWS_REGION || "us-east-1";
    const endpoint = config?.endpoint || process.env.AWS_ENDPOINT_URL_S3;
    const accessKeyId = config?.accessKeyId || process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey =
      config?.secretAccessKey || process.env.AWS_SECRET_ACCESS_KEY;
    const bucket = config?.bucket || process.env.STORAGE_BUCKET;

    if (!endpoint) {
      throw new Error("AWS_ENDPOINT_URL_S3 nao definida para driver S3");
    }
    if (!accessKeyId) {
      throw new Error("AWS_ACCESS_KEY_ID nao definida para driver S3");
    }
    if (!secretAccessKey) {
      throw new Error("AWS_SECRET_ACCESS_KEY nao definida para driver S3");
    }
    if (!bucket) {
      throw new Error("STORAGE_BUCKET nao definida para driver S3");
    }

    this.endpoint = endpoint;
    this.bucket = bucket;

    this.client = new S3Client({
      region,
      endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }

  async gerarUrlUpload(
    params: ParametrosGerarUrlUpload,
  ): Promise<ResultadoUrlUpload> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.chave,
      ContentType: params.contentType,
      ContentLength: params.tamanho,
    });

    const url = await getSignedUrl(this.client, command, {
      expiresIn: 600, // 10 minutos
      signableHeaders: new Set(["content-type", "content-length", "host"]),
    });

    return {
      url,
      method: "PUT",
      headers: {
        "Content-Type": params.contentType,
        "Content-Length": String(params.tamanho),
      },
    };
  }

  async inspecionar(chave: string): Promise<ResultadoInspecao | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: chave,
        }),
      );

      const getObj = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: chave,
          Range: "bytes=0-15",
        }),
      );

      let primeirosBytes = new Uint8Array(0);
      if (getObj.Body) {
        const bytes = await getObj.Body.transformToByteArray();
        primeirosBytes = new Uint8Array(bytes);
      }

      return {
        tamanho: head.ContentLength ?? 0,
        contentType: head.ContentType,
        primeirosBytes,
      };
    } catch (erro: unknown) {
      const err = erro as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (
        err.name === "NotFound" ||
        err.name === "NoSuchKey" ||
        err.$metadata?.httpStatusCode === 404
      ) {
        return null;
      }
      throw erro;
    }
  }

  async salvar(chave: string, conteudo: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: chave,
        Body: conteudo,
        ContentType: contentType,
        ContentLength: conteudo.length,
      }),
    );
  }

  async ler(chave: string): Promise<Buffer | null> {
    try {
      const obj = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: chave }));
      if (!obj.Body) return null;
      return Buffer.from(await obj.Body.transformToByteArray());
    } catch (erro: unknown) {
      const err = erro as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (err.name === "NoSuchKey" || err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
        return null;
      }
      throw erro;
    }
  }

  async remover(chaves: string[]): Promise<void> {
    if (chaves.length === 0) return;

    await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: {
          Objects: chaves.map((chave) => ({ Key: chave })),
          Quiet: true,
        },
      }),
    );
  }

  urlPublica(chave: string): string {
    const base = this.endpoint.replace(/\/+$/, "");
    const chaveLimpa = chave.replace(/^\/+/, "");
    return `${base}/${this.bucket}/${chaveLimpa}`;
  }
}

export function criarArmazenamentoS3(config?: ConfiguracaoS3): Armazenamento {
  return new ArmazenamentoS3(config);
}
