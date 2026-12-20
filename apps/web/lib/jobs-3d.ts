// Liga o Job 3D ao mesmo motor e armazenamento do cadastro guiado.

import { concluirProducaoJob3d, iniciarJob3d, type Job3dFila } from '@provotica/db';
import { ErroMotor, marcarGlb, type EntradaMotor, type Motor } from '@provotica/motor';
import { ROTULO_ANGULO } from '@provotica/shared';
import { chaveParaEmpresa, criarArmazenamento } from '@provotica/storage';
import { obterMotor } from './cadastro-guiado';

/** queued -> processing -> review | failed. Devolve null se o job nao estava na fila. */
export async function processarJob3d(empresaId: string, jobId: string, motor: Motor = obterMotor()) {
  const job = await iniciarJob3d(empresaId, jobId);
  if (!job) return null;
  const armazenamento = criarArmazenamento();

  try {
    const fotos = await Promise.all(
      job.fotos.map(async ({ posicao, chave }) => [posicao, (await armazenamento.ler(chave)) ?? Buffer.alloc(0)] as const),
    );
    const saida = await motor.gerar({ fotos: Object.fromEntries(fotos) as EntradaMotor['fotos'], ficha: job.ficha });
    const glbChave = chaveParaEmpresa(empresaId, 'glb', 'glb');
    await armazenamento.salvar(glbChave, job.marcaDagua ? marcarGlb(saida.glb) : saida.glb, 'model/gltf-binary');
    const concluido = await concluirProducaoJob3d(empresaId, jobId, { glbChave });
    // A armacao foi apagada (ou outro processo concluiu) durante a geracao: este GLB ficou sem dono.
    if (!concluido) await armazenamento.remover([glbChave]);
    return concluido;
  } catch (err) {
    console.error(`Falha ao produzir o Job 3D ${jobId}:`, err);
    const motivo =
      err instanceof ErroMotor && err.posicao
        ? `A foto "${ROTULO_ANGULO[err.posicao]}" ${err.motivo === 'foto_ausente' ? 'faltou' : 'ficou ruim'}.`
        : 'O gerador de 3D está indisponível.';
    return await concluirProducaoJob3d(empresaId, jobId, { motivo });
  }
}

/** O job como a tela de revisao precisa: com os enderecos dos arquivos. */
export function jobParaRevisao(job: Job3dFila) {
  const arm = criarArmazenamento();
  return {
    ...job,
    glbUrl: job.glbChave ? arm.urlPublica(job.glbChave) : null,
    fotos: job.fotos.map((f) => ({ posicao: f.posicao, url: arm.urlPublica(f.chave) })),
  };
}
