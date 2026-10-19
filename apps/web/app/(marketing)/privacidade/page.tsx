import React from 'react';
import type { Metadata } from 'next';
import { PaginaLegal } from '../_legal/pagina-legal';

export const metadata: Metadata = {
  title: 'Política de Privacidade | Provótica',
  description: 'Conheça como a Provótica protege seus dados e garante privacidade absoluta na prova virtual.',
};

export default function PrivacidadePage() {
  return (
    <PaginaLegal
      titulo="Política de Privacidade"
      subtitulo="Compromisso de proteção de dados e privacidade dos lojistas e visitantes"
      dataAtualizacao="Outubro de 2026"
    >
      <section>
        <h2>1. Apresentação e compromisso</h2>
        <p>
          Esta Política de Privacidade descreve as diretrizes de tratamento de dados pessoais
          pela Provótica, em total conformidade com a Lei Geral de Proteção de Dados Pessoais
          (LGPD - Lei nº 13.709/2018). Nosso compromisso é garantir a máxima transparência e
          segurança tanto para as óticas parceiras quanto para os clientes finais que navegam
          pelos catálogos digitais.
        </p>
      </section>

      <section>
        <h2>2. Dados coletados do lojista</h2>
        <p>
          Para viabilizar a criação da conta, a administração da loja e o faturamento do serviço,
          coletamos os seguintes dados do responsável pela ótica:
        </p>
        <ul>
          <li><strong>Nome completo:</strong> para identificação do titular da conta;</li>
          <li><strong>E-mail:</strong> utilizado para autenticação no painel, envio de comunicados e suporte;</li>
          <li><strong>Número de WhatsApp:</strong> utilizado para notificações operacionais e link direto no catálogo;</li>
          <li><strong>Dados da ótica:</strong> razão social, nome fantasia, endereço escolhido (slug) e configurações visuais da loja.</li>
        </ul>
      </section>

      <section>
        <h2>3. Dados de pagamento e cobrança</h2>
        <p>
          As transações financeiras (via Pix ou cartão de crédito) são processadas integralmente
          pela intermediadora de pagamentos AbacatePay.
        </p>
        <p>
          A Provótica não coleta nem armazena números de cartões de crédito, códigos de segurança (CVV)
          ou dados bancários em seus servidores. Toda a captura e validação dos dados de cartão ocorre
          em ambiente seguro e certificado fornecido pelo parceiro de pagamentos.
        </p>
      </section>

      <section>
        <h2>4. Dados de navegação e uso do catálogo</h2>
        <p>
          A Provótica adota um modelo pioneiro de análise estritamente anônima para proteger a
          privacidade dos consumidores que acessam o catálogo de cada ótica:
        </p>
        <ul>
          <li>Não coletamos nem gravamos endereços IP de visitantes;</li>
          <li>Não utilizamos cookies de rastreamento publicitário nem identificadores de sessão persistentes;</li>
          <li>Não geramos impressões digitais de dispositivos (fingerprinting);</li>
          <li>
            Registramos exclusivamente contadores agregados por dia e por loja (por exemplo: total de
            visitas no dia, modelos de óculos mais visualizados, quantidade de provas realizadas e
            buscas sem resultado), sem qualquer vínculo com a identidade da pessoa.
          </li>
        </ul>
      </section>

      <section
        style={{
          backgroundColor: 'var(--surface-subtle, #F0F2F7)',
          border: '2px solid var(--action, #002BFD)',
          borderRadius: 'var(--radius-panel, 20px)',
          padding: '24px',
          margin: '16px 0',
        }}
      >
        <h2 style={{ color: 'var(--action, #002BFD)', marginTop: 0 }}>
          5. Regra Central de Privacidade: Prova Virtual e Biometria
        </h2>
        <p style={{ fontWeight: 600, fontSize: '1.0625rem', color: 'var(--text, #11131B)' }}>
          O rosto, o vídeo, as fotos e os pontos faciais de quem usa a prova virtual ficam no
          aparelho do visitante, são processados ali e nunca são enviados nem guardados pela
          Provótica nem pela ótica; a foto escolhida para a prova por foto também não sai do aparelho.
        </p>
        <p style={{ marginBottom: 0 }}>
          Toda a tecnologia de detecção facial, mapeamento de medidas e sobreposição tridimensional das
          armações funciona inteiramente no navegador do visitante via processamento local. Nenhuma
          imagem capturada pela câmera ou arquivo de foto carregado é transmitido pela internet para
          os nossos servidores ou para terceiros.
        </p>
      </section>

      <section>
        <h2>6. Armazenamento local de favoritos</h2>
        <p>
          Caso o visitante marque armações como favoritas durante a navegação no catálogo, essa
          preferência é salva exclusivamente no navegador de seu próprio dispositivo (por meio de
          armazenamento local). Essas escolhas não são vinculadas a nenhum cadastro e não são
          enviadas aos servidores da Provótica.
        </p>
      </section>

      <section>
        <h2>7. Bases legais de tratamento (LGPD)</h2>
        <p>
          O tratamento dos dados pessoais coletados pela Provótica fundamenta-se nas seguintes bases legais:
        </p>
        <ul>
          <li>
            <strong>Execução de contrato (art. 7º, V da LGPD):</strong> para gerenciar a conta da ótica,
            permitir o acesso ao painel administrativo e viabilizar a entrega dos serviços contratados.
          </li>
          <li>
            <strong>Cumprimento de obrigação legal ou regulatória (art. 7º, II da LGPD):</strong> para
            emissão de notas fiscais e registros de transações contábeis.
          </li>
          <li>
            <strong>Legítimo interesse (art. 7º, IX da LGPD):</strong> para prevenção a fraudes e garantia
            da segurança das aplicações.
          </li>
        </ul>
      </section>

      <section>
        <h2>8. Direitos do titular de dados</h2>
        <p>
          Em consonância com o artigo 18 da LGPD, os titulares de dados pessoais possuem os direitos de:
        </p>
        <ul>
          <li>Confirmar a existência de tratamento de seus dados pessoais;</li>
          <li>Acessar os dados pessoais mantidos pela plataforma;</li>
          <li>Solicitar a correção de dados incompletos, inexatos ou desatualizados;</li>
          <li>Solicitar a anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos;</li>
          <li>Solicitar a portabilidade dos dados a outro fornecedor de serviço;</li>
          <li>Revogar consentimentos concedidos anteriormente, quando aplicável.</li>
        </ul>
      </section>

      <section>
        <h2>9. Retenção e descarte de dados</h2>
        <p>
          Os dados cadastrais das óticas parceiras permanecem armazenados durante toda a vigência da
          relação contratual e, após o cancelamento, pelo prazo legal necessário para o cumprimento de
          obrigações fiscais e regulatórias.
        </p>
        <p>
          Os registros de eventos estatísticos anônimos e agregados de navegação do catálogo são retidos
          pelo período máximo de 400 (quatrocentos) dias, sendo eliminados automaticamente após esse
          prazo por rotinas periódicas de limpeza do banco de dados.
        </p>
      </section>

      <section>
        <h2>10. Suboperadores de dados e infraestrutura</h2>
        <p>
          Para operar com estabilidade, escalabilidade e alto padrão de segurança, a Provótica utiliza
          serviços de infraestrutura em nuvem criteriosamente selecionados:
        </p>
        <ul>
          <li>
            <strong>Neon:</strong> serviço de banco de dados gerenciado em nuvem e armazenamento de
            arquivos e fotos de produtos enviados pelas óticas;
          </li>
          <li>
            <strong>Vercel:</strong> infraestrutura de hospedagem e distribuição da aplicação web;
          </li>
          <li>
            <strong>AbacatePay:</strong> plataforma de processamento de pagamentos via Pix e cartão de crédito;
          </li>
          <li>
            <strong>Resend:</strong> serviço de envio de e-mails transacionais e notificações de cobrança.
          </li>
        </ul>
      </section>

      <section>
        <h2>11. Encarregado pelo tratamento de dados (DPO) e contato</h2>
        <p>
          Para exercer seus direitos de titular, esclarecer dúvidas sobre esta Política de Privacidade
          ou encaminhar requerimentos, entre em contato com nosso Encarregado de Proteção de Dados (DPO)
          por meio do canal oficial [a definir].
        </p>
      </section>
    </PaginaLegal>
  );
}
