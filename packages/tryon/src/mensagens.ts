/**
 * Mensagens amigaveis de erro e avisos do provador virtual.
 * Textos exatos definidos no briefing da fase 4.
 */

export type CodigoErro =
  | 'camera_negada'
  | 'sem_camera'
  | 'sem_suporte'
  | 'camera_ocupada'
  | 'contexto_inseguro'
  | 'sem_rosto'
  | 'glb_falhou'
  | 'modelo_rastreio_falhou'
  | 'produto_sem_glb'
  | 'foto_invalida';

export const MENSAGENS: Record<CodigoErro, string> = {
  camera_negada: 'A câmera não abriu. Confira a permissão e tente novamente.',
  sem_camera: 'Não encontramos uma câmera neste aparelho. Você ainda pode provar com uma foto.',
  sem_suporte: 'Este navegador ainda não consegue abrir o provador. Tente o Chrome ou o Safari atualizados, ou prove com uma foto.',
  camera_ocupada: 'Outro app está usando a câmera. Feche-o e tente novamente.',
  contexto_inseguro: 'A câmera só funciona em endereço seguro (https). Abra o catálogo pelo link oficial.',
  sem_rosto: 'Não encontramos seu rosto. Centralize o rosto e deixe a luz de frente.',
  glb_falhou: 'Não conseguimos carregar este modelo 3D. Tente de novo ou escolha outra armação.',
  modelo_rastreio_falhou: 'Não conseguimos preparar o rastreio do rosto. Recarregue a página e tente novamente.',
  produto_sem_glb: 'Esta armação ainda não tem modelo 3D para experimentar. Veja as fotos ou escolha outra.',
  foto_invalida: 'Não conseguimos abrir esta foto. Use uma imagem JPG, PNG ou WEBP.',
};

export const AVISO_SIMULACAO = 'Simulação visual. O ajuste final e a lente com grau são feitos na loja.';
