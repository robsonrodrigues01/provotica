import type { AnguloFoto } from '@provotica/shared';

/**
 * Dois conjuntos de fotos valem: as 5 posicoes do cadastro guiado, ou os 3 angulos da API publica
 * (frente, lateral esquerda e tres quartos), com as outras posicoes opcionais.
 * Na ficha, null e "nao informado": o motor estima pelas fotos.
 */
export interface EntradaMotor {
  fotos: Partial<Record<AnguloFoto, Buffer>>;
  ficha: {
    marca: string | null;
    modelo: string;
    material: string | null;
    frenteMm: number | null;
    ponteMm: number | null;
    hasteMm: number | null;
  };
}

export interface DescritorIA {
  corArmacao: string;
  corLente: string;
  descricao: string;
}

export interface SaidaMotor {
  glb: Buffer;
  /** Uma foto tratada para cada foto recebida. */
  tratadas: Partial<Record<AnguloFoto, Buffer>>;
  descritor: DescritorIA;
}

export type MotivoFalha = 'foto_ausente' | 'foto_ruim' | 'motor_indisponivel';

export class ErroMotor extends Error {
  constructor(
    readonly motivo: MotivoFalha,
    readonly posicao?: AnguloFoto,
    mensagem?: string,
  ) {
    super(mensagem ?? motivo);
    this.name = 'ErroMotor';
  }
}

/** O motor 3D proprietario. Hoje so existe o MotorFalso; o real entra nesta mesma interface. */
export interface Motor {
  /** A IA olha as fotos e descreve cores, lente e texto. Nao gasta credito. */
  descrever(entrada: EntradaMotor): Promise<DescritorIA>;
  /** Gera o GLB e as fotos tratadas. Gasta 1 credito, cobrado por quem chama. */
  gerar(entrada: EntradaMotor): Promise<SaidaMotor>;
}
