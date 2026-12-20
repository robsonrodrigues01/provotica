import type { Metadata } from 'next';
import React from 'react';
import { Tick } from '../../../_identidade/icones';
import { linksEmpresas } from '../../_site/links';
import { FaixaFinalEmpresas, PaginaEmpresas } from '../../_site/moldura';

export const metadata: Metadata = {
  title: 'Provótica — Preços para empresas',
  description:
    'Valores por armação gerada e por prova ou visualização, com pacotes e plano sob consulta para redes grandes.',
};

export default function EmpresasPrecosPage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.precos}>
      <section className="bg-blue" style={{ padding: '72px 0' }}>
        <div className="wrap center col" style={{ alignItems: 'center', gap: 20 }}>
          <span className="eyebrow">Preços para empresas</span>
          <h1 className="h1" style={{ maxWidth: 820 }}>
            Pague pelo que usar
          </h1>
          <p className="lead" style={{ maxWidth: 660 }}>
            Valores por armação gerada e por prova ou visualização, com pacotes e plano sob consulta para redes
            grandes.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="grid g3" style={{ alignItems: 'stretch' }}>
            <div className="card card-w plan">
              <div className="col-s">
                <span className="pill">Geração de 3D</span>
                <span className="price" style={{ fontSize: 44, lineHeight: '48px', marginTop: 8 }}>
                  Sob consulta
                </span>
                <span className="muted">por armação gerada</span>
              </div>
              <hr className="divider" />
              <Tick
                itens={[
                  'GLB pronto para o provador',
                  'Revisão de qualidade',
                  'Sandbox sem cobrança',
                ]}
              />
            </div>

            <div className="card card-w plan">
              <div className="col-s">
                <span className="pill">Uso do provador</span>
                <span className="price" style={{ fontSize: 44, lineHeight: '48px', marginTop: 8 }}>
                  Sob consulta
                </span>
                <span className="muted">por prova ou visualização</span>
              </div>
              <hr className="divider" />
              <Tick
                itens={[
                  'Embed com sua marca',
                  'Analytics por SKU',
                  'Webhooks e eventos JS',
                ]}
              />
            </div>

            <div className="card card-w plan hot">
              <div className="col-s">
                <span className="pill pill-lime">Redes e grandes volumes</span>
                <span className="price" style={{ fontSize: 44, lineHeight: '48px', marginTop: 8 }}>
                  Sob consulta
                </span>
                <span className="muted">pacotes e contrato</span>
              </div>
              <hr className="divider" />
              <Tick
                itens={[
                  'Preço negociado e limites',
                  'Faturamento por boleto ou faturado',
                  'Várias marcas e CNPJs',
                  'DPA e suporte dedicado',
                ]}
              />
              <a className="btn btn-p btn-lg btn-block" style={{ marginTop: 'auto' }} href={linksEmpresas.vendas}>
                Falar com vendas
              </a>
            </div>
          </div>

          <div className="card card-w col">
            <h3 className="h3">Pacotes</h3>
            <div className="scroll-x">
              <table className="table">
                <thead>
                  <tr>
                    <th>Pacote</th>
                    <th>Armações geradas</th>
                    <th>Provas por mês</th>
                    <th>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Início</td>
                    <td>Configurável por contrato</td>
                    <td>Configurável por contrato</td>
                    <td>Sob consulta</td>
                  </tr>
                  <tr>
                    <td>Crescimento</td>
                    <td>Configurável por contrato</td>
                    <td>Configurável por contrato</td>
                    <td>Sob consulta</td>
                  </tr>
                  <tr>
                    <td>Rede</td>
                    <td>Sob demanda / multi-marca</td>
                    <td>Sob demanda / multi-CNPJ</td>
                    <td>Sob consulta</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="callout">
            <span className="pill" style={{ background: 'var(--ink)', color: 'var(--lime)' }}>
              Teste
            </span>
            <p style={{ flex: '1 1 400px', fontWeight: 600 }}>
              Comece no sandbox: gere 3D e rode o provador sem cobrança, com marca d&apos;água.
            </p>
            <a className="btn btn-p btn-sm" href={linksEmpresas.consoleSandbox}>
              Abrir o sandbox
            </a>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="narrow faq">
          <h2 className="h2" style={{ marginBottom: 24 }}>
            Dúvidas sobre preço
          </h2>
          <details open>
            <summary>Como é feita a cobrança?</summary>
            <p>Boleto ou faturamento mensal conforme o contrato firmado com a sua empresa.</p>
          </details>
          <details>
            <summary>Existe franquia mensal?</summary>
            <p>
              Trabalhamos tanto no modelo por consumo quanto com franquia mensal e contrato dedicado para grandes
              volumes.
            </p>
          </details>
          <details>
            <summary>O que acontece se eu cancelar?</summary>
            <p>
              Os modelos GLB já entregues pela API pertencem ao seu catálogo; o prazo de retenção e acesso pós-contrato
              é definido no acordo comercial.
            </p>
          </details>
        </div>
      </section>

      <FaixaFinalEmpresas titulo="Peça uma proposta para a sua rede" />
    </PaginaEmpresas>
  );
}
