import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Referência da API',
};

const ENDPOINTS = [
  {
    metodo: 'POST',
    classe: 'pv-docs-mt',
    rota: '/frames',
    descricao:
      'Envia uma armação (multipart/form-data com sku e photos) e cria um job de geração de 3D. Retorna { "job_id": "job_8f2a", "status": "queued" }.',
  },
  {
    metodo: 'GET',
    classe: 'pv-docs-mt pv-docs-mt-g',
    rota: '/jobs/{id}',
    descricao:
      'Consulta o status de um job: queued, processing, review, done ou failed.',
  },
  {
    metodo: 'GET',
    classe: 'pv-docs-mt pv-docs-mt-g',
    rota: '/frames/{sku}/model',
    descricao: 'Retorna o link para baixar o arquivo GLB pronto da armação.',
  },
  {
    metodo: 'GET',
    classe: 'pv-docs-mt pv-docs-mt-g',
    rota: '/frames',
    descricao: 'Lista as armações da conta, com filtro opcional por sku e por status.',
  },
  {
    metodo: 'DELETE',
    classe: 'pv-docs-mt pv-docs-mt-d',
    rota: '/frames/{sku}',
    descricao: 'Remove a armação e os modelos 3D gerados associados ao SKU.',
  },
];

const ESTADOS_JOB = [
  { status: 'queued', descricao: 'Na fila aguardando processamento' },
  { status: 'processing', descricao: 'Gerando o modelo 3D a partir das fotos' },
  {
    status: 'review',
    descricao: 'Controle de qualidade pela equipe Provótica antes da entrega',
  },
  { status: 'done', descricao: 'Pronto e aprovado, com glb_url disponível' },
  { status: 'failed', descricao: 'Reprovado ou com erro, incluindo o motivo' },
];

export default function DocApiPage() {
  return (
    <>
      <span className="pv-docs-pill" style={{ alignSelf: 'flex-start' }}>
        Versão v1
      </span>
      <h1>Referência da API</h1>
      <p className="pv-docs-lead">
        Base: <span className="pv-docs-mono">https://api.provotica.com.br/v1</span>.
        Autenticação via <span className="pv-docs-mono">Authorization: Bearer sk_live_...</span>{' '}
        (ou <span className="pv-docs-mono">sk_test_...</span>). Respostas em JSON.
      </p>

      {ENDPOINTS.map((ep) => (
        <div key={`${ep.metodo}-${ep.rota}`} className="pv-docs-card" style={{ gap: 8 }}>
          <div className="pv-docs-row">
            <span className={ep.classe}>{ep.metodo}</span>
            <span className="pv-docs-mono">
              <strong>{ep.rota}</strong>
            </span>
          </div>
          <p className="pv-docs-muted">{ep.descricao}</p>
        </div>
      ))}

      <h2>Exemplo de job concluído</h2>
      <pre className="pv-docs-code">
        <code>
          {'{\n'}
          {'  '}&quot;id&quot;: &quot;<span className="s">job_8f2a</span>&quot;,{'\n'}
          {'  '}&quot;sku&quot;: &quot;<span className="s">ARM-0042</span>&quot;,{'\n'}
          {'  '}&quot;status&quot;: &quot;<span className="k">done</span>&quot;,{'\n'}
          {'  '}&quot;glb_url&quot;: &quot;<span className="s">https://...</span>&quot;,{'\n'}
          {'  '}&quot;created_at&quot;: &quot;2026-10-28T14:02:11Z&quot;{'\n'}
          {'}'}
        </code>
      </pre>

      <h2>Status do job</h2>
      <p>
        Todo job percorre a máquina de estados{' '}
        <span className="pv-docs-mono">queued → processing → review → done | failed</span>.
      </p>
      <div className="pv-docs-card">
        {ESTADOS_JOB.map((estado) => (
          <div key={estado.status} className="pv-docs-kv">
            <span className="pv-docs-mono">{estado.status}</span>
            <span>{estado.descricao}</span>
          </div>
        ))}
      </div>
    </>
  );
}
