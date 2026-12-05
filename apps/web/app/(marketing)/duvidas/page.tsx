import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { links } from '../_site/links';
import { Pagina } from '../_site/moldura';

export const metadata: Metadata = {
  title: 'Dúvidas frequentes',
  description: 'Respostas sobre o provador virtual, a loja, os preços e o reembolso.',
};

const azul: React.CSSProperties = { color: 'var(--blue)', fontWeight: 600 };

const validadeCreditos: [string, string] = ['Os créditos vencem?', 'Os créditos comprados vencem em 12 meses. Os 10 créditos de boas-vindas de cada loja valem por 90 dias.'];
const cancelamento3d: [string, string] = ['E se eu cancelar?', 'Seus modelos 3D ficam guardados por 12 meses depois do cancelamento.'];

const grupos = (gerar3d: boolean): { titulo: string; itens: [string, React.ReactNode][] }[] => [
  {
    titulo: 'Sobre o provador',
    itens: [
      ['O cliente precisa baixar um aplicativo?', 'Não. O provador abre no navegador do celular, pela câmera ao vivo ou por uma foto.'],
      ['A foto do cliente fica guardada?', 'Não. O rastreio do rosto roda no próprio aparelho e a foto não sai do celular.'],
      [
        'Como o cliente fala com a minha loja?',
        'Pelo botão "Falar com a loja", que abre uma conversa no WhatsApp da ótica. Ele fica fixo no provador e na página do produto.',
      ],
    ],
  },
  {
    titulo: 'Sobre a loja',
    itens: [
      ['Qual é o endereço da minha loja?', 'Você escolhe no cadastro, no formato sualoja.provotica.com.br. Pode trocar depois no painel.'],
      ['Posso mudar o visual?', 'Sim. São 10 layouts, e você define a cor e o WhatsApp da loja em Configurações.'],
      gerar3d
        ? ['Como o 3D das armações é feito?', 'Pelo celular, a câmera guia as 5 fotos da armação e a Provótica gera o 3D. Cada armação usa 1 crédito, e você não envia arquivo nenhum.']
        : ['Como cadastro uma armação?', 'Tire as cinco fotos pelo celular, preencha a ficha e publique a armação no catálogo.'],
    ],
  },
  {
    titulo: 'Preço e cobrança',
    itens: [
      [
        'Quanto custa?',
        <>
          O plano Vitrine custa R$129,90 por loja, por mês, com armações ilimitadas e o provador incluído.
          {gerar3d && ' O 3D é cobrado em créditos, de R$9,90 (1 crédito) a R$742,50 (100 créditos).'}
        </>,
      ],
      [
        'Existe desconto?',
        'Sim. A partir de 2 lojas, 10% de desconto em todas. No plano anual você paga 12 meses pelo preço de 10, e os dois descontos se somam.',
      ],
      ['Como pago?', 'Por Pix ou cartão, pela AbacatePay.'],
      ...(gerar3d ? [validadeCreditos] : []),
      [
        'Posso pedir reembolso?',
        <>
          O prazo é de 7 dias após a primeira cobrança. O uso de créditos comprados para gerar 3D impede o reembolso.
          Usar apenas créditos de boas-vindas mantém a elegibilidade.{' '}
          <a href={links.reembolso} style={azul}>
            Veja a regra
          </a>
          .
        </>,
      ],
      ...(gerar3d ? [cancelamento3d] : []),
    ],
  },
];

export default function DuvidasPage() {
  return (
    <Pagina ativo={links.duvidas}>
      <section className="bg-blue" style={{ padding: '64px 0' }}>
        <div className="wrap center col" style={{ alignItems: 'center', gap: 16 }}>
          <span className="eyebrow">Dúvidas</span>
          <h1 className="h1" style={{ fontSize: 'clamp(40px, 6vw, 52px)', lineHeight: 1 }}>
            Perguntas frequentes
          </h1>
          <p className="lead">
            Não achou a sua?{' '}
            <a href={links.contato} style={{ color: 'var(--lime)', fontWeight: 700 }}>
              Fale com a gente
            </a>
            .
          </p>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 56 }}>
        <div className="narrow faq" style={{ maxWidth: 820 }}>
          {grupos(gerar3dHabilitado()).map((grupo, g) => (
            <React.Fragment key={grupo.titulo}>
              <h2 className="h3" style={{ margin: g === 0 ? '0 0 8px' : '40px 0 8px' }}>
                {grupo.titulo}
              </h2>
              {grupo.itens.map(([pergunta, resposta], i) => (
                <details key={pergunta} open={g === 0 && i === 0}>
                  <summary>{pergunta}</summary>
                  <p>{resposta}</p>
                </details>
              ))}
            </React.Fragment>
          ))}
        </div>
      </section>

      <section className="sec-s bg-s2">
        <div className="wrap row" style={{ justifyContent: 'space-between', gap: 24 }}>
          <div className="col-s">
            <h2 className="h3">Ainda com dúvida?</h2>
            <p className="muted">Chame no WhatsApp ou envie uma mensagem.</p>
          </div>
          <div className="row">
            <a className="btn btn-p" href={links.contato}>
              Falar com vendas
            </a>
            <a className="btn btn-o" href={links.cadastro()}>
              Criar minha loja
            </a>
          </div>
        </div>
      </section>
    </Pagina>
  );
}
