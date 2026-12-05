import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { Armacao, Icone, Tick } from '../_identidade/icones';
import { links } from './_site/links';
import { FaixaFinal, Pagina } from './_site/moldura';
import { formatarReais, PRECO_VITRINE_MENSAL } from './_site/precos';

export const metadata: Metadata = {
  title: { absolute: 'Provótica | Vitrine virtual para óticas, com prova virtual' },
  description:
    'Catálogo próprio para a sua ótica, com prova virtual de óculos no celular. O cliente prova e chama a loja pelo WhatsApp.',
};

const PROBLEMAS = [
  'O cliente pergunta se a armação combina com ele e você manda mais fotos.',
  'Foto de armação sem rosto não mostra como o óculos fica.',
  'O catálogo fica espalhado entre Instagram e WhatsApp, difícil de achar.',
  'O cliente vem à loja só para provar e sai sem decidir.',
];

function passos(gerar3d: boolean) {
  return [
    ['Cadastre sua ótica', 'Crie a conta, escolha o endereço da loja e o layout. Leva poucos minutos.'],
    [
      'Cadastre as armações',
      gerar3d
        ? 'Pelo celular, a câmera guia as 5 fotos de cada armação. A Provótica gera o 3D, a 1 crédito por armação.'
        : 'Tire as cinco fotos pelo celular, preencha a ficha e publique a armação no catálogo.',
    ],
    ['Divulgue o link', 'Sua loja fica em sualoja.provotica.com.br. O cliente prova e chama você pelo WhatsApp.'],
  ];
}

const RECURSOS = [
  ['i-store', 'Catálogo próprio', 'Endereço da sua ótica e 10 layouts para escolher. As cores são as da sua marca.'],
  ['i-cam', 'Prova pela câmera ou foto', 'O cliente prova ao vivo ou envia uma foto. Funciona no navegador do celular.'],
  ['i-cube', 'Armações em 3D', 'O cliente gira a armação e vê de todos os lados antes de provar.'],
  ['i-lock', 'A foto fica no celular', 'O rastreio do rosto roda no próprio aparelho. A foto do cliente não sai de lá.'],
  ['i-chat', 'Contato pelo WhatsApp', 'Botão fixo "Falar com a loja" em todas as telas do provador.'],
  ['i-chart', 'Indicadores', 'Veja quais armações são mais provadas e quantos clientes chamaram a loja.'],
];

export default function InicioPage() {
  const gerar3d = gerar3dHabilitado();
  return (
    <Pagina>
      <section
        className="bg-blue"
        style={{ position: 'relative', minHeight: 'min(780px, 100vh)', display: 'flex', alignItems: 'center' }}
      >
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
          <img
            src="/marketing/hero.jpg"
            alt="Mulher sorrindo provando uma armação de óculos no provador virtual do celular"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: '50% 0%',
            }}
          />
          <div
            className="hero-veu"
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(90deg,rgba(0,40,253,.82) 0%,rgba(0,40,253,.6) 38%,rgba(0,40,253,.12) 60%,rgba(0,40,253,0) 100%)',
            }}
          />
        </div>
        <div className="wrap" style={{ position: 'relative', width: '100%', paddingTop: 72, paddingBottom: 72 }}>
          <div className="col" style={{ gap: 24, maxWidth: 560 }}>
            <span className="pill pill-lime" style={{ alignSelf: 'flex-start' }}>
              Vitrine virtual para óticas
            </span>
            <h1 className="h1">Sua ótica no ar, com prova virtual, em poucos minutos.</h1>
            <p className="lead">
              Cada loja ganha um catálogo próprio{gerar3d ? ' com armações em 3D' : ''}. O cliente prova o óculos no celular, pela câmera
              ou por foto, e fala com você pelo WhatsApp.
            </p>
            <div className="row">
              <a className="btn btn-l btn-lg" href={links.cadastro()}>
                Criar minha loja
              </a>
              <a className="btn btn-ow btn-lg" href={links.demo}>
                Ver o provador
              </a>
            </div>
            <p className="small" style={{ color: '#E4E8FF' }}>
              {gerar3d && '10 créditos de 3D de boas-vindas por loja. '}Reembolso em até 7 dias.
            </p>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="col-s center" style={{ maxWidth: 720, margin: '0 auto' }}>
            <span className="eyebrow">O problema</span>
            <h2 className="h2">Ainda vende óculos só por foto e conversa?</h2>
          </div>
          <div className="grid g2" style={{ gap: 16 }}>
            {PROBLEMAS.map((texto) => (
              <div key={texto} className="card card-w row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 14 }}>
                <span
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: '#FBE1E1',
                    color: '#8E1B1B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 'none',
                  }}
                >
                  <Icone nome="i-x" style={{ width: 18, height: 18, strokeWidth: 3 }} />
                </span>
                <p>{texto}</p>
              </div>
            ))}
          </div>
          <p className="center h3" style={{ color: 'var(--blue)' }}>
            Com a Provótica, o cliente prova em casa e chama você pelo WhatsApp.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 48 }}>
          <div className="col-s center" style={{ maxWidth: 720, margin: '0 auto' }}>
            <span className="eyebrow">Como funciona</span>
            <h2 className="h2">Da armação ao WhatsApp em 3 passos</h2>
          </div>
          <div className="grid g3">
            {passos(gerar3d).map(([titulo, texto], i) => (
              <div key={titulo} className="card col">
                <span className="step-n">{i + 1}</span>
                <h3 className="h3">{titulo}</h3>
                <p className="muted">{texto}</p>
              </div>
            ))}
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn btn-o" href={links.como}>
              Ver em detalhes <Icone nome="i-arrow" />
            </a>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap col" style={{ gap: 48 }}>
          <div className="col-s" style={{ maxWidth: 720 }}>
            <span className="eyebrow">O que sua loja ganha</span>
            <h2 className="h2">Tudo que o cliente precisa para escolher</h2>
          </div>
          <div className="grid g3">
            {RECURSOS.filter(([icone]) => gerar3d || icone !== 'i-cube').map(([icone, titulo, texto]) => (
              <div key={titulo} className="card card-w col">
                <Icone nome={icone} style={{ width: 32, height: 32, color: 'var(--blue)' }} />
                <h3 className="h4">{titulo}</h3>
                <p className="muted">{texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec bg-ink">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 20 }}>
            <span className="eyebrow">Provador de demonstração</span>
            <h2 className="h2">Prove você mesmo antes de assinar</h2>
            <p className="lead">Abra o provador de demonstração, escolha uma armação e veja como seu cliente vai usar.</p>
            <div className="row">
              <a className="btn btn-l btn-lg" href={links.demo}>
                Abrir o provador
              </a>
              <a className="btn btn-ow btn-lg" href={links.lojaExemplo()}>
                Ver uma loja de exemplo
              </a>
            </div>
          </div>
          <div style={{ flex: '1 1 340px' }}>
            <div className="v3d dk" style={{ aspectRatio: '5/4', width: '100%' }}>
              <span className="pill pill-lime t3">3D</span>
              <span className="sh" />
              <Armacao className="gl v3s" style={{ width: '62%', height: 'auto', color: '#FBFAF4' }} />
              <span className="hn">
                <Icone nome="i-rot" style={{ width: 16, height: 16 }} />
                Toque e arraste para girar
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow">Preço simples</span>
            <h2 className="h2">Um plano, armações ilimitadas</h2>
            <p className="lead">
              O plano Vitrine inclui catálogo, provador e quantas armações você quiser.
              {gerar3d && ' O 3D é cobrado à parte, por crédito.'}
            </p>
          </div>
          <div className="card card-w" style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
              <span className="price">{formatarReais(PRECO_VITRINE_MENSAL)}</span>
              <span className="muted">por loja, por mês</span>
            </div>
            <Tick
              itens={[
                'Armações ilimitadas e provador incluído',
                '10% de desconto a partir de 2 lojas',
                'Anual: 12 meses pelo preço de 10',
              ]}
            />
            <a className="btn btn-p btn-lg" href={links.precos}>
              Ver todos os preços
            </a>
          </div>
        </div>
      </section>

      <FaixaFinal
        titulo="Coloque sua ótica no ar hoje"
        texto={gerar3d ? 'Crie a conta e ganhe 10 créditos de 3D de boas-vindas, válidos por 90 dias.' : undefined}
      />
    </Pagina>
  );
}
