import {
  criarArmazenamento,
  chavePertenceALoja,
  type Armazenamento,
} from '@provotica/storage';
import {
  FINALIDADES_UPLOAD,
  detectarTipoArquivo,
  type FinalidadeUpload,
} from '@provotica/shared';
import type { ProdutoResumo, ProdutoDetalhes } from '@provotica/db';

export function obterArmazenamento(): Armazenamento {
  return criarArmazenamento();
}

/**
 * Formata um produto adicionando as URLs publicas calculadas via urlPublica.
 */
export function formatarProdutoDetalhes(
  produto: ProdutoDetalhes,
  armazenamento: Armazenamento
) {
  const urlFotoFrente = produto.fotoFrenteChave
    ? armazenamento.urlPublica(produto.fotoFrenteChave)
    : null;
  const urlFotoLado = produto.fotoLadoChave
    ? armazenamento.urlPublica(produto.fotoLadoChave)
    : null;
  const urlGlb = produto.glbChave
    ? armazenamento.urlPublica(produto.glbChave)
    : null;
  const fotosExtras = (produto.fotosExtras || []).map((f) => ({
    ...f,
    url: f.chave ? armazenamento.urlPublica(f.chave) : null,
  }));

  return {
    ...produto,
    urlFotoFrente,
    urlFotoLado,
    urlGlb,
    fotosExtras,
  };
}

/**
 * Formata um resumo de produto adicionando a urlFotoFrente calculada.
 */
export function formatarProdutoResumo(
  produto: ProdutoResumo,
  armazenamento: Armazenamento
) {
  const urlFotoFrente = produto.fotoFrenteChave
    ? armazenamento.urlPublica(produto.fotoFrenteChave)
    : null;

  return {
    ...produto,
    urlFotoFrente,
  };
}

/**
 * Formata as configuracoes da loja adicionando urlLogo calculada.
 */
export function formatarConfiguracoes<T extends { logoChave?: string | null }>(
  config: T,
  armazenamento: Armazenamento
) {
  const urlLogo = config.logoChave
    ? armazenamento.urlPublica(config.logoChave)
    : null;

  return {
    ...config,
    urlLogo,
  };
}

/**
 * Valida se uma chave pertence a loja e inspeciona no armazenamento:
 * - Deve pertencer a loja
 * - Deve existir no armazenamento
 * - Tamanho real <= limite da finalidade
 * - Magic bytes compativeis com a finalidade
 *
 * A edição preserva a chave inspecionada, que pode estar em uso em outro cadastro.
 */
export async function validarEInspecionarChave(
  chave: string,
  lojaId: string,
  finalidade: FinalidadeUpload,
  armazenamento: Armazenamento,
  { preservarObjeto = false }: { preservarObjeto?: boolean } = {},
): Promise<{ valido: boolean; erro?: string; tamanho?: number }> {
  if (!chavePertenceALoja(chave, lojaId)) {
    return {
      valido: false,
      erro: 'Chave de arquivo não pertence a esta ótica',
    };
  }

  const inspecao = await armazenamento.inspecionar(chave);
  if (!inspecao) {
    return {
      valido: false,
      erro: 'Arquivo não encontrado no armazenamento',
    };
  }

  const config = FINALIDADES_UPLOAD[finalidade];
  if (!config) {
    return {
      valido: false,
      erro: 'Finalidade de upload desconhecida',
    };
  }

  if (inspecao.tamanho > config.limiteBytes) {
    if (!preservarObjeto) await armazenamento.remover([chave]).catch(() => {});
    return {
      valido: false,
      erro: `Tamanho do arquivo (${inspecao.tamanho} bytes) excede o limite permitido`,
    };
  }

  const tipoDetectado = detectarTipoArquivo(inspecao.primeirosBytes);
  if (!tipoDetectado || !config.tipoMagic.includes(tipoDetectado)) {
    if (!preservarObjeto) await armazenamento.remover([chave]).catch(() => {});
    return {
      valido: false,
      erro: 'Conteúdo do arquivo não corresponde ao formato esperado para esta finalidade',
    };
  }

  return {
    valido: true,
    tamanho: inspecao.tamanho,
  };
}
