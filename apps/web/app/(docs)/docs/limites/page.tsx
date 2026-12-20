import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Limites, erros e versões',
};

const CODIGOS_ERRO = [
  { codigo: '400', significado: 'Pedido inválido, confira os campos enviados' },
  { codigo: '401', significado: 'Chave ausente, inválida ou revogada' },
  { codigo: '402', significado: 'Sem saldo, franquia esgotada ou contrato inativo' },
  { codigo: '404', significado: 'SKU ou job não encontrado' },
  { codigo: '422', significado: 'Fotos reprovadas na validação, consulte o motivo no corpo' },
  { codigo: '429', significado: 'Limite de chamadas por minuto excedido (ver Retry-After)' },
];

export default function DocLimitesPage() {
  return (
    <>
      <h1>Limites, erros e versões</h1>
      <p className="pv-docs-lead">
        Como a API limita chamadas, como responde a erros em JSON e como avisamos mudanças
        de versão.
      </p>

      <h2>Limite de chamadas</h2>
      <div className="pv-docs-card">
        <div className="pv-docs-kv">
          <span className="pv-docs-kv-label">Chamadas por minuto</span>
          <span>Configurado por conta (padrão do plano contratado)</span>
        </div>
        <div className="pv-docs-kv">
          <span className="pv-docs-kv-label">Resposta ao exceder</span>
          <span className="pv-docs-mono">429 + Retry-After</span>
        </div>
      </div>

      <h2>Códigos de erro</h2>
      <div className="pv-docs-card pv-docs-scroll-x">
        <table className="pv-docs-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Significado</th>
            </tr>
          </thead>
          <tbody>
            {CODIGOS_ERRO.map((item) => (
              <tr key={item.codigo}>
                <td className="pv-docs-mono">
                  <strong>{item.codigo}</strong>
                </td>
                <td>{item.significado}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Changelog</h2>
      <div className="pv-docs-card">
        <div className="pv-docs-kv">
          <span className="pv-docs-row">
            <span className="pv-docs-mt pv-docs-mt-g">v1</span>
            <span>Primeira versão estável da API 3D e do Embed</span>
          </span>
          <span className="pv-docs-muted">Atual</span>
        </div>
        <div className="pv-docs-kv">
          <span className="pv-docs-kv-label">
            Mudanças que quebram compatibilidade viram uma nova versão de rota (ex.:{' '}
            <span className="pv-docs-mono">/v2</span>), sempre com aviso prévio.
          </span>
          <span />
        </div>
      </div>
    </>
  );
}
