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
      'Envia uma armação (multipart/form-data com sku e photos) e cria um job de geração de 3D. Retorna HTTP 202 com { "job_id": "job_8f2a...", "status": "queued" }. Cada envio cria um job novo e, em produção, usa 1 armação da franquia; job que falha devolve.',
  },
  {
    metodo: 'GET',
    classe: 'pv-docs-mt pv-docs-mt-g',
    rota: '/jobs/{id}',
    descricao:
      'Consulta o status de um job: queued, processing, review, done ou failed. Um job só é visível com uma chave do mesmo ambiente que o criou.',
  },
  {
    metodo: 'GET',
    classe: 'pv-docs-mt pv-docs-mt-g',
    rota: '/frames/{sku}/model',
    descricao: 'Retorna { "sku", "glb_url" } com o link do GLB aprovado mais recente. Responde 404 (model_not_ready) enquanto nenhum foi aprovado.',
  },
  {
    metodo: 'GET',
    classe: 'pv-docs-mt pv-docs-mt-g',
    rota: '/frames',
    descricao: 'Lista as armações da conta, com o job mais recente de cada SKU. Filtros opcionais: sku e status. Paginação: limit (1 a 100, padrão 50) e offset. Retorna { "data": [...], "has_more": false }.',
  },
  {
    metodo: 'DELETE',
    classe: 'pv-docs-mt pv-docs-mt-d',
    rota: '/frames/{sku}',
    descricao: 'Remove a armação, as fotos e os modelos 3D do SKU no ambiente da chave. Retorna HTTP 204.',
  },
];

const CAMPOS_ENVIO = [
  { campo: 'sku', descricao: 'Obrigatório. Até 100 caracteres, sem barras.' },
  {
    campo: 'photos',
    descricao:
      'Obrigatório. Repita o campo para cada foto, nesta ordem: frente, lateral, três quartos. Depois delas, se tiver: lateral do outro lado, trás e de cima. JPG ou PNG, até 4,5 MB no total do envio.',
  },
  {
    campo: 'lens_width_mm, bridge_mm, temple_mm',
    descricao:
      'Opcionais. Medidas gravadas na haste (ex.: 52, 18 e 140). Sem elas, a escala é estimada pelas fotos.',
  },
  { campo: 'material', descricao: 'Opcional: acetato, metal, titanio, nylon ou misto.' },
];

const ESTADOS_JOB = [
  { status: 'queued', descricao: 'Na fila aguardando processamento' },
  { status: 'processing', descricao: 'Gerando o modelo 3D a partir das fotos' },
  {
    status: 'review',
    descricao: 'Controle de qualidade pela equipe Provótica antes da entrega',
  },
  { status: 'done', descricao: 'Pronto e aprovado, com glb_url disponível' },
  { status: 'failed', descricao: 'Reprovado ou com erro, com o motivo em reason' },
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

      <h2>Campos de POST /frames</h2>
      <div className="pv-docs-card pv-docs-scroll-x">
        <table className="pv-docs-table">
          <thead>
            <tr>
              <th>Campo</th>
              <th>Para quê</th>
            </tr>
          </thead>
          <tbody>
            {CAMPOS_ENVIO.map((item) => (
              <tr key={item.campo}>
                <td className="pv-docs-mono">
                  <strong>{item.campo}</strong>
                </td>
                <td>{item.descricao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Exemplo de job concluído</h2>
      <pre className="pv-docs-code">
        <code>
          {'{\n'}
          {'  '}&quot;id&quot;: &quot;<span className="s">job_8f2a</span>&quot;,{'\n'}
          {'  '}&quot;sku&quot;: &quot;<span className="s">ARM-0042</span>&quot;,{'\n'}
          {'  '}&quot;status&quot;: &quot;<span className="k">done</span>&quot;,{'\n'}
          {'  '}&quot;glb_url&quot;: &quot;<span className="s">https://...</span>&quot;,{'\n'}
          {'  '}&quot;watermark&quot;: false,{'\n'}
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
