# Tarefa Tinta4 concluida

## O que fez
1. Criado o arquivo packages/shared/src/catalogo.ts implementando todas as funcoes puras e tipos do contrato da fase 3:
- normalizarTexto: converte texto para NFD, remove acentos, transforma em minusculas, aplica trim e colapsa espacos multiplos em um unico espaco.
- precoFinalCentavos: calcula o preco final em centavos com arredondamento inteiro via Math.round; respeita flag mostrarDesconto e lida com descontos entre 0% e 100%.
- rotuloPreco: retorna { tipo: 'consulte', texto: 'Consulte no WhatsApp' } quando mostrarPreco for falso ou quando o produto nao tiver preco valido (> 0); caso contrario retorna { tipo: 'preco', texto: valor formatado }, incluindo textoOriginal e desconto apenas quando mostrarDesconto for verdadeiro e desconto for maior que zero.
- filtrarCatalogo: aplica busca textual onde cada palavra pesquisada deve estar presente na combinacao de marca e nome normalizados; compara tipo, publico e marca por igualdade normalizada; aplica filtro de faixa de preco sobre o preco final exibido, ignorando o filtro caso mostrarPreco seja falso e excluindo produtos sem preco caso haja filtro de preco ativo e preco esteja visivel; mantem a ordem original dos produtos.
- opcoesDeFiltro: realiza agregacao e contagem de quantidades por tipo, publico e marca, ordenando por quantidade decrescente e desempate por nome alfabetico (pt-BR); calcula faixaPreco com min e max em centavos somente quando o preco estiver visivel e houver pelo menos um produto com preco valido.
- montarLinkWhatsApp: extrai apenas digitos do numero de telefone informado e monta o link no formato https://wa.me/<digitos>?text=<mensagem codificada>, preservando quebras de linha e caracteres especiais.
- urlProduto: monta a URL publica do produto anexando /p/<id> a URL base gerada por urlCatalogo.
- filtrosParaQuery e queryParaFiltros: implementacao simetrica de ida e volta entre o objeto de filtros e a query string, ignorando campos vazios, espacos em branco e valores numericos de preco invalidos.

2. Atualizado packages/shared/src/index.ts:
- Acrescentado export * from './catalogo' ao final do arquivo, mantendo todos os exports existentes intactos.

3. Criada a suite de testes vitest em packages/shared/test/catalogo.test.ts:
- 43 testes com 94 assercoes (acima do minimo exigido de 50).
- Cobertura completa: normalizacao com acentos e maiusculas, busca textual com termos compostos, marca contra modelo, isolamento e combinacao de filtros, comportamento de preco oculto ignorando faixa, exclusao de produtos sem preco sob filtro ativo, desconto de 0% e 100%, caso exato de arredondamento de R$ 199,99 com 15%, opcoes de filtro com ordenacao e faixa de preco, link do WhatsApp com decodificacao exata, URL de produto e ida e volta de query string.

## Como rodar os testes
Para executar os testes do pacote shared:
npm run test -w @provotica/shared

## O que ficou pendente
Nenhuma pendencia no escopo do pacote @provotica/shared. Todos os contratos estao cumpridos e 100% dos testes estao passando.
