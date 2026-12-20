import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Integrações prontas',
};

const PLATAFORMAS = [
  {
    nome: 'Shopify',
    descricao:
      'Sincroniza SKUs, envia as fotos para a API e coloca o botão Provar na página do produto.',
    estado: 'Snippet + guia pronto',
  },
  {
    nome: 'VTEX',
    descricao:
      'Sincroniza SKUs, envia as fotos para a API e coloca o botão Provar na página do produto.',
    estado: 'Snippet + guia pronto',
  },
  {
    nome: 'Nuvemshop',
    descricao:
      'Sincroniza SKUs, envia as fotos para a API e coloca o botão Provar na página do produto.',
    estado: 'Snippet + guia pronto',
  },
  {
    nome: 'WooCommerce',
    descricao:
      'Sincroniza SKUs, envia as fotos para a API e coloca o botão Provar na página do produto.',
    estado: 'Snippet + guia pronto',
  },
  {
    nome: 'Tray',
    descricao:
      'Sincroniza SKUs, envia as fotos para a API e coloca o botão Provar na página do produto.',
    estado: 'Snippet + guia pronto',
  },
  {
    nome: 'Outra plataforma',
    descricao:
      'Funciona em qualquer e-commerce ou HTML próprio usando o snippet universal do embed.',
    estado: 'Snippet manual',
  },
];

export default function DocIntegracoesPage() {
  return (
    <>
      <h1>Integrações prontas</h1>
      <p className="pv-docs-lead">
        Conecte sua plataforma de e-commerce para sincronizar SKUs e adicionar o botão
        Provar na página de produto com o snippet universal.
      </p>

      <div className="pv-docs-grid pv-docs-g3">
        {PLATAFORMAS.map((plataforma) => (
          <div key={plataforma.nome} className="pv-docs-card">
            <h3>{plataforma.nome}</h3>
            <p className="pv-docs-muted">{plataforma.descricao}</p>
            <span
              className="pv-docs-pill pv-docs-pill-line"
              style={{ alignSelf: 'flex-start' }}
            >
              {plataforma.estado}
            </span>
            <Link
              href="/docs/embed"
              className="pv-docs-btn pv-docs-btn-o"
              style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
            >
              Ver passo a passo
            </Link>
          </div>
        ))}
      </div>
    </>
  );
}
