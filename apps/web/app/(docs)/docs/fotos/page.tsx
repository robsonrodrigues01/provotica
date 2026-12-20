import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Requisitos das fotos',
};

function IconeOculos({ largura }: { largura: string }) {
  return (
    <svg
      viewBox="0 0 220 90"
      style={{ width: largura, height: 'auto' }}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M8 10H212L204 58Q198 82 168 82H148Q124 82 120 56Q116 44 110 44Q104 44 100 56Q96 82 72 82H52Q22 82 16 58Z M30 24H92V46Q92 66 72 66H52Q30 66 30 46Z M128 24H190V46Q190 66 168 66H148Q128 66 128 46Z"
      />
    </svg>
  );
}

export default function DocFotosPage() {
  return (
    <>
      <h1>Requisitos das fotos</h1>
      <p className="pv-docs-lead">
        Boas fotos geram 3D mais fiel e evitam reprovação na revisão de qualidade. Envie os
        3 ângulos obrigatórios em JPG ou PNG, nesta ordem: frente, lateral e três quartos.
      </p>

      <div className="pv-docs-grid pv-docs-g3">
        <div className="pv-docs-card">
          <div className="pv-docs-shot">
            <IconeOculos largura="64%" />
          </div>
          <h3>Frente</h3>
          <p className="pv-docs-muted">
            Armação de frente, centralizada, sem inclinação.
          </p>
        </div>

        <div className="pv-docs-card">
          <div className="pv-docs-shot">
            <IconeOculos largura="40%" />
          </div>
          <h3>Lateral</h3>
          <p className="pv-docs-muted">Haste inteira visível, em perfil, com a frente da armação à esquerda da foto.</p>
        </div>

        <div className="pv-docs-card">
          <div className="pv-docs-shot">
            <IconeOculos largura="58%" />
          </div>
          <h3>Três quartos</h3>
          <p className="pv-docs-muted">Ângulo a 45 graus, para dar volume.</p>
        </div>
      </div>

      <p>
        Se tiver mais fotos, envie depois das três, nesta ordem: lateral do outro lado, trás e de
        cima. Elas são opcionais e ajudam a deixar o 3D mais fiel. Não repita uma foto para
        completar a lista. O envio inteiro pode ter até 4,5 MB.
      </p>

      <div className="pv-docs-callout">
        <span
          className="pv-docs-pill"
          style={{ background: 'var(--pv-ink)', color: 'var(--pv-lime)' }}
        >
          Folha de captura
        </span>
        <p style={{ flex: '1 1 300px', fontWeight: 600, color: 'var(--pv-ink)' }}>
          Imprima a folha A4 em tamanho real e apoie a armação nela. Os marcadores ajudam a
          medir a escala e o ângulo com precisão.
        </p>
        <a
          className="pv-docs-btn pv-docs-btn-p"
          href="/docs/folha-de-captura.pdf"
          download
        >
          Baixar o PDF
        </a>
      </div>

      <div className="pv-docs-grid pv-docs-g2">
        <div className="pv-docs-card">
          <h3>Aprovadas</h3>
          <ul className="pv-docs-tick">
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-blue)', fontWeight: 700 }}>
                ✓
              </span>
              <span>Fundo branco ou liso</span>
            </li>
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-blue)', fontWeight: 700 }}>
                ✓
              </span>
              <span>Luz uniforme, sem reflexo forte</span>
            </li>
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-blue)', fontWeight: 700 }}>
                ✓
              </span>
              <span>Armação inteira dentro do quadro</span>
            </li>
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-blue)', fontWeight: 700 }}>
                ✓
              </span>
              <span>Foco nítido em aros, ponte e hastes (mín. 1200 px recomendado)</span>
            </li>
          </ul>
        </div>

        <div className="pv-docs-card">
          <h3>Causas de reprovação</h3>
          <ul className="pv-docs-tick">
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-danger)', fontWeight: 700 }}>
                ✕
              </span>
              <span>Armação cortada ou fora de foco</span>
            </li>
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-danger)', fontWeight: 700 }}>
                ✕
              </span>
              <span>Reflexo cobrindo a lente ou o aro</span>
            </li>
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-danger)', fontWeight: 700 }}>
                ✕
              </span>
              <span>Fundo com objetos ou pessoas</span>
            </li>
            <li>
              <span aria-hidden="true" style={{ color: 'var(--pv-danger)', fontWeight: 700 }}>
                ✕
              </span>
              <span>Fotos de ângulos repetidos</span>
            </li>
          </ul>
        </div>
      </div>
    </>
  );
}
