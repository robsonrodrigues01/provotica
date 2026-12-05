// Cadastro guiado no servidor: liga o banco, o armazenamento, a cobranca e o motor 3D.
// A regra em si (quando cobrar, devolver e gravar) fica em @provotica/motor; aqui so as ligacoes.

import { randomUUID } from 'node:crypto';
import { chaveParaLoja, criarArmazenamento } from '@provotica/storage';
import { MotorFalso, type Motor, type PortasGeracao } from '@provotica/motor';
import {
  ErroLoja,
  definirEstadoCadastro,
  obterCadastro,
  liberarReservaGeracao,
  reservarGeracao,
  salvarDescricao,
  salvarResultadoGeracao,
  type Cadastro,
} from '@provotica/db';
import { statusDoCadastro, validarFichaGuiada } from '@provotica/shared';
import { obterDependenciasBilling } from './billing';

/** O motor 3D proprietario entra aqui quando estiver integrado; por enquanto e o motor falso. */
export function obterMotor(): Motor {
  return new MotorFalso();
}

export function fichaDoCadastro(c: Cadastro) {
  return {
    marca: c.marca,
    modelo: c.nome,
    material: c.material ?? undefined,
    frenteMm: c.medidaFrenteMm ?? undefined,
    ponteMm: c.medidaPonteMm ?? undefined,
    hasteMm: c.medidaHasteMm ?? undefined,
    precoCentavos: c.precoCentavos,
  };
}

export function portasDoCadastro(lojaId: string, produtoId: string): PortasGeracao {
  const armazenamento = criarArmazenamento();
  const billing = obterDependenciasBilling();
  const reserva = randomUUID();

  return {
    obterCadastro: () => obterCadastro(lojaId, produtoId),
    lerArquivo: async (chave) => {
      const conteudo = await armazenamento.ler(chave);
      if (!conteudo) throw new Error('arquivo_ausente');
      return conteudo;
    },
    armazenar: async (finalidade, conteudo, extensao) => {
      const chave = chaveParaLoja(lojaId, finalidade, extensao);
      await armazenamento.salvar(chave, conteudo, extensao === 'glb' ? 'model/gltf-binary' : 'image/png');
      return chave;
    },
    debitar: async (chave) => {
      try {
        const r = await billing.repo.debitarCreditos({
          lojaId,
          quantidade: 1,
          referencia: `gerar3d:${produtoId}`,
          chave,
        });
        return r.ok;
      } catch (err) {
        if (err instanceof ErroLoja && err.codigo === 'saldo_insuficiente') return false;
        throw err;
      }
    },
    devolver: async (chaveDebito) => {
      await billing.repo.devolverCreditos({ lojaId, chaveDebito, chaveDevolucao: `${chaveDebito}:devolucao` });
    },
    reservarTentativa: (tentativa) => reservarGeracao(lojaId, produtoId, tentativa, reserva),
    liberarReserva: (tentativa, estado) => liberarReservaGeracao(lojaId, produtoId, tentativa, reserva, estado),
    salvarResultado: (r, tentativa) => salvarResultadoGeracao(lojaId, produtoId, r, { tentativa, reserva }),
    salvarDescricao: (d) => salvarDescricao(lojaId, produtoId, d),
  };
}

/**
 * Depois de uma foto nova ou de salvar a ficha, volta o cadastro para rascunho ou fotos_ok.
 * "refazer_foto" so sai quando a foto e trocada, nao quando se mexe na ficha.
 */
export async function recalcularStatus(
  lojaId: string,
  produtoId: string,
  opcoes: { aoTrocarFoto: boolean },
): Promise<Cadastro | null> {
  const cadastro = await obterCadastro(lojaId, produtoId);
  if (!cadastro) return null;

  const mutaveis = opcoes.aoTrocarFoto ? ['rascunho', 'fotos_ok', 'refazer_foto'] : ['rascunho', 'fotos_ok'];
  if (!mutaveis.includes(cadastro.status)) return cadastro;

  const status = statusDoCadastro({
    fotos: cadastro.capturas.map((c) => c.posicao),
    fichaOk: validarFichaGuiada(fichaDoCadastro(cadastro)).ok,
    geracao: null,
    publicado: false,
  });
  if (status === cadastro.status) return cadastro;

  await definirEstadoCadastro(lojaId, produtoId, { status });
  return obterCadastro(lojaId, produtoId);
}

/** O cadastro como a tela precisa: com os enderecos dos arquivos. */
export function cadastroParaApi(c: Cadastro) {
  const arm = criarArmazenamento();
  return {
    id: c.id,
    status: c.status,
    marca: c.marca,
    modelo: c.nome,
    descricao: c.descricao,
    material: c.material,
    precoCentavos: c.precoCentavos,
    frenteMm: c.medidaFrenteMm,
    ponteMm: c.medidaPonteMm,
    hasteMm: c.medidaHasteMm,
    corArmacao: c.corArmacao,
    corLente: c.corLente,
    geracaoErro: c.geracaoErro,
    glbUrl: c.glbChave ? arm.urlPublica(c.glbChave) : null,
    extras: c.extras.map((e) => ({ id: e.id, tipo: e.tipo, url: arm.urlPublica(e.chave) })),
    capturas: c.capturas.map((x) => ({
      posicao: x.posicao,
      url: arm.urlPublica(x.chave),
      urlTratada: x.chaveTratada ? arm.urlPublica(x.chaveTratada) : null,
    })),
  };
}
