import { POSICOES_FOTO, type PosicaoFoto } from '@provotica/shared';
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
 * Motor de mentira: valida as 5 fotos, devolve uma caixa como GLB, as fotos como "tratadas"
 * e uma descricao simples. Serve para construir e testar o fluxo antes do motor 3D real.
 */
export class MotorFalso implements Motor {
  constructor(private readonly opcoes: { falharEm?: PosicaoFoto } = {}) {}

  private conferirFotos({ fotos }: EntradaMotor): void {
    for (const posicao of POSICOES_FOTO) {
      if (!fotos[posicao] || fotos[posicao].length === 0) throw new ErroMotor('foto_ausente', posicao);
      if (this.opcoes.falharEm === posicao) throw new ErroMotor('foto_ruim', posicao, 'Foto desfocada');
    }
  }

  async descrever(entrada: EntradaMotor): Promise<DescritorIA> {
    this.conferirFotos(entrada);
    const { ficha } = entrada;
    const material = NOME_MATERIAL[ficha.material] ?? ficha.material;
    return {
      corArmacao: 'Preto fosco',
      corLente: 'Transparente',
      descricao: `Armação ${ficha.marca} ${ficha.modelo} em ${material}, com lentes de ${ficha.frenteMm} mm e ponte de ${ficha.ponteMm} mm. Visual clássico e acabamento leve.`,
    };
  }

  async gerar(entrada: EntradaMotor): Promise<SaidaMotor> {
    const { fotos, ficha } = entrada;
    const descritor = await this.descrever(entrada);
    const tratadas = Object.fromEntries(POSICOES_FOTO.map((p) => [p, fotos[p]])) as SaidaMotor['tratadas'];

    return {
      glb: glbCaixa({ larguraMm: ficha.frenteMm * 2 + ficha.ponteMm, alturaMm: ficha.frenteMm * 0.8, profundidadeMm: ficha.hasteMm }),
      tratadas,
      descritor,
    };
  }
}
