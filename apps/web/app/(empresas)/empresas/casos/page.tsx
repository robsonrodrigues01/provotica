import type { Metadata } from 'next';
import React from 'react';
import { linksEmpresas } from '../../_site/links';
import { FaixaFinalEmpresas, PaginaEmpresas } from '../../_site/moldura';

export const metadata: Metadata = {
  title: 'Provótica — Casos de uso',
  description:
    'Como redes de óticas, e-commerces de óculos e marcas de armações usam a API 3D e o provador virtual da Provótica.',
};

const CASOS = [
  {
    segmento: 'Rede de óticas',
    titulo: 'Catálogo omnichannel com provador',
    resumo:
      'Integração da API de 3D ao cadastro de SKUs da rede e botão Provar nas páginas de produto com a identidade da marca.',
    conversao: '+conversão',
    devolucoes: '-devoluções',
    depoimento: 'Depoimento e números publicados mediante autorização do cliente.',
  },
  {
    segmento: 'E-commerce de óculos',
    titulo: 'Prova virtual direto na página do produto',
    resumo:
      'Instalação via snippet em loja VTEX/Shopify com eventos JS ligados ao funil de compra e câmera ou foto no navegador.',
    conversao: '+conversão',
    devolucoes: '-devoluções',
    depoimento: 'Depoimento e números publicados mediante autorização do cliente.',
  },
  {
    segmento: 'Marca de armações',
    titulo: 'Biblioteca 3D em GLB para coleções sazonais',
    resumo:
      'Geração recorrente de modelos 3D a cada lançamento de coleção, com revisão de qualidade antes da publicação.',
    conversao: '+conversão',
    devolucoes: '-devoluções',
    depoimento: 'Depoimento e números publicados mediante autorização do cliente.',
  },
];

export default function EmpresasCasosPage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.casos}>
      <section className="bg-blue" style={{ padding: '72px 0' }}>
        <div className="wrap center col" style={{ alignItems: 'center', gap: 20 }}>
          <span className="eyebrow">Casos de uso</span>
          <h1 className="h1" style={{ maxWidth: 820 }}>
            Quem já prova antes de comprar
          </h1>
          <p className="lead" style={{ maxWidth: 640 }}>
            Cenários de uso para redes, e-commerces e marcas de armações. Resultados individuais são publicados somente
            com autorização do cliente.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="grid g3">
            {CASOS.map((caso) => (
              <div key={caso.segmento} className="card card-w col">
                <span className="pill" style={{ alignSelf: 'flex-start' }}>
                  {caso.segmento}
                </span>
                <h3 className="h3">{caso.titulo}</h3>
                <p className="muted">{caso.resumo}</p>
                <div className="grid g2" style={{ gap: 12 }}>
                  <div className="stat">
                    <div className="n" style={{ color: 'var(--blue)' }}>
                      {caso.conversao}
                    </div>
                    <div className="l">conversão nas páginas com provador</div>
                  </div>
                  <div className="stat">
                    <div className="n" style={{ color: 'var(--blue)' }}>
                      {caso.devolucoes}
                    </div>
                    <div className="l">devoluções</div>
                  </div>
                </div>
                <p className="small muted">{caso.depoimento}</p>
              </div>
            ))}
          </div>

          <div className="grid g4">
            <div className="card card-w stat">
              <div className="n">GLB</div>
              <div className="l">armações geradas em padrão aberto</div>
            </div>
            <div className="card card-w stat">
              <div className="n">0</div>
              <div className="l">fotos faciais enviadas ao servidor</div>
            </div>
            <div className="card card-w stat">
              <div className="n">2 modos</div>
              <div className="l">prova por câmera ao vivo ou por foto</div>
            </div>
            <div className="card card-w stat">
              <div className="n">1 tag</div>
              <div className="l">instalação leve na página do produto</div>
            </div>
          </div>
        </div>
      </section>

      <FaixaFinalEmpresas titulo="Seja o próximo caso" />
    </PaginaEmpresas>
  );
}
