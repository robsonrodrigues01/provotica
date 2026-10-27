export type CameraStage = 'request' | 'playback' | 'detector';
export function errorName(error: unknown): string {
  return error && typeof error === 'object' && 'name' in error && typeof error.name === 'string' ? error.name : '';
}

/** Sem preferências obrigatórias de resolução ou posição da câmera. */
export async function acquireCamera(media: Pick<MediaDevices, 'getUserMedia'>): Promise<MediaStream> {
  try {
    return await media.getUserMedia({
      video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
  } catch (error) {
    if (!['OverconstrainedError', 'NotFoundError'].includes(errorName(error))) throw error;
    return media.getUserMedia({ video: true, audio: false });
  }
}

export function cameraErrorMessage(error: unknown, stage: CameraStage, secureContext: boolean): string {
  if (stage === 'detector') return 'A câmera abriu, mas a detecção facial não iniciou. Recarregue a página e tente novamente.';
  if (stage === 'playback') return 'A câmera abriu, mas o navegador não iniciou o vídeo. Tente novamente em uma aba ativa do Chrome ou Safari.';
  if (!secureContext) return 'Este endereço não permite acessar a câmera. Abra a prévia local ou use uma página com HTTPS.';
  switch (errorName(error)) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'O navegador ou o sistema bloqueou a câmera. Permita o acesso à câmera e tente novamente.';
    case 'NotFoundError':
      return 'Nenhuma câmera foi disponibilizada pelo navegador. Confira se ela está conectada e abra a prévia no Chrome ou Safari.';
    case 'NotReadableError':
    case 'AbortError':
      return 'A câmera não conseguiu iniciar. Feche outros aplicativos que usam a câmera e tente novamente.';
    case 'OverconstrainedError':
      return 'A câmera não aceitou a configuração de vídeo. Tente outra câmera ou teste com uma foto.';
    case 'InvalidStateError':
      return 'A aba do provador precisa estar ativa. Volte para ela e tente novamente.';
    case 'CameraUnavailableError':
      return 'Este navegador não disponibiliza acesso à câmera. Abra a prévia local no Chrome ou Safari.';
    default:
      return 'A câmera falhou ao iniciar. Recarregue a página ou abra a prévia local no Chrome ou Safari.';
  }
}
