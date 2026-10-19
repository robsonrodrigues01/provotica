# Feito: Legal (Fase 6)

## Arquivos criados e alterados

### 1. Pacote `@provotica/shared`
- `packages/shared/src/urls.ts`: implementação da função `urlSite(caminho)` com fallback para `NEXT_PUBLIC_SITE_URL`, `http://localhost:3000` em desenvolvimento ou `https://provotica.com.br` em produção; exportada no índice do pacote.
- `packages/shared/test/urls-site.test.ts`: testes unitários da função `urlSite`, cobrindo cenários com ou sem variáveis de ambiente, caminhos com ou sem barra e sanitização.

### 2. Componentes e Páginas Web (`apps/web`)
- `apps/web/components/rodape-legal.tsx`: componente de rodapé com os links para Termos de uso, Política de privacidade e Política de reembolso utilizando `urlSite`, adaptável para fundos claros e escuros, foco visível e alvo de toque acessível.
- `apps/web/app/(marketing)/_legal/pagina-legal.tsx`: componente base para renderização de páginas legais com largura máxima de leitura de 70ch, aviso visível de rascunho jurídico, link para voltar à página inicial, contraste AA e responsividade sem estouro de rolagem horizontal em 390 px.
- `apps/web/app/(marketing)/termos/page.tsx`: Termos de Uso com títulos numerados (o que é a Provótica, óticas como contratantes, responsabilidade sobre fotos e modelos 3D, modalidades de cobrança via AbacatePay com cartão automático ou Pix manual com 5 dias de aviso, atraso e tolerância de 3 dias úteis de catálogo antes do bloqueio, cancelamento ao fim do ciclo, regras de créditos de 3D e pacotes com guarda de 12 meses, link para reembolso, limites, propriedade intelectual, foro em [cidade/UF a definir] e canal de contato [e-mail de contato a definir]).
- `apps/web/app/(marketing)/privacidade/page.tsx`: Política de Privacidade em conformidade com a LGPD (dados de lojistas, dados de pagamento tratados exclusivamente pelo AbacatePay, dados anônimos de navegação agregados por dia sem IP/cookie, regra central em destaque garantindo que rostos, vídeos, fotos e pontos faciais ficam no dispositivo do visitante e nunca saem para os servidores, favoritos salvos no navegador, direitos dos titulares, retenção máxima de 400 dias para agregados, lista de suboperadores e contato do DPO [a definir]).
- `apps/web/app/(marketing)/reembolso/page.tsx`: Política de Reembolso estruturada com o texto fonte único `TEXTO_POLITICA_REEMBOLSO` de `@provotica/billing`, explicando critérios de 7 dias da primeira cobrança sem créditos consumidos, como solicitar pelo painel em Plano e cobrança, prazos de análise [prazo a definir] e método de estorno.
- `apps/web/app/(marketing)/page.tsx`: adição do rodapé legal com os 3 links na landing page.
- `apps/web/app/(painel)/cadastro/page.tsx`: inclusão do aviso de consentimento com links para os termos e a política de privacidade abaixo do botão de cadastro, além do rodapé legal ao final da página.
- `apps/web/app/(loja)/loja-site/[slug]/layout.tsx`: inclusão do bloco de rodapé legal no catálogo público preservando a estrutura existente.

### 3. Testes
- `apps/web/test/legal.http.test.ts`: suíte de testes HTTP validando as respostas 200 para `/termos`, `/privacidade` e `/reembolso`, presença do aviso de rascunho jurídico em todas as páginas, presença da frase exata da regra central sobre dados faciais na privacidade, texto exato de `TEXTO_POLITICA_REEMBOLSO`, e a presença dos 3 links na landing page, no cadastro e no catálogo público de uma loja liberada para teste.

## Como rodar os testes

1. Testes unitários do `@provotica/shared`:
```bash
npm test -w @provotica/shared test/urls-site.test.ts
```

2. Testes HTTP do app web (porta 3250 e pasta isolada):
```bash
cd apps/web && TEST_PORT=3250 NEXT_DIST_DIR=.next-test-l npx vitest run test/legal.http.test.ts
```

## Pendências

- Definição formal pelo time jurídico das marcações provisórias: foro de eleição (`[cidade/UF a definir]`), e-mail oficial de contato (`[e-mail de contato a definir]`), canal do encarregado de dados (`[a definir]`) e prazo operacional de análise de reembolsos (`[prazo a definir]`).
