import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { urlSite } from '@provotica/shared';
import { PaginaLegal } from '../_legal/pagina-legal';

export const metadata: Metadata = {
  title: 'Termos de Uso',
  description: 'Termos e condições gerais de contratação e uso da plataforma Provótica.',
};

export default function TermosPage() {
  const gerar3d = gerar3dHabilitado();
  return (
    <PaginaLegal
      titulo="Termos de Uso"
      subtitulo="Condições gerais de contratação e uso da plataforma Provótica"
      dataAtualizacao="Outubro de 2026"
    >
      <section>
        <h2>1. O que é a Provótica</h2>
        <p>
          A Provótica é uma plataforma de software como serviço (SaaS) desenvolvida para o
          segmento óptico. O serviço permite que óticas criem e gerenciem seus próprios
          catálogos digitais de armações e óculos em endereços dedicados na internet,
          com ferramentas integradas de provador virtual em três dimensões (3D) e prova por
          fotografia.
        </p>
      </section>

      <section>
        <h2>2. Quem pode contratar</h2>
        <p>
          A contratação da plataforma é destinada exclusivamente a pessoas jurídicas ou
          empresários individuais que operem no comércio varejista ou atacadista de artigos
          ópticos (óticas). Ao realizar o cadastro, o contratante declara possuir capacidade
          legal e poderes de representação para assumir as obrigações destes termos.
        </p>
      </section>

      <section>
        <h2>3. Conta e responsabilidade pelo conteúdo</h2>
        <p>
          O lojista é responsável por manter a confidencialidade de suas credenciais de
          acesso (e-mail e senha) e por todas as operações realizadas em seu painel.
        </p>
        <p>
          A ótica é a única e exclusiva responsável por todas as informações, fotografias,
          modelos 3D, especificações e preços cadastrados em seu catálogo. O lojista garante
          que detém as licenças, autorizações de uso de imagem e direitos autorais ou de
          marca necessários sobre todas as armações e mídias enviadas para a plataforma,
          isentando a Provótica de qualquer questionamento de terceiros.
        </p>
      </section>

      <section>
        <h2>4. Planos e cobrança</h2>
        <p>
          A Provótica oferece planos mensais de assinatura com limites de armações cadastradas
          {gerar3d ? ' e franquias de créditos para geração de modelos 3D.' : '.'}
        </p>
        <p>
          Os pagamentos são processados por meio da instituição parceira AbacatePay, nas modalidades:
        </p>
        <ul>
          <li>
            <strong>Cartão de crédito:</strong> modalidade com renovação automática mensal
            no mesmo dia do ciclo de contratação.
          </li>
          <li>
            <strong>Pix:</strong> modalidade sem renovação automática. A plataforma gera
            uma cobrança avulsa mensal 5 dias corridos antes do vencimento e encaminha o aviso
            de pagamento por e-mail para a ótica.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Atraso e bloqueio</h2>
        <p>
          Caso o pagamento da mensalidade não seja confirmado até o vencimento (seja por
          vencimento do Pix sem liquidação ou por recusa definitiva do cartão de crédito):
        </p>
        <ul>
          <li>
            O acesso ao painel de administração da ótica é bloqueado imediatamente, ficando
            acessível apenas a tela de Plano e cobrança para regularização do débito.
          </li>
          <li>
            O catálogo público da ótica permanece visível na internet pelo período de tolerância
            de 3 (três) dias úteis após a data do atraso.
          </li>
          <li>
            Findo o prazo de 3 dias úteis sem confirmação de pagamento, o catálogo é retirado
            do ar e os visitantes passam a visualizar uma página informativa de loja indisponível.
          </li>
        </ul>
        <p>
          A confirmação do pagamento pelo intermediador financeiro restabelece de forma automática
          o acesso completo ao painel e a exibição do catálogo público.
        </p>
      </section>

      <section>
        <h2>6. Cancelamento</h2>
        <p>
          O cancelamento da assinatura pode ser solicitado a qualquer momento diretamente pelo
          painel de controle. Ao solicitar o cancelamento, a assinatura permanece válida até o
          término do ciclo mensal já quitado (período corrente), sem cobrança de multas rescisórias.
        </p>
        <p>
          Durante esse intervalo, a ótica pode reverter o pedido de cancelamento e manter seu
          plano ativo. Ao término do período vigente, o catálogo é desativado e o acesso ao painel
          é encerrado.
        </p>
      </section>

      {gerar3d && (
        <section>
          <h2>7. Créditos de 3D</h2>
          <p>
            A geração de modelos 3D a partir de armações ópticas utiliza créditos da plataforma:
          </p>
          <ul>
            <li>
              <strong>Créditos inclusos no plano:</strong> disponibilizados uma única vez na
              confirmação da primeira cobrança paga da assinatura. São válidos enquanto o plano
              permanecer ativo e são cancelados caso o plano seja encerrado.
            </li>
            <li>
              <strong>Créditos avulsos (packs):</strong> pacotes adquiridos separadamente. Não
              possuem data de validade com a assinatura ativa. Caso a conta seja cancelada, os
              créditos de pack restantes são guardados por até 12 (doze) meses contados do
              cancelamento, podendo ser reaproveitados em eventual reativação.
            </li>
            <li>
              <strong>Ordem de consumo:</strong> o sistema consome primeiramente os créditos inclusos
              no plano e, apenas após o esgotamento destes, utiliza os créditos de pacotes avulsos.
            </li>
            <li>
              <strong>Devolução por falha técnica:</strong> se ocorrer uma falha técnica comprovada no
              processamento do modelo 3D detectada pelos sistemas da Provótica, o crédito consumido
              é estornado de forma automática para o mesmo saldo de origem.
            </li>
          </ul>
        </section>
      )}

      <section>
        <h2>8. Reembolso</h2>
        <p>
          O contratante poderá solicitar o reembolso integral dos valores pagos em até 7 (sete)
          dias corridos após a primeira cobrança{gerar3d
            ? ', desde que nenhum crédito de 3D tenha sido utilizado na plataforma.'
            : ', conforme os critérios de elegibilidade.'}
        </p>
        <p>
          Para consultar o procedimento de solicitação e as regras detalhadas, acesse nossa{' '}
          <a href={urlSite('/reembolso')}>Política de Reembolso</a>.
        </p>
      </section>

      <section>
        <h2>9. Disponibilidade e limites de uso</h2>
        <p>
          A Provótica emprega seus melhores esforços para garantir a disponibilidade ininterrupta
          da plataforma, ressalvadas paradas programadas para manutenção, falhas na infraestrutura de
          telecomunicações ou eventos de força maior.
        </p>
        <p>
          A utilização da plataforma deve respeitar os limites operacionais do plano contratado,
          incluindo a quantidade máxima de armações ativas e franquias de processamento.
        </p>
      </section>

      <section>
        <h2>10. Propriedade intelectual</h2>
        <p>
          A marca Provótica, o logotipo, o código-fonte, a arquitetura de software, o motor de
          renderização, os modelos visuais e a documentação técnica são de titularidade exclusiva
          da Provótica. É vedada a reprodução, engenharia reversa ou cessão desautorizada de qualquer
          componente da plataforma.
        </p>
        <p>
          Os dados comerciais, catálogos, marcas das armações e fotografias enviadas pelo lojista
          permanecem sob propriedade exclusiva da ótica contratante.
        </p>
      </section>

      <section>
        <h2>11. Encerramento e suspensão de conta</h2>
        <p>
          A Provótica reserva-se o direito de suspender ou rescindir o acesso de qualquer ótica
          em casos de violação manifesta destes termos, envio de conteúdo ilícito, prática de
          fraude comercial ou tentativa de comprometer a segurança da infraestrutura.
        </p>
      </section>

      <section>
        <h2>12. Lei aplicável e foro</h2>
        <p>
          Estes Termos de Uso são regidos pelas leis da República Federativa do Brasil. Para dirimir
          quaisquer controvérsias decorrentes deste contrato, as partes elegem o foro da Comarca
          de [cidade/UF a definir], com renúncia expressa a qualquer outro, por mais privilegiado
          que seja.
        </p>
      </section>

      <section>
        <h2>13. Contato e atendimento</h2>
        <p>
          Em caso de dúvidas sobre estes termos ou para solicitações de suporte contratual, entre
          em contato pelo e-mail [e-mail de contato a definir].
        </p>
      </section>
    </PaginaLegal>
  );
}
