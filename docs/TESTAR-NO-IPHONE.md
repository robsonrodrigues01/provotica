# Guia de Teste do Provador no iPhone

Este guia explica como abrir e testar o provador virtual da Provotica diretamente no navegador do seu iPhone (Safari ou Chrome), sem precisar configurar certificados manuais.

## 1. Requisitos no seu computador (Mac)

O servidor de desenvolvimento da Provotica deve estar rodando localmente na porta 3000.
Certifique-se de que o comando `npm run dev` ja esta ativo em um terminal.

Para criar um tunel seguro HTTPS acessivel pelo celular, recomendamos o `cloudflared` (Cloudflare Tunnel).

### Instalacao do cloudflared

Se ainda nao tem o `cloudflared` instalado, abra o Terminal e execute:

```bash
brew install cloudflared
```

## 2. Abrindo o tunel para o iPhone

Existem duas formas faceis de rodar o tunel:

### Opcao A (Recomendada): com cabecalho de host automatico

Abra uma nova janela de terminal e digite:

```bash
cloudflared tunnel --url http://localhost:3000 --http-host-header otica-demo.localhost:3000
```

### Opcao B: com variavel DEV_FORCAR_LOJA

Se preferir que qualquer endereco desconhecido caia automaticamente na loja de demonstracao, adicione a seguinte linha no seu arquivo `.env.local` na raiz do projeto:

```text
DEV_FORCAR_LOJA=otica-demo
```

Em seguida, basta rodar o tunel simples:

```bash
cloudflared tunnel --url http://localhost:3000
```

## 3. Como abrir no iPhone

1. No terminal onde o `cloudflared` esta rodando, procure por uma linha parecida com:
   `https://random-palavras-aqui.trycloudflare.com`
2. Atencao importante:
   - Esse endereco HTTPS muda toda vez que o comando do tunel e iniciado.
   - A camera do celular so funciona em conexao segura HTTPS. Nunca abra usando http comum.
3. No Safari do iPhone, digite ou cole o endereco gerado pelo tunel.
4. Voce vera a pagina da loja Otica Demo.
5. Toque no produto "Forma 01" (que possui modelo 3D cadastrado).
6. Toque no botao "Ver em voce".
7. Quando o Safari pedir permissao para acessar a camera, selecione "Permitir".

### Modo Diagnostico (?diag=1)

Para inspecionar informacoes tecnicas em tempo real (taxa de quadros, tempo de inferencia e uso de GPU ou CPU), adicione `?diag=1` ao final do link no navegador:

Exemplo:
`https://random-palavras-aqui.trycloudflare.com/p/ID_DO_PRODUTO?diag=1`

Ao abrir o provador, um painel translucido com estatisticas sera exibido na tela.

## 4. Roteiro de Teste (10 itens)

Marque cada item testado no aparelho:

- [ ] 1. Camera abre: A permissao e solicitada e o video da camera frontal aparece fluido em tela cheia.
- [ ] 2. Oculos acompanham: O oculos 3D aparece sobre o rosto e acompanha movimentos de virar a cabeca e aproximar ou afastar.
- [ ] 3. Ausencia de tremor: Ao manter o rosto parado, os oculos ficam estaveis, sem vibracao ou saltos na tela.
- [ ] 4. Ajuste de tamanho: Os botoes de menos (-) e mais (+) alteram o tamanho da armacao em passos de 5%, e o botao Restaurar volta para 115%.
- [ ] 5. Medicao de DP: Ao tocar em Medir DP, a contagem regressiva de 3 segundos aparece na tela e o resultado estimado em milimetros e exibido.
- [ ] 6. Troca de armacao: A faixa de miniaturas permite trocar de modelo instantaneamente sem reiniciar a camera.
- [ ] 7. Tirar foto: O botao Tirar foto congela a imagem do rosto com a armacao e muda para o modo foto.
- [ ] 8. Baixar foto: No modo foto, o botao Baixar faz o download da imagem final gerada.
- [ ] 9. Compartilhar: O botao Compartilhar abre o menu nativo de compartilhamento do iOS (ou baixa a foto se o recurso nao estiver disponivel).
- [ ] 10. Mensagem de camera negada: Ao negar a permissao da camera nos ajustes do Safari, o provador exibe a mensagem amigavel e a opcao de provar com foto.

## 5. O que anotar e como enviar

Ao concluir os testes ou se notar qualquer irregularidade, anote:

1. Modelo do iPhone e versao do iOS (exemplo: iPhone 14 Pro, iOS 18.1).
2. Navegador utilizado (Safari ou Chrome).
3. Quais itens da lista acima funcionaram e quais apresentaram falha.
4. Se o modo ?diag=1 foi usado, anote o FPS medio e o tempo de inferencia em milissegundos.
5. Se possivel, tire uma captura de tela do problema e envie para a equipe.
