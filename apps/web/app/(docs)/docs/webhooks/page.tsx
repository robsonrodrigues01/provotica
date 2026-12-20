import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Webhooks',
};

export default function DocWebhooksPage() {
  return (
    <>
      <h1>Webhooks</h1>
      <p className="pv-docs-lead">
        Receba um aviso HTTP no seu servidor quando o 3D ficar pronto ou falhar, em vez de
        consultar o job repetidamente.
      </p>

      <div className="pv-docs-grid pv-docs-g2">
        <div className="pv-docs-card">
          <span className="pv-docs-mt pv-docs-mt-g">job.done</span>
          <p className="pv-docs-muted">
            O 3D está pronto e aprovado. O corpo traz <span className="pv-docs-mono">glb_url</span>{' '}
            além de <span className="pv-docs-mono">job_id</span> e{' '}
            <span className="pv-docs-mono">sku</span>.
          </p>
        </div>

        <div className="pv-docs-card">
          <span className="pv-docs-mt pv-docs-mt-d">job.failed</span>
          <p className="pv-docs-muted">
            O job foi reprovado no controle de qualidade ou falhou no processamento. O corpo
            traz <span className="pv-docs-mono">reason</span> com o motivo, além de{' '}
            <span className="pv-docs-mono">job_id</span> e <span className="pv-docs-mono">sku</span>.
          </p>
        </div>
      </div>

      <h2>Exemplo de entrega</h2>
      <pre className="pv-docs-code">
        <code>
          POST https://suarede.com.br/hooks/provotica{'\n'}
          Provotica-Signature: <span className="s">t=1730124131,v1=9ac4...</span>
          {'\n\n'}
          {'{\n'}
          {'  '}&quot;type&quot;: &quot;<span className="k">job.done</span>&quot;,{'\n'}
          {'  '}&quot;job_id&quot;: &quot;<span className="s">job_8f2a</span>&quot;,{'\n'}
          {'  '}&quot;sku&quot;: &quot;<span className="s">ARM-0042</span>&quot;,{'\n'}
          {'  '}&quot;glb_url&quot;: &quot;<span className="s">https://...</span>&quot;{'\n'}
          {'}'}
        </code>
      </pre>

      <h2>Assinatura HMAC</h2>
      <p>
        Cada entrega inclui o cabeçalho{' '}
        <span className="pv-docs-mono">Provotica-Signature: t=&lt;timestamp&gt;,v1=&lt;hex&gt;</span>.
        Calcule o HMAC-SHA256 da string{' '}
        <span className="pv-docs-mono">{'${t}.${rawBody}'}</span> usando o segredo do
        endpoint (<span className="pv-docs-mono">whsec_...</span>) gerado no Console e
        compare em tempo constante antes de processar o evento.
      </p>

      <h2>Novas tentativas</h2>
      <p>
        Se o seu servidor não responder com status <span className="pv-docs-mono">2xx</span> em
        até 10 segundos, fazemos até 5 tentativas no total, com espera mínima de 1, 5, 25 e 125
        minutos entre elas. Você também pode inspecionar o histórico de entregas e reenviar
        manualmente uma entrega pelo Console.
      </p>
      <p>
        A mesma entrega pode chegar mais de uma vez: use{' '}
        <span className="pv-docs-mono">job_id</span> e <span className="pv-docs-mono">type</span>{' '}
        para ignorar repetições.
      </p>

      <h2>Requisitos do endpoint</h2>
      <p>
        A URL precisa usar <span className="pv-docs-mono">https</span> com certificado válido e
        apontar para um endereço público. Redirecionamentos não são seguidos. Cada endpoint
        recebe só os eventos do ambiente (produção ou teste) em que foi criado.
      </p>
    </>
  );
}
