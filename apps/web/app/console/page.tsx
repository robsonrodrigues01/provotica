import { exigirConsole } from '@/lib/console-empresa';
import { withEmpresa, papelEmpresaTemPermissao } from '@provotica/db';
import { Tabela } from './tabela';
export default async function Visao() {
  const { empresaId, ambiente: a, papel } = await exigirConsole('visao_geral');
  const [m] = await withEmpresa(
    empresaId,
    (tx) => tx`
 SELECT limite_armacoes_mes,limite_provas_mes,preco_armacao_centavos,preco_prova_centavos,
 CASE WHEN uso_competencia=competencia_atual() THEN armacoes_usadas_mes ELSE 0 END armacoes,
 CASE WHEN uso_competencia=competencia_atual() THEN provas_usadas_mes ELSE 0 END provas,
 EXISTS(SELECT FROM empresa_chaves_api WHERE ambiente='test' AND revogada_em IS NULL) chave,
 EXISTS(SELECT FROM empresa_dominios WHERE ambiente=${a} AND verificado_em IS NOT NULL) dominio,
 EXISTS(SELECT FROM embed_eventos WHERE ambiente=${a}) snippet,
 EXISTS(SELECT FROM jobs_3d WHERE ambiente=${a}) envio,
 (SELECT count(*) FROM jobs_3d WHERE ambiente=${a} AND status IN ('queued','processing','review')) fila,
 (SELECT count(*) FROM jobs_3d WHERE ambiente='test' AND status='done' AND criado_em>=competencia_atual()) testes,
 (SELECT count(*) FROM embed_eventos WHERE ambiente='test' AND tipo='prova' AND criado_em>=competencia_atual()) provas_teste
 FROM empresas`,
  );
  const armacoes = a === 'live' ? m.armacoes : m.testes,
    provas = a === 'live' ? m.provas : m.provas_teste;
  const consumo =
    a === 'test'
      ? 0
      : m.armacoes * m.preco_armacao_centavos +
        m.provas * m.preco_prova_centavos;
  return (
    <>
      <h1>Visão geral</h1>
      <section className="bloco">
        <small>Este mês</small>
        <h2>
          {armacoes} armações · {provas} provas
        </h2>
        {a === 'live' ? (
          <>
            {['armacoes', 'provas'].map((k, i) => (
              <p key={k}>
                <label>
                  {i ? 'Provas' : 'Armações'} {m[k]} de{' '}
                  {m['limite_' + k + '_mes']}{' '}
                  <progress value={m[k]} max={m['limite_' + k + '_mes'] || 1} />
                </label>
              </p>
            ))}
          </>
        ) : (
          <p>Testes não consomem a franquia.</p>
        )}
        <p>{m.fila} na fila, em produção ou em revisão</p>
        {papelEmpresaTemPermissao(papel, 'faturamento') && (
          <p>
            Consumo estimado ·{' '}
            {(consumo / 100).toLocaleString('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            })}
          </p>
        )}
      </section>
      <section className="bloco">
        <h2>Começar a integrar</h2>
        {Object.entries({
          chave: 'Criar chave de teste',
          envio: 'Enviar a primeira armação',
          dominio: 'Verificar domínio',
          snippet: 'Registrar uma visita pelo provador',
        }).map(([k, l]) => (
          <p key={k}>
            {m[k] ? '✓' : '○'} {l}
          </p>
        ))}
      </section>
      {papelEmpresaTemPermissao(papel, 'jobs') && (
        <>
          <h2>Jobs recentes</h2>
          <a href="/console/jobs">Ver todos e enviar armação</a>
          <Tabela empresaId={empresaId} ambiente={a} modo="recentes" />
        </>
      )}
    </>
  );
}
