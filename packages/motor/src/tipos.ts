import type { FichaGuiada, PosicaoFoto } from '@provotica/shared';

export interface EntradaMotor {
  fotos: Record<PosicaoFoto, Buffer>;
  ficha: Required<Pick<FichaGuiada, 'marca' | 'modelo' | 'material' | 'frenteMm' | 'ponteMm' | 'hasteMm'>>;
}

export interface DescritorIA {
  corArmacao: string;
  corLente: string;
  descricao: string;
}

export interface SaidaMotor {
  glb: Buffer;
  tratadas: Record<PosicaoFoto, Buffer>;
  descritor: DescritorIA;
}

export type MotivoFalha = 'foto_ausente' | 'foto_ruim' | 'motor_indisponivel';

export class ErroMotor extends Error {
  constructor(
    readonly motivo: MotivoFalha,
    readonly posicao?: PosicaoFoto,
    mensagem?: string,
  ) {
    super(mensagem ?? motivo);
    this.name = 'ErroMotor';
  }
}

/** O motor 3D proprietario. Hoje so existe o MotorFalso; o real entra nesta mesma interface. */
export interface Motor {
  /** A IA olha as 5 fotos e descreve cores, lente e texto. Nao gasta credito. */
  descrever(entrada: EntradaMotor): Promise<DescritorIA>;
  /** Gera o GLB e as fotos tratadas. Gasta 1 credito, cobrado por quem chama. */
  gerar(entrada: EntradaMotor): Promise<SaidaMotor>;
}
