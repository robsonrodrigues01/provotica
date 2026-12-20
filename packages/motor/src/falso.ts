import { ANGULOS_API_OBRIGATORIOS, POSICOES_FOTO, type PosicaoFoto } from '@provotica/shared';
import { glbCaixa } from './glb';
import { ErroMotor, type DescritorIA, type EntradaMotor, type Motor, type SaidaMotor } from './tipos';

const NOME_MATERIAL: Record<string, string> = {
  acetato: 'acetato',
  metal: 'metal',
  titanio: 'titânio',
  nylon: 'nylon',
  misto: 'material misto',
};

/**
 * Motor de mentira: valida as fotos obrigatorias, devolve uma caixa como GLB, as fotos como "tratadas"
 * e uma descricao simples. Serve para construir e testar o fluxo antes do motor 3D real.
 */
export class MotorFalso implements Motor {
  constructor(private readonly opcoes: { falharEm?: PosicaoFoto } = {}) {}

  private conferirFotos({ fotos }: EntradaMotor): void {
    for (const posicao of fotos.tres_quartos ? ANGULOS_API_OBRIGATORIOS : POSICOES_FOTO) {
      if (!fotos[posicao]?.length) throw new ErroMotor('foto_ausente', posicao);
      if (this.opcoes.falharEm === posicao) throw new ErroMotor('foto_ruim', posicao, 'Foto desfocada');
    }
  }

  async descrever(entrada: EntradaMotor): Promise<DescritorIA> {
    this.conferirFotos(entrada);
    const { ficha } = entrada;
    const { frenteMm, ponteMm } = ficha;
    const material = ficha.material && ` em ${NOME_MATERIAL[ficha.material] ?? ficha.material}`;
    const medidas = frenteMm && ponteMm && `, com lentes de ${frenteMm} mm e ponte de ${ponteMm} mm`;
    return {
      corArmacao: 'Preto fosco',
      corLente: 'Transparente',
      descricao: `Armação ${ficha.marca ? `${ficha.marca} ` : ''}${ficha.modelo}${material || ''}${medidas || ''}. Visual clássico e acabamento leve.`,
    };
  }

  async gerar(entrada: EntradaMotor): Promise<SaidaMotor> {
    const { fotos, ficha } = entrada;
    const descritor = await this.descrever(entrada);
    // Sem medida informada, a caixa usa uma armacao media (52-18-140).
    const frenteMm = ficha.frenteMm ?? 52;

    return {
      glb: glbCaixa({ larguraMm: frenteMm * 2 + (ficha.ponteMm ?? 18), alturaMm: frenteMm * 0.8, profundidadeMm: ficha.hasteMm ?? 140 }),
      tratadas: { ...fotos },
      descritor,
    };
  }
}
