import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Guia do embed',
};

const ATRIBUTOS = [
  { atributo: 'data-key', descricao: 'Chave publicável (pk_live_... ou pk_test_...)' },
  { atributo: 'data-sku', descricao: 'SKU da armação cadastrada na sua loja' },
  { atributo: 'data-lang', descricao: 'Idioma do provador (ex.: pt-BR)' },
  { atributo: 'data-target', descricao: 'Seletor CSS onde o botão Provar aparece' },
];

export default function DocEmbedPage() {
  return (
    <>
      <h1>Guia do embed</h1>
      <p className="pv-docs-lead">
        Um único script leve na página do produto adiciona o botão Provar e abre o provador
        em um iframe isolado sobre o seu site.
      </p>

      <h2>Instalação</h2>
      <pre className="pv-docs-code">
        <code>
          &lt;script src=&quot;https://embed.provotica.com.br/v1.js&quot;{'\n'}
          {'  '}data-key=&quot;<span className="s">pk_live_...</span>&quot;{'\n'}
          {'  '}data-sku=&quot;<span className="s">ARM-0042</span>&quot;{'\n'}
          {'  '}data-lang=&quot;<span className="s">pt-BR</span>&quot;&gt;&lt;/script&gt;
        </code>
      </pre>

      <h2>Parâmetros</h2>
      <div className="pv-docs-card pv-docs-scroll-x">
        <table className="pv-docs-table">
          <thead>
            <tr>
              <th>Atributo</th>
              <th>Para quê</th>
            </tr>
          </thead>
          <tbody>
            {ATRIBUTOS.map((item) => (
              <tr key={item.atributo}>
                <td className="pv-docs-mono">
                  <strong>{item.atributo}</strong>
                </td>
                <td>{item.descricao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Eventos JavaScript</h2>
      <pre className="pv-docs-code">
        <code>
          window.addEventListener(&quot;<span className="k">provotica:tried</span>&quot;,
          (e) =&gt; {'{\n'}
          {'  '}
          <span className="c">{'// e.detail.sku, e.detail.mode: "camera" ou "photo"'}</span>
          {'\n  '}gtag(&quot;event&quot;, &quot;provou&quot;, {'{ '}sku: e.detail.sku
          {' }'});
          {'\n}'});
          {'\n\n'}
          window.addEventListener(&quot;<span className="k">provotica:buy</span>&quot;, (e)
          =&gt; {'{\n'}
          {'  '}
          <span className="c">{'// cliente clicou em comprar dentro do provador'}</span>
          {'\n}'});
        </code>
      </pre>

      <div className="pv-docs-callout pv-docs-callout-subtle">
        <p style={{ flex: '1 1 300px' }}>
          Cores, texto do botão, selo &ldquo;tecnologia Provótica&rdquo; e idioma também
          podem ser definidos no Console, em <strong>Configurar o embed</strong>. Use sempre
          uma chave publicável (<span className="pv-docs-mono">pk_live_</span> ou{' '}
          <span className="pv-docs-mono">pk_test_</span>) com o domínio autorizado.
        </p>
      </div>
    </>
  );
}
