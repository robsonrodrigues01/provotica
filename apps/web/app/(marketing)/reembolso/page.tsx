import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { TEXTO_POLITICA_REEMBOLSO } from '@provotica/billing';
import { PaginaLegal } from '../_legal/pagina-legal';

export const metadata: Metadata = {
  title: 'Política de Reembolso',
  description: 'Conheça os termos, critérios e procedimentos para solicitação de reembolso na Provótica.',
};

export default function ReembolsoPage() {
  const gerar3d = gerar3dHabilitado();
  return (
    <PaginaLegal
      titulo="Política de Reembolso"
      subtitulo="Critérios, prazos e procedimentos para devolução de valores"
      dataAtualizacao="Outubro de 2026"
    >
      <section
        style={{
          backgroundColor: 'var(--surface-subtle, #F0F2F7)',
          border: '1px solid var(--border, #D8DCE6)',
          borderRadius: 'var(--radius-panel, 20px)',
          padding: '20px 24px',
          margin: '12px 0 20px 0',
        }}
      >
        <p
          style={{
            fontSize: '1.0625rem',
            fontWeight: 600,
            lineHeight: 1.5,
            color: 'var(--text, #11131B)',
            margin: 0,
          }}
        >
          {gerar3d
            ? TEXTO_POLITICA_REEMBOLSO
            : 'O pedido de reembolso pode ser solicitado em até 7 dias corridos após a primeira cobrança e é analisado pela equipe.'}
        </p>
      </section>

      <section>
        <h2>1. Prazo e direito de arrependimento</h2>
        <p>
          Em consonância com as práticas de proteção ao consumidor e os compromissos de serviço da
          Provótica, o lojista poderá solicitar o cancelamento com reembolso integral dos valores
          pagos no prazo de até 7 (sete) dias corridos contados da confirmação da primeira cobrança
          da assinatura.
        </p>
      </section>

      <section>
        <h2>2. Condições para elegibilidade</h2>
        {gerar3d && <p>O reembolso integral da primeira cobrança depende de quais créditos de 3D foram usados:</p>}
        <ul>
          {gerar3d && (
            <>
              <li>
                <strong>Créditos de boas-vindas:</strong> cada loja recebe 10 créditos gratuitos, válidos por
                90 dias. Usar esses créditos não tira o direito ao reembolso.
              </li>
              <li>
                <strong>Créditos comprados:</strong> se qualquer crédito comprado tiver sido usado para gerar
                o 3D de uma armação, o serviço é considerado usufruído e a primeira cobrança não é
                reembolsável.
              </li>
            </>
          )}
          <li>
            A solicitação deve ser realizada dentro do limite improrrogável de 7 dias corridos após o
            pagamento inicial.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Renovações mensais{gerar3d && ' e pacotes avulsos'}</h2>
        <p>
          Cobranças referentes a renovações periódicas da assinatura (mensalidades subsequentes ao primeiro
          mês){gerar3d && ' e pagamentos de pacotes avulsos de créditos adicionais (packs)'} não são passíveis de
          reembolso ou estorno, salvo em caso comprovado de falha técnica no sistema que tenha impedido
          completamente a utilização da plataforma contratada.
        </p>
        <p>
          Após o período inicial de 7 dias, o cancelamento da assinatura pode ser solicitado a qualquer
          momento, passando a surtir efeitos ao término do ciclo mensal vigente, sem renovações futuras.
        </p>
      </section>

      <section>
        <h2>4. Como pedir o reembolso</h2>
        <p>
          A solicitação de reembolso deve ser formalizada diretamente pelo titular da conta na plataforma:
        </p>
        <ol>
          <li>Acesse o painel administrativo da sua ótica com suas credenciais;</li>
          <li>Navegue até a seção <strong>Plano e cobrança</strong> no menu lateral ou de configurações;</li>
          <li>
            Na área da Política de Reembolso, clique no botão <strong>Pedir reembolso</strong>
            (disponível automaticamente quando a assinatura atende aos critérios de elegibilidade);
          </li>
          <li>
            Informe brevemente o motivo de sua solicitação e confirme o envio do pedido.
          </li>
        </ol>
      </section>

      <section>
        <h2>5. Análise e prazo de processamento</h2>
        <p>
          Todo pedido de reembolso é registrado em fila própria e analisado manualmente pela nossa equipe
          de operações no prazo de [prazo a definir].
        </p>
        <p>
          Uma vez verificado o cumprimento dos requisitos (solicitação em até 7 dias corridos
          {gerar3d && ' e nenhum crédito comprado consumido'}), o estorno é autorizado e processado junto ao intermediador financeiro
          AbacatePay.
        </p>
      </section>

      <section>
        <h2>6. Forma de devolução dos valores</h2>
        <p>
          A devolução será realizada utilizando o mesmo método de pagamento escolhido pelo lojista na
          contratação:
        </p>
        <ul>
          <li>
            <strong>Pagamento via Pix:</strong> o valor é devolvido para a mesma conta bancária de origem
            utilizada no pagamento.
          </li>
          <li>
            <strong>Pagamento via Cartão de crédito:</strong> o estorno é comunicado à administradora do
            cartão, sendo o crédito lançado na fatura subsequente conforme as normas da instituição emissora.
          </li>
        </ul>
      </section>

      <section>
        <h2>7. Canais de atendimento e suporte</h2>
        <p>
          Caso tenha dúvidas sobre o andamento de um pedido de reembolso ou encontre dificuldades técnicas
          no painel, entre em contato com nossa equipe pelo e-mail [e-mail de contato a definir].
        </p>
      </section>
    </PaginaLegal>
  );
}
