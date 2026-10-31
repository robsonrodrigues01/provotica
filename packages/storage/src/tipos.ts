// Interface padrao de armazenamento para os drivers local e s3

export interface ParametrosGerarUrlUpload {
  chave: string;
  contentType: string;
  tamanho: number;
}

export type SolicitacaoUpload = ParametrosGerarUrlUpload;

export interface ResultadoUrlUpload {
  url: string;
  method: "PUT";
  headers?: Record<string, string>;
}

export interface ResultadoInspecao {
  tamanho: number;
  contentType?: string;
  primeirosBytes: Uint8Array;
}

export interface Armazenamento {
  gerarUrlUpload(params: ParametrosGerarUrlUpload): Promise<ResultadoUrlUpload>;
  inspecionar(chave: string): Promise<ResultadoInspecao | null>;
  /** Grava um arquivo gerado no servidor (fotos tratadas, GLB). */
  salvar(chave: string, conteudo: Buffer, contentType: string): Promise<void>;
  /** Le o arquivo inteiro; null se nao existir. */
  ler(chave: string): Promise<Buffer | null>;
  remover(chaves: string[]): Promise<void>;
  urlPublica(chave: string): string;
}
