# Mercado de prova virtual e 3D de óculos: como cobram e entregam

Pesquisa do ticket #14. Data da coleta: 31/10/2026. Só fontes públicas e oficiais (páginas de preço, lojas de apps, páginas dos próprios fornecedores). Serve **apenas como referência de preço**. Não é recomendação de usar serviço de terceiros: o motor 3D da Provótica é proprietário e continua sendo o único que gera o 3D.

## Resumo

1. Quase todos cobram **mensalidade por faixa**, limitada por número de produtos/SKUs ou de visitantes/provas por mês. Cobrar por armação gerada é raro e vem como item à parte.
2. Nas lojas de apps (Shopify), os preços públicos vão de US$29,99 a US$1.299 por mês. Os apps para ótica pequena ficam em US$30 a US$250 por mês.
3. API, SDK próprio e contrato empresarial têm **preço não público** em todos os fornecedores pesquisados (Fittingbox, Perfect Corp, Banuba, Camweara).
4. Valor público por 3D de armação: Fittingbox, de €9 a €250 por armação conforme a qualidade; Camweara, US$2 por modelo. O 3D por IA a partir de fotos sai em menos de 1 minuto (Fittingbox); o 3D com armação física leva cerca de 3 semanas.
5. Sandbox: só a Perfect Corp (API Playground) e a Banuba (lojas de desenvolvimento grátis) mostram algo parecido. Não achei sandbox de API de 3D de armação em nenhum.

## Tabela comparativa

Moeda como publicada pelo fornecedor. "NP" = preço não público.

| Fornecedor / produto | Cobrança | Faixas públicas | Incluso | Integração | Prazo do 3D | Teste / sandbox |
|---|---|---|---|---|---|---|
| Fittingbox, app Shopify | Mensalidade por faixa (produtos ativos e visitantes únicos/mês) | Bronze US$59/mês (10 produtos, 500 usuários); Silver US$99 (50, 1.500); Gold US$199 (200, 3.500); anual com 17% de desconto | Prova ao vivo, 3D com lente, base de armações pronta, digitalização de armações extras | Shopify sem código | Não informado na página do app | 14 dias grátis; sandbox não mencionado |
| Fittingbox, site (Standard / Advanced) e API | Orçamento com vendedor | NP | Base com mais de 195.000 armações de 1.200+ marcas; digitalização grátis das armações de marcas grandes para assinantes da base | HTML5, "compatível com os principais CMS"; guias técnicos na documentação. A página não cita API | Ver linha seguinte | Demo gratuita com vendedor; trial não citado |
| Fittingbox, digitização 3D (por armação) | Por armação, preço varia com a qualidade | "de €9 a €250 por armação". Exportar GLB/glTF: "taxa adicional", sem valor | Básico: IA a partir de 2 fotos. Padrão: armação física enviada a estúdio (Miami ou Toulouse). Premium: ajustes manuais | Plataforma online (3D from Photo) | Básico: menos de 1 minuto. Padrão e Premium: cerca de 3 semanas após receber a armação | Dá para ver o 3D na plataforma; exportar não |
| Perfect Corp (YouCam), serviço online de óculos | Mensalidade por faixa (SKUs e usuários únicos/mês) | Entrada ¥8.000/mês (10 SKUs, 500 usuários); Essential ¥27.999 (200, 3.500); Premium ¥50.500 (400, 7.000); Enterprise NP | Prova de óculos, 6 reflexos de ambiente, suporte por e-mail. Enterprise: personalização total, gerente de sucesso dedicado, SDK móvel | Navegador; Shopify (plugin); guias para Wix e Squarespace | SKU virtual criado "com 3 imagens planas". Prazo não informado | 30 dias grátis sem cartão; demo web |
| Perfect Corp, app Shopify | Mensalidade por faixa (SKUs) | Essential US$379/mês ou US$3.948/ano (100 SKUs); Premium US$569/mês ou US$5.868/ano (300 SKUs) | Prova ao vivo e por foto, até 10 categorias de maquiagem e óculos | Shopify, "pouco código" | Não informado | 14 dias grátis |
| Perfect Corp, API (YouCam) | NP (não achei tabela oficial de preços) | NP | Chave de API e API Playground para testes | API | Não informado | API Playground para "rodar testes, validar resultados" |
| Banuba, Easy Virtual Try-On (sem código) | Mensalidade por faixa (provas por mês) | Basic US$99/mês (1.000 provas); Pro US$299 (3.500); Smart US$799 (15.000); Enterprise sob orçamento | Digitalização de produto por IA grátis em todos os planos (1 ou 2 imagens da armação) | Sem desenvolvedor | Não informado | 7 dias grátis |
| Banuba, app Shopify e Nuvemshop | Mensalidade por faixa (provas por mês) | Basic US$249/mês (2.000 provas); Pro US$799 (10.000); Smart US$1.299 (40.000). Na Nuvemshop: "a partir de US$319/mês" e 20% de desconto para lojistas da Nuvemshop | Óculos incluídos em todos os planos; produtos ilimitados | Shopify e Nuvemshop, sem código | Não informado | Lojas de desenvolvimento grátis (Shopify); 7 dias de teste (Shopify) e 14 dias (Nuvemshop) |
| Banuba, integração personalizada e Face AR SDK | Contrato anual, por provas mensais; SDK por plataformas, recursos e usuários ativos | NP | Montagem típica de 4 a 8 semanas: digitalização do catálogo, interface com a marca, mapeamento de SKUs | SDK para Android, iOS, Web, Mac, Windows e Unity | Digitalização profissional "cotada por volume de SKUs" | Formulário de teste gratuito do SDK; sem teste autoatendido na integração personalizada |
| Camweara | Assinatura anual por tamanho do catálogo, mais item avulso | Starter US$990/ano (300 produtos); Growth US$2.400/ano (3.000); Enterprise NP (10.000 produtos, mais de 200 mil visitas/mês). Óculos: US$2 por modelo | Setup grátis, modos vídeo e foto, analítica | Shopify; Magento e WordPress; API com documentação, sem detalhes na página | Não informado | Teste grátis; sandbox não mencionado |
| Virtual Try Glasses (app Shopify) | Mensalidade por faixa (produtos ativos) | Grátis (5 produtos, só 2D); Basic US$40/mês (200 produtos); Standard US$80 (400, inclui 3D); Premium US$120 (600) | 3D só do plano Standard para cima | Shopify | Não informado | Plano grátis; 3 dias de teste |
| TryOnMe Glasses (app Shopify) | Mensalidade por faixa (produtos) | Starter US$29,99/mês (100 produtos); Professional US$49,99 (250); Enterprise US$69,99 (ilimitado, marca própria) | Foto e download, análise de uso | Shopify | Não informado | 1, 7 ou 14 dias de teste conforme o plano |

## Fatos, com a fonte de cada um

**Fittingbox**
- Planos e limites do app Shopify, 14 dias grátis, sem sandbox citado: https://apps.shopify.com/glasses-virtual-try-on-by-fittingbox
- "Get Pricing" sem valores, duas soluções (Standard e Advanced), compatível com os principais CMS, base com mais de 195.000 referências, demo gratuita: https://fittingbox.com/en/get-pricing
- Digitização de €9 a €250 por armação; Básico em menos de 1 minuto, Padrão e Premium em cerca de 3 semanas; capacidade de até 5.000 armações por mês; GLB/glTF sob pedido: https://fittingbox.com/en/digital-frames/3d-digitization
- 3D from Photo: duas fotos (frente e lateral a 90°), cerca de 30 segundos por armação, só visualização, exportar com taxa adicional: https://fittingbox.com/en/digital-frames/3d-digitization/3d-from-photo

**Perfect Corp**
- Planos do serviço online (JPY), Enterprise sob contato, 30 dias grátis, fotos da prova ficam no aparelho: https://www.perfectcorp.com/business/solutions/online-service/eye-wear/plan
- SKU virtual criado com 3 imagens planas, plugin Shopify, guias Wix e Squarespace, 30 dias grátis e demo web: https://www.perfectcorp.com/business/solutions/online-service/eye-wear
- Planos Essential e Premium do app Shopify: https://apps.shopify.com/youcam-makeup-official
- API Playground para testes (a página não fala de preço nem de óculos): https://docs.perfectcorp.com/develop/api_playground

**Banuba**
- Face AR SDK sem preço fixo (plataformas, recursos, usuários ativos mensais), pedido de teste e conta com gerente: https://banuba.com/faq/banuba-sdk-pricing
- Planos Easy Virtual Try-On e app Shopify, digitização grátis por IA, integração personalizada de 4 a 8 semanas sob contrato anual: https://www.banuba.com/blog/banuba-tint-virtual-try-on-pricing-guide (blog oficial da Banuba)
- Planos do app Shopify (US$249, 799, 1.299 por mês, com limites de provas) e lojas de desenvolvimento grátis: https://apps.shopify.com/tint-virtual-try-on-by-banuba
- Nuvemshop: a partir de US$319/mês, 14 dias grátis, 20% de desconto, sem código: https://www.nuvemshop.com.br/loja-aplicativos-nuvem/banuba

**Camweara**
- Planos anuais, "Eyewear: US$2 por modelo", Enterprise sob contato: https://camweara.com/pricing
- Shopify, Magento e WordPress, API sob contato, teste grátis e demo: https://camweara.com

**Apps menores na Shopify**
- Virtual Try Glasses: https://apps.shopify.com/virtualtry
- TryOnMe Glasses: https://apps.shopify.com/tryonme-glasses-ai

**VTEX:** não achei app de prova virtual de óculos na VTEX em fontes oficiais. Na Nuvemshop, a única oferta de prova de óculos que confirmei na página oficial foi a da Banuba (acima).

## O que não deu para confirmar

- Preço de API e SDK: **preço não público** em Fittingbox, Perfect Corp, Banuba e Camweara.
- Prazo de 3D de armação: só a Fittingbox publica (menos de 1 minuto por IA; cerca de 3 semanas com armação física). Perfect Corp, Banuba, Camweara e os apps menores: **prazo não informado**.
- Preço por prova ou por visualização avulsa: nenhum fornecedor publica. As provas aparecem só como teto de cada faixa (Banuba) ou como visitantes únicos (Fittingbox, Perfect Corp).
- Sandbox de API de 3D de armação: não encontrei em nenhum.
- Valores em ienes e dólares foram mantidos como publicados, sem converter para reais.
- Não achei o GLOSSARY.md no repositório; usei os termos de docs/decisoes/planos.md.
- Páginas de preço mudam. Esta é a leitura de 31/10/2026.
- Sites comparadores e resenhas divergiram de valores oficiais (por exemplo, preços da Banuba e da Fittingbox). Foram descartados; vale só o que está nas páginas citadas acima.

## Suposições (sem fonte, para o Robson conferir)

- Suposição: a faixa por produtos ou visitantes é o jeito mais comum porque, depois que o 3D existe, servir a prova custa pouco, a mesma lógica do plano Vitrine.
- Suposição: os valores por armação nas pontas baixas (US$2 na Camweara, €9 na Fittingbox básica) indicam que a geração por IA é barata para eles. Não há dado público do custo real deles.
- Suposição: contratos de API empresarial costumam ser anuais e negociados, como a Banuba descreve para a integração personalizada.

## O que isso sugere para a decisão de preço da Provótica

1. A mensalidade da Vitrine (R$129,90, armações ilimitadas) é parecida em estrutura com os apps pequenos, que limitam produtos (100 a 600); o "ilimitado" é um diferencial. Comparar em reais exige converter moeda, o que esta pesquisa não fez.
2. O mercado cobra o 3D por armação a partir de US$2 (Camweara) e €9 (Fittingbox básico). O crédito de R$9,90 e o pacote de 100 por R$742,50 (R$7,43 cada) ficam na mesma ordem de grandeza.
3. Para empresas (API/embed), ninguém publica preço: o formato dominante é orçamento e contrato anual com teto de provas por mês. Isso sugere uma tabela própria por faixa de lojas ou de provas, sem preço por prova avulsa.
4. Quem entrega 3D em menos de 1 minuto e deixa ver o resultado antes de pagar tem argumento de venda; prazo e sandbox quase não são publicados.
5. Antes de fixar o preço da API, vale pedir orçamento a dois ou três fornecedores para ver as faixas não públicas (decisão do Robson).
