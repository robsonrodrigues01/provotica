// Orquestra o cadastro guiado: descrever com a IA e gerar o 3D. As portas isolam banco, arquivos e
// cobranca, entao a regra (quando cobrar, quando devolver, o que gravar) testa sem infraestrutura.

import {
  ROTULO_ANGULO,
  fotosCompletas,
  posicoesFaltando,
  validarFichaGuiada,
  POSICOES_FOTO,
  type PosicaoFoto,
} from '@provotica/shared';
import { ErroMotor, type DescritorIA, type EntradaMotor, type Motor } from './tipos';

export interface CadastroParaMotor {
  id: string;
  lojaId: string;
  status: string;
  marca: string;
  nome: string;
  material: string | null;
  medidaFrenteMm: number | null;
  medidaPonteMm: number | null;
  medidaHasteMm: number | null;
  descricao: string | null;
  geracaoTentativa: number;
  geracaoErro?: string | null;
  glbChave?: string | null;
  capturas: { posicao: PosicaoFoto; chave: string }[];
}

export interface ResultadoParaGravar {
  glbChave: string;
  glbTamanhoBytes: number;
  fotoFrenteChave: string | null;
  fotoLadoChave: string | null;
  tratadas: Partial<Record<PosicaoFoto, string>>;
  corArmacao: string;
  corLente: string;
  descricao: string | null;
}

export interface PortasGeracao {
  obterCadastro(): Promise<CadastroParaMotor | null>;
  lerArquivo(chave: string): Promise<Buffer>;
  armazenar(finalidade: 'tratadas' | 'glb', conteudo: Buffer, extensao: string): Promise<string>;
  debitar(chave: string): Promise<boolean>;
  /** Compensa de forma idempotente somente se existir consumo confirmado com esta chave. */
  devolver(chave: string): Promise<void>;
  /** Reserva a tentativa de forma atomica: so uma chamada vira dona dela. Devolve false para as outras. */
  reservarTentativa(tentativa: number): Promise<boolean>;
  liberarReserva(tentativa: number, estado: { status: 'rascunho' | 'refazer_foto' | 'fotos_ok'; erro?: string | null }): Promise<void>;
  salvarResultado(resultado: ResultadoParaGravar, tentativa: number): Promise<void>;
  salvarDescricao(descritor: DescritorIA): Promise<void>;
}

export type ErroGeracao =
  | 'nao_encontrado'
  | 'fotos_incompletas'
  | 'ficha_incompleta'
  | 'estado_invalido'
  | 'saldo_insuficiente'
  | 'foto_ruim'
  | 'foto_ausente'
  | 'motor_indisponivel';

export type ResultadoGeracao =
  | { ok: true }
  | { ok: false; erro: ErroGeracao; posicao?: PosicaoFoto; faltando?: PosicaoFoto[]; detalhes?: Record<string, string> };

function fichaDoCadastro(c: CadastroParaMotor) {
  return {
    marca: c.marca,
    modelo: c.nome,
    material: c.material ?? undefined,
    frenteMm: c.medidaFrenteMm ?? undefined,
    ponteMm: c.medidaPonteMm ?? undefined,
    hasteMm: c.medidaHasteMm ?? undefined,
  };
}

async function montarEntrada(portas: PortasGeracao, c: CadastroParaMotor): Promise<EntradaMotor> {
  const entradas = await Promise.all(
    POSICOES_FOTO.map(async (p) => [p, await portas.lerArquivo(c.capturas.find((x) => x.posicao === p)!.chave)] as const),
  );
  const f = fichaDoCadastro(c);
  return {
    fotos: Object.fromEntries(entradas) as EntradaMotor['fotos'],
    ficha: {
      marca: f.marca,
      modelo: f.modelo,
      material: f.material!,
      frenteMm: f.frenteMm!,
      ponteMm: f.ponteMm!,
      hasteMm: f.hasteMm!,
    },
  };
}

function conferirPronto(c: CadastroParaMotor | null): ResultadoGeracao | null {
  if (!c) return { ok: false, erro: 'nao_encontrado' };
  const posicoes = c.capturas.map((x) => x.posicao);
  if (!fotosCompletas(posicoes)) return { ok: false, erro: 'fotos_incompletas', faltando: posicoesFaltando(posicoes) };
  const ficha = validarFichaGuiada(fichaDoCadastro(c));
  if (!ficha.ok) return { ok: false, erro: 'ficha_incompleta', detalhes: ficha.erros as Record<string, string> };
  return null;
}

/** A IA descreve a armacao a partir das 5 fotos. Nao gasta credito e nao muda o estado do cadastro. */
export async function descreverCadastro(portas: PortasGeracao, motor: Motor, _produtoId: string): Promise<ResultadoGeracao> {
  const cadastro = await portas.obterCadastro();
  const problema = conferirPronto(cadastro);
  if (problema) return problema;

  try {
    const descritor = await motor.descrever(await montarEntrada(portas, cadastro!));
    await portas.salvarDescricao(descritor);
    return { ok: true };
  } catch (err) {
    if (err instanceof ErroMotor && err.posicao) return { ok: false, erro: err.motivo as ErroGeracao, posicao: err.posicao as PosicaoFoto };
    return { ok: false, erro: 'motor_indisponivel' };
  }
}

/** Cobra 1 credito, gera o 3D e guarda o resultado. Qualquer falha devolve o credito. */
export async function gerarArmacao(portas: PortasGeracao, motor: Motor, produtoId: string): Promise<ResultadoGeracao> {
  const cadastro = await portas.obterCadastro();
  if (cadastro && !['fotos_ok', 'refazer_foto', 'rascunho'].includes(cadastro.status)) {
    return { ok: false, erro: 'estado_invalido' };
  }
  const problema = conferirPronto(cadastro);
  if (problema) return problema;
  const c = cadastro!;

  const tentativa = c.geracaoTentativa + 1;
  const chaveDebito = `gerar3d:${produtoId}:${tentativa}`;

  const anterior: Parameters<PortasGeracao['liberarReserva']>[1] = {
    status: c.status === 'refazer_foto' || c.status === 'rascunho' ? c.status : 'fotos_ok',
    erro: c.geracaoErro,
  };

  try {
    if (!(await portas.reservarTentativa(tentativa))) return { ok: false, erro: 'estado_invalido' };
  } catch (err) {
    // Se a resposta do commit se perdeu, libera somente a reserva desta chamada.
    await portas.liberarReserva(tentativa, anterior);
    throw err;
  }

  let debitado: boolean;
  try {
    debitado = await portas.debitar(chaveDebito);
  } catch {
    // O commit pode ter ocorrido. A devolução verifica o consumo sob o mesmo lock da cobrança.
    await portas.devolver(chaveDebito);
    await portas.liberarReserva(tentativa, anterior);
    return { ok: false, erro: 'motor_indisponivel' };
  }
  if (!debitado) {
    await portas.liberarReserva(tentativa, anterior);
    return { ok: false, erro: 'saldo_insuficiente' };
  }

  let chaveResultado: string | undefined;
  try {
    const saida = await motor.gerar(await montarEntrada(portas, c));

    const tratadas: Partial<Record<PosicaoFoto, string>> = {};
    for (const p of POSICOES_FOTO) tratadas[p] = await portas.armazenar('tratadas', saida.tratadas[p]!, 'png');
    const glbChave = await portas.armazenar('glb', saida.glb, 'glb');

    chaveResultado = glbChave;
    await portas.salvarResultado({
      glbChave,
      glbTamanhoBytes: saida.glb.length,
      fotoFrenteChave: tratadas.frente ?? null,
      fotoLadoChave: tratadas.lateral_esquerda ?? null,
      tratadas,
      corArmacao: saida.descritor.corArmacao,
      corLente: saida.descritor.corLente,
      descricao: c.descricao ? null : saida.descritor.descricao,
    }, tentativa);
    return { ok: true };
  } catch (err) {
    if (chaveResultado !== undefined) {
      const atual = await portas.obterCadastro();
      if (atual?.geracaoTentativa === tentativa && ['pronta', 'publicada'].includes(atual.status)) {
        if (atual.glbChave !== chaveResultado) throw err;
        return { ok: true };
      }
    }
    await portas.devolver(chaveDebito);

    const falha = err instanceof ErroMotor && err.posicao ? err : null;
    const estado = falha
      ? {
          status: 'refazer_foto' as const,
          erro: `A foto "${ROTULO_ANGULO[falha.posicao!]}" ${falha.motivo === 'foto_ausente' ? 'faltou' : 'ficou ruim'}. Tire essa foto de novo.`,
        }
      : { status: 'fotos_ok' as const, erro: 'O gerador de 3D está indisponível. Tente de novo em instantes.' };
    await portas.liberarReserva(tentativa, estado);

    return falha
      ? { ok: false, erro: falha.motivo as ErroGeracao, posicao: falha.posicao as PosicaoFoto }
      : { ok: false, erro: 'motor_indisponivel' };
  }
}
