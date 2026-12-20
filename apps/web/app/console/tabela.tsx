import { listarBibliotecaEmpresa, withEmpresa } from '@provotica/db';
import { STATUS_JOB_3D, type AmbienteEmpresa } from '@provotica/shared';
import { criarArmazenamento } from '@provotica/storage';
import { Visualizador3D } from '../(loja)/loja-site/[slug]/p/[id]/visualizador-3d';
import { Acao } from './acao';
const rotulos = {
  queued: 'Na fila',
  processing: 'Em produção',
  review: 'Em revisão',
  failed: 'Falhou',
  done: 'Pronto',
};
export async function Tabela({
  empresaId,
  ambiente,
  modo,
  sku = '',
  status = '',
}: {
  empresaId: string;
  ambiente: AmbienteEmpresa;
  modo: string;
  sku?: string;
  status?: string;
}) {
  const biblioteca = modo === 'biblioteca';
  const jobs = biblioteca
    ? (await listarBibliotecaEmpresa(empresaId, ambiente)).filter((j) =>
        (j.nome + ' ' + j.sku).toLowerCase().includes(sku.toLowerCase()),
      )
    : await withEmpresa(
        empresaId,
        (tx) => tx<
          {
            id: string;
            nome: string;
            sku: string;
            status: keyof typeof rotulos;
            glbChave: string | null;
            criadoEm: Date;
          }[]
        >`
 SELECT id,nome,sku,status,glb_chave AS "glbChave",criado_em AS "criadoEm" FROM jobs_3d WHERE ambiente=${ambiente}
 AND strpos(lower(sku),lower(${sku}))>0 AND (${status}='' OR status=${status})
 ORDER BY criado_em DESC LIMIT ${modo === 'recentes' ? 5 : 100}`,
      );
  const csv = [
    'SKU,Nome',
    ...jobs.map((j) =>
      [j.sku, j.nome]
        .map(
          (s) =>
            '"' + s.replace(/^[\s=+@-]/, "'$&").replaceAll('"', '""') + '"',
        )
        .join(','),
    ),
  ].join('\r\n');
  return (
    <div className="bloco">
      {(biblioteca || modo === 'jobs') && (
        <form>
          <input
            aria-label="Buscar SKU"
            placeholder="Buscar SKU"
            name="sku"
            defaultValue={sku}
          />
          {!biblioteca && (
            <select aria-label="Status" name="status" defaultValue={status}>
              <option value="">Todos</option>
              {STATUS_JOB_3D.map((s) => (
                <option key={s} value={s}>
                  {rotulos[s]}
                </option>
              ))}
            </select>
          )}
          <button>Buscar</button>
          {biblioteca && (
            <a
              href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}
              download="modelos.csv"
            >
              Exportar lista
            </a>
          )}
        </form>
      )}
      {!jobs.length ? (
        <p>Nenhuma armação encontrada.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Armação</th>
              <th>SKU</th>
              <th>Status</th>
              <th>Criado</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => {
              const url =
                j.status === 'done' && j.glbChave
                  ? criarArmazenamento().urlPublica(j.glbChave)
                  : null;
              return (
                <tr key={j.id}>
                  <td>{j.nome}</td>
                  <td>{j.sku}</td>
                  <td>
                    {rotulos[j.status]}
                    {ambiente === 'test' && url ? ' · Com marca d’água' : ''}
                  </td>
                  <td>{new Date(j.criadoEm).toLocaleDateString('pt-BR')}</td>
                  <td>
                    {url && (
                      <>
                        <details>
                          <summary>Ver 3D</summary>
                          <div style={{ width: 270 }}>
                            <Visualizador3D src={url} alt={j.nome} />
                          </div>
                        </details>
                        <a download={j.sku + '.glb'} href={url}>
                          Baixar GLB
                        </a>
                      </>
                    )}
                    {modo === 'jobs' && j.status === 'failed' && (
                      <Acao
                        conta={empresaId + ':' + ambiente}
                        acao="reprocessar"
                        id={j.id}
                        label="Reprocessar"
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
