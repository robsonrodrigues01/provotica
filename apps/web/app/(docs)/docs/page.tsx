import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Introdução',
};

export default function DocIntroPage() {
  return (
    <>
      <span className="pv-docs-pill pv-docs-pill-lime" style={{ alignSelf: 'flex-start' }}>
        Primeiros passos
      </span>
      <h1>Sua primeira chamada em 5 minutos</h1>
      <p className="pv-docs-lead">
        Crie uma chave de teste, envie as fotos de uma armação e acompanhe o job até o GLB
        ficar pronto. Todos os exemplos usam o ambiente de teste.
      </p>

      <div className="pv-docs-grid pv-docs-g3">
        <div className="pv-docs-card">
          <span className="pv-docs-step-n">1</span>
          <h3>Crie a chave</h3>
          <p className="pv-docs-muted">
            No console, abra Chaves de API e crie uma chave secreta de teste (
            <span className="pv-docs-mono">sk_test_...</span>).
          </p>
        </div>
        <div className="pv-docs-card">
          <span className="pv-docs-step-n">2</span>
          <h3>Envie a armação</h3>
          <p className="pv-docs-muted">
            Faça um POST em <span className="pv-docs-mono">/v1/frames</span> com o SKU e as
            fotos.
          </p>
        </div>
        <div className="pv-docs-card">
          <span className="pv-docs-step-n">3</span>
          <h3>Baixe o GLB</h3>
          <p className="pv-docs-muted">
            Consulte o job em <span className="pv-docs-mono">/v1/jobs/{'{id}'}</span> ou
            espere o webhook <span className="pv-docs-mono">job.done</span>.
          </p>
        </div>
      </div>

      <h2>1. Envie uma armação</h2>
      <pre className="pv-docs-code">
        <code>
          curl -X POST https://api.provotica.com.br/v1/frames \{'\n'}
          {'  '}-H &quot;Authorization: Bearer <span className="s">sk_test_...</span>&quot; \{'\n'}
          {'  '}-F sku=&quot;<span className="s">ARM-0042</span>&quot; \{'\n'}
          {'  '}-F photos=@frente.jpg -F photos=@lateral.jpg -F photos=@tres-quartos.jpg
        </code>
      </pre>

      <h2>2. Consulte o job</h2>
      <pre className="pv-docs-code">
        <code>
          curl https://api.provotica.com.br/v1/jobs/<span className="s">job_8f2a</span> \{'\n'}
          {'  '}-H &quot;Authorization: Bearer <span className="s">sk_test_...</span>&quot;
          {'\n\n'}
          {'{ '}
          &quot;id&quot;: &quot;<span className="s">job_8f2a</span>&quot;, &quot;sku&quot;:
          &quot;<span className="s">ARM-0042</span>&quot;, &quot;status&quot;: &quot;
          <span className="k">done</span>&quot;, &quot;glb_url&quot;: &quot;
          <span className="s">https://...</span>&quot;
          {' }'}
        </code>
      </pre>

      <h2>3. Coloque o provador no site</h2>
      <p>
        Quando o GLB estiver pronto, cole o snippet do embed na página do produto usando sua
        chave publicável (<span className="pv-docs-mono">pk_test_...</span> ou{' '}
        <span className="pv-docs-mono">pk_live_...</span>). Veja o{' '}
        <Link href="/docs/embed" className="pv-docs-link">
          guia do embed
        </Link>
        .
      </p>

      <div className="pv-docs-callout pv-docs-callout-subtle">
        <p style={{ flex: '1 1 300px' }}>
          No ambiente de teste (<span className="pv-docs-mono">sk_test_</span> /{' '}
          <span className="pv-docs-mono">pk_test_</span>), os modelos 3D gerados recebem
          marca d&apos;água e não consomem sua franquia paga.
        </p>
      </div>
    </>
  );
}
