import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Autenticação',
};

export default function DocAuthPage() {
  return (
    <>
      <h1>Autenticação</h1>
      <p className="pv-docs-lead">
        Dois tipos de chave, cada uma para um uso. Chaves de teste e de produção são
        separadas.
      </p>

      <div className="pv-docs-grid pv-docs-g2">
        <div className="pv-docs-card">
          <span className="pv-docs-mt">SECRETA</span>
          <h3>sk_live_... e sk_test_...</h3>
          <p className="pv-docs-muted">
            Usada exclusivamente no seu servidor para chamar a API{' '}
            <span className="pv-docs-mono">/v1/*</span>. Nunca coloque no navegador nem no
            código do site.
          </p>
        </div>

        <div className="pv-docs-card">
          <span className="pv-docs-mt pv-docs-mt-g">PUBLICÁVEL</span>
          <h3>pk_live_... e pk_test_...</h3>
          <p className="pv-docs-muted">
            Usada exclusivamente no snippet do embed (
            <span className="pv-docs-mono">embed.provotica.com.br/v1.js</span>). Só funciona
            nos domínios autorizados da sua conta.
          </p>
        </div>
      </div>

      <h2>Enviando a chave na API</h2>
      <p>
        Todas as chamadas para <span className="pv-docs-mono">https://api.provotica.com.br/v1</span>{' '}
        exigem uma chave secreta (<span className="pv-docs-mono">sk_live_...</span> ou{' '}
        <span className="pv-docs-mono">sk_test_...</span>) no cabeçalho HTTP:
      </p>
      <pre className="pv-docs-code">
        <code>
          Authorization: Bearer <span className="s">sk_live_...</span>
        </code>
      </pre>

      <h2>Boas práticas</h2>
      <ul className="pv-docs-list">
        <li>Guarde as chaves secretas em variáveis de ambiente no backend.</li>
        <li>
          Revogue uma chave no console se ela vazar. A revogação é imediata e passa a
          retornar HTTP 401.
        </li>
        <li>Autorize somente os domínios onde o embed vai rodar.</li>
        <li>
          Use a chave de teste (<span className="pv-docs-mono">sk_test_</span> /{' '}
          <span className="pv-docs-mono">pk_test_</span>) enquanto desenvolve: ela gera
          modelos com marca d&apos;água e não cobra. Cada chave só enxerga as armações do
          próprio ambiente.
        </li>
      </ul>

      <div className="pv-docs-card">
        <div className="pv-docs-kv">
          <span className="pv-docs-kv-label">Ambiente de teste (Sandbox)</span>
          <span className="pv-docs-mono">sk_test_ / pk_test_</span>
        </div>
        <div className="pv-docs-kv">
          <span className="pv-docs-kv-label">Ambiente de produção</span>
          <span className="pv-docs-mono">sk_live_ / pk_live_</span>
        </div>
      </div>
    </>
  );
}
