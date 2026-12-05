import React from 'react';
import type { Metadata } from 'next';
import { Icone, Tick } from '../../_identidade/icones';
import { links } from '../_site/links';
import { FaixaFinal, Pagina } from '../_site/moldura';
import { formatarReais, PACKS, precosCartoes, tabelaLojas } from '../_site/precos';
import { SeletorPlanos } from './seletor';
import { gerar3dHabilitado } from '@/lib/gerar-3d';

export const metadata: Metadata = {
  title: 'Preços',
  description: 'Plano Vitrine por loja, com armações ilimitadas e provador incluído.',
};

export default function PrecosPage() {
  const gerar3d = gerar3dHabilitado();
  const cartoes = precosCartoes();
  const linhas = tabelaLojas();
  const menor = PACKS[0];
  const maior = PACKS[PACKS.length - 1];
  const intermediarios = PACKS.slice(1, -1);

  return (
    <Pagina ativo={links.precos}>
      <section className="bg-blue" style={{ padding: '72px 0' }}>
        <div className="wrap center col" style={{ alignItems: 'center', gap: 20 }}>
          <span className="eyebrow">Preços</span>
          <h1 className="h1" style={{ maxWidth: 820 }}>
            Um plano, armações ilimitadas
          </h1>
          <p className="lead" style={{ maxWidth: 640 }}>
            Você paga a Vitrine por loja.
            {gerar3d && ' O 3D de cada armação é cobrado à parte, em créditos.'} Sem taxa de adesão.
          </p>
        </div>
      </section>

      <section className="sec" style={{ paddingBottom: 40 }}>
        <div className="wrap col" style={{ gap: 40 }}>
          <SeletorPlanos
            mensal={cartoes.mensal}
            anual={cartoes.anual}
            linkCadastro={links.cadastro()}
            linkContato={links.contato}
            mostrarCreditos={gerar3d}
          />
          <div className="card card-w col">
            <h2 className="h3">Quanto fica por quantidade de lojas</h2>
            <div className="scroll-x">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Lojas</th>
                    <th scope="col">Mensal, por mês</th>
                    <th scope="col">Anual, por ano</th>
                    <th scope="col">Desconto</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((linha) => (
                    <tr key={linha.lojas}>
                      <td>{linha.lojas === 1 ? '1 loja' : `${linha.lojas} lojas`}</td>
                      <td>{formatarReais(linha.mensal)}</td>
                      <td>{formatarReais(linha.anual)}</td>
                      <td>{linha.lojas === 1 ? 'Sem desconto de lojas' : '10% em todas'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {gerar3d && (
      <section className="sec bg-s2">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="col-s" style={{ maxWidth: 720 }}>
            <span className="eyebrow">Créditos de 3D</span>
            <h2 className="h2">Só a Provótica gera o 3D, a 1 crédito por armação</h2>
            <p className="lead">Cada armação precisa de um modelo 3D para ser provada. Você compra créditos quando precisar.</p>
          </div>
          <div className="grid g3">
            <div className="card card-w col">
              <Icone nome="i-cube" style={{ width: 32, height: 32, color: 'var(--blue)' }} />
              <span className="price" style={{ fontSize: 44, lineHeight: '48px' }}>
                {formatarReais(menor.precoCentavos)}
              </span>
              <p className="muted">Pacote de {menor.quantidade} crédito, para quem está começando.</p>
            </div>
            <div className="card card-w col">
              <Icone nome="i-cube" style={{ width: 32, height: 32, color: 'var(--blue)' }} />
              <span className="price" style={{ fontSize: 44, lineHeight: '48px' }}>
                {formatarReais(maior.precoCentavos)}
              </span>
              <p className="muted">
                Pacote de {maior.quantidade} créditos. Sai a {formatarReais(maior.porCredito)} por armação.
              </p>
            </div>
            <div className="card card-w col">
              <h3 className="h4">Outros pacotes</h3>
              <ul className="col-s">
                {intermediarios.map((pack) => (
                  <li key={pack.quantidade} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                    <span>{pack.quantidade} créditos</span>
                    <b>{formatarReais(pack.precoCentavos)}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="card card-w col">
            <h3 className="h4">Como os créditos funcionam</h3>
            <Tick
              itens={[
                'Créditos comprados vencem em 12 meses',
                'Falha técnica na geração devolve o crédito',
                'Seus 3D ficam guardados por 12 meses depois do cancelamento',
              ]}
            />
          </div>
          <div className="callout">
            <span className="pill" style={{ background: 'var(--ink)', color: 'var(--lime)' }}>
              Boas-vindas
            </span>
            <p style={{ flex: '1 1 400px', fontWeight: 600 }}>
              Cada loja nova ganha 10 créditos de 3D, válidos por 90 dias. Você mantém o reembolso de 7 dias.
            </p>
            <a className="btn btn-p btn-sm" href={links.cadastro()}>
              Criar minha loja
            </a>
          </div>
        </div>
      </section>
      )}

      <section className="sec">
        <div className="narrow faq">
          <h2 className="h2" style={{ marginBottom: 24 }}>
            Dúvidas sobre preço
          </h2>
          <details open>
            <summary>Como pago?</summary>
            <p>A cobrança é feita pela AbacatePay, por Pix ou cartão.</p>
          </details>
          {gerar3d && <details>
            <summary>O que acontece se eu cancelar?</summary>
            <p>
              Seus modelos 3D ficam guardados por 12 meses depois do cancelamento. Se voltar nesse prazo, você não paga
              o 3D de novo.
            </p>
          </details>}
          <details>
            <summary>Posso pedir reembolso?</summary>
            <p>
              O prazo é de 7 dias após a primeira cobrança. O uso de créditos comprados para gerar 3D impede o reembolso.
              Usar apenas créditos de boas-vindas mantém a elegibilidade.{' '}
              <a href={links.reembolso} style={{ color: 'var(--blue)', fontWeight: 600 }}>
                Veja a regra completa
              </a>
              .
            </p>
          </details>
          <div className="row" style={{ marginTop: 24 }}>
            <a className="btn btn-o" href={links.duvidas}>
              Ver todas as dúvidas
            </a>
          </div>
        </div>
      </section>

      <FaixaFinal titulo={gerar3d ? 'Comece com 10 créditos de 3D por nossa conta' : 'Coloque sua ótica no ar hoje'} />
    </Pagina>
  );
}
