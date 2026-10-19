/**
 * Gerenciamento de captura de camera para o provador virtual.
 * Trata permissoes, constraints de resolucao e mapeamento de erros em ErroProvador.
 */

import { ErroProvador } from '../tipos';
import { ehContextoSeguro, type ContextoAmbiente } from './contexto';

export interface OpcoesCamera {
  facingMode?: 'user' | 'environment';
  larguraIdeal?: number;
  alturaIdeal?: number;
  mediaDevices?: MediaDevices;
  contexto?: ContextoAmbiente;
}

function extrairNomeErro(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'name' in erro && typeof (erro as { name: unknown }).name === 'string') {
    return (erro as { name: string }).name;
  }
  return '';
}

/**
 * Solicita acesso a camera local do usuario com resolucao ideal em 1280x720 e camera frontal.
 * Emite ErroProvador com codigo padronizado em caso de falha.
 */
export async function abrirCamera(opcoes?: OpcoesCamera): Promise<MediaStream> {
  // 1. Verificacao de contexto seguro (HTTPS ou localhost)
  if (!ehContextoSeguro(opcoes?.contexto)) {
    throw new ErroProvador('contexto_inseguro');
  }

  // 2. Verificacao de suporte a mediaDevices no navegador
  const md = opcoes?.mediaDevices || (typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined);
  if (!md || typeof md.getUserMedia !== 'function') {
    throw new ErroProvador('sem_suporte');
  }

  const facingMode = opcoes?.facingMode || 'user';
  const larguraIdeal = opcoes?.larguraIdeal || 1280;
  const alturaIdeal = opcoes?.alturaIdeal || 720;

  const restricoes: MediaStreamConstraints = {
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: larguraIdeal },
      height: { ideal: alturaIdeal },
    },
    audio: false,
  };

  try {
    try {
      return await md.getUserMedia(restricoes);
    } catch (primeiroErro) {
      const nome = extrairNomeErro(primeiroErro);
      // Se a camera nao suportar as dimensoes ideais, tenta fallback basico apenas com video
      if (nome === 'OverconstrainedError') {
        return await md.getUserMedia({ video: true, audio: false });
      }
      throw primeiroErro;
    }
  } catch (erro) {
    if (erro instanceof ErroProvador) {
      throw erro;
    }

    const nome = extrairNomeErro(erro);

    if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError') {
      throw new ErroProvador('camera_negada');
    }

    if (nome === 'NotFoundError' || nome === 'OverconstrainedError' || nome === 'DevicesNotFoundError') {
      throw new ErroProvador('sem_camera');
    }

    if (nome === 'NotReadableError' || nome === 'AbortError' || nome === 'TrackStartError') {
      throw new ErroProvador('camera_ocupada');
    }

    throw new ErroProvador('sem_suporte');
  }
}

/**
 * Encerra todas as trilhas ativas do stream de camera para liberar hardware e luz indicadora.
 */
export function pararCamera(stream?: MediaStream | null): void {
  if (!stream) return;
  if (typeof stream.getTracks === 'function') {
    const trilhas = stream.getTracks();
    for (const trilha of trilhas) {
      if (typeof trilha.stop === 'function') {
        trilha.stop();
      }
    }
  }
}
