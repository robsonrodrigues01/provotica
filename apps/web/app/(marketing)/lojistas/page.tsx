import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { Armacao, Icone, Tick } from '../../_identidade/icones';
import { links } from '../_site/links';
import { FaixaFinal, Pagina } from '../_site/moldura';
import { formatarReais, PRECO_VITRINE_MENSAL } from '../_site/precos';

export const metadata: Metadata = {
  title: 'Para óticas',
  description: 'Catálogo da sua ótica na web, com provador virtual. O cliente escolhe, prova e chama você no WhatsApp.',
};

const MOSAICO: [string, string][] = [
  ['#0D1B5C', '#D8FB26'],
  ['#0028FD', '#FBFAF4'],
  ['#0028FD', '#D8FB26'],
  ['#0D1B5C', '#AEB8E6'],
];

export default function LojistasPage() {
  const gerar3d = gerar3dHabilitado();
  return (
    <Pagina ativo={links.oticas}>
      <section className="bg-ink" style={{ padding: '80px 0' }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 480px', gap: 24 }}>
            <span className="pill pill-lime" style={{ alignSelf: 'flex-start' }}>
              Para óticas e lojistas
            </span>
            <h1 className="h1">Seu cliente prova o óculos antes de ir à loja.</h1>
            <p className="lead" style={{ maxWidth: 560 }}>
              Monte o catálogo da sua ótica na web, com {gerar3d && 'armações em 3D e '}provador virtual. O cliente escolhe, prova e
              chama você no WhatsApp.
            </p>
            <div className="row">
              <a className="btn btn-l btn-lg" href={links.cadastro()}>
                Criar minha loja
              </a>
              <a className="btn btn-ow btn-lg" href={links.lojaExemplo()}>
                Ver uma loja de exemplo
              </a>
            </div>
            <p className="small" style={{ color: '#C9D0F5' }}>
              Plano Vitrine por {formatarReais(PRECO_VITRINE_MENSAL)} por loja, por mês.
              {gerar3d && ' 10 créditos de 3D de boas-vindas.'}
            </p>
            <p className="small">
              Já tem conta?{' '}
              <a href={links.entrar()} style={{ color: 'var(--lime)', fontWeight: 700 }}>
                Acessar painel
              </a>
            </p>
          </div>
          <div style={{ flex: '1 1 320px', display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 16 }}>
            {MOSAICO.map(([fundo, cor], i) => (
              <div key={i} className="shot" style={{ aspectRatio: '1', background: fundo }}>
                <Armacao style={{ width: '78%', color: cor }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap col" style={{ gap: 40 }}>
          <div className="col-s center" style={{ maxWidth: 720, margin: '0 auto' }}>
            <span className="eyebrow">Por que usar</span>
            <h2 className="h2">Mais cliente decidido, menos pergunta repetida</h2>
          </div>
          <div className="grid g3">
            <div className="card col">
              <Icone nome="i-cam" style={{ width: 32, height: 32, color: 'var(--blue)' }} />
              <h3 className="h4">Prova virtual de verdade</h3>
              <p className="muted">O cliente vê a armação no próprio rosto, pela câmera ao vivo ou por foto, direto no navegador.</p>
            </div>
            <div className="card col">
              <Icone nome="i-store" style={{ width: 32, height: 32, color: 'var(--blue)' }} />
              <h3 className="h4">Sua loja, seu endereço</h3>
              <p className="muted">Catálogo em sualoja.provotica.com.br, com 10 layouts e as cores da sua ótica.</p>
            </div>
            <div className="card col">
              <Icone nome="i-chat" style={{ width: 32, height: 32, color: 'var(--blue)' }} />
              <h3 className="h4">Venda pelo WhatsApp</h3>
              <p className="muted">Botão fixo &quot;Falar com a loja&quot;. A conversa continua onde você já atende.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec bg-s2">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'flex-start' }}>
          <div className="col" style={{ flex: '1 1 340px', gap: 16 }}>
            <span className="eyebrow">Painel do lojista</span>
            <h2 className="h2">Você administra tudo em um só lugar</h2>
            <p className="lead">
              Sem precisar de equipe de tecnologia. Cadastre as armações, acompanhe os números e ajuste a loja quando
              quiser.
            </p>
          </div>
          <div style={{ flex: '1 1 440px' }} className="grid g2">
            {[
              gerar3d
                ? ['i-cube', 'Armações e 3D', 'A câmera do celular guia as fotos. O 3D é gerado pela Provótica, a 1 crédito por armação.']
                : ['i-cam', 'Cadastro de armações', 'Tire as fotos pelo celular e preencha a ficha para publicar.'],
              ['i-chart', 'Indicadores', 'Veja as armações mais provadas e os cliques no WhatsApp.'],
              ['i-store', 'Várias lojas', 'Gerencie mais de uma loja com cobrança única e 10% de desconto.'],
              ['i-card', 'Cobrança fácil', 'Pix ou cartão, pela AbacatePay.'],
            ].map(([icone, titulo, texto]) => (
              <div key={titulo} className="card card-w col-s">
                <Icone nome={icone} style={{ color: 'var(--blue)' }} />
                <h3 className="h4">{titulo}</h3>
                <p className="small muted">{texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 48, alignItems: 'center' }}>
          <div className="col" style={{ flex: '1 1 380px', gap: 16 }}>
            <span className="eyebrow">Preço</span>
            <h2 className="h2">Armações ilimitadas, preço fixo</h2>
            {gerar3d && <p className="lead">O 3D é à parte, em créditos. Você só paga pelas armações que quiser provar.</p>}
          </div>
          <div className="card card-w" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
              <span className="price">{formatarReais(PRECO_VITRINE_MENSAL)}</span>
              <span className="muted">por loja, por mês</span>
            </div>
            <Tick
              itens={[
                '10% de desconto a partir de 2 lojas',
                'Anual: 12 meses pelo preço de 10',
                'Reembolso em até 7 dias',
                ...(gerar3d ? ['Modelos 3D guardados por 12 meses depois do cancelamento'] : []),
              ]}
            />
            <div className="row">
              <a className="btn btn-p" href={links.precos}>
                Ver todos os preços
              </a>
              <a className="btn btn-o" href={links.contato}>
                Falar com vendas
              </a>
            </div>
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
