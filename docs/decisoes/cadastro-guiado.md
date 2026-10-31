# Cadastro guiado de armação

Decidido em 28/10/2026, com o Robson. O lojista cadastra uma armação por vez, pelo celular, e a Provótica entrega o GLB e as fotos tratadas.

## O que o lojista informa

- 5 fotos, na ordem da câmera guiada: frente, lateral esquerda, lateral direita, trás e de cima.
- Marca, modelo, material, e as três medidas em milímetros (lente, ponte e haste), que são obrigatórias.
- Preço (opcional).

Cor da armação, cor da lente, padrão e descrição **não** são digitados: a IA descreve a partir das fotos e o lojista só revisa o texto.

## Fluxo e estados

`rascunho` → `fotos_ok` → `gerando` → `pronta` → `publicada`, mais `refazer_foto` quando o motor reprova uma foto.

- Só `publicada` aparece no catálogo da loja. Os produtos do cadastro antigo ficam `publicada`.
- Gerar o 3D gasta 1 crédito (boas-vindas primeiro). Qualquer falha devolve o crédito. A chave de débito é `gerar3d:<produto>:<tentativa>`, então repetir a chamada não cobra duas vezes.
- A descrição da IA não gasta crédito e não muda o estado.
- As fotos do catálogo são as **tratadas** pelo motor, não renders do GLB.

## Motor

A interface fica em `packages/motor` (`descrever` e `gerar`). Hoje só existe o `MotorFalso`, que devolve uma caixa como GLB, as fotos originais como "tratadas" e uma descrição simples. O motor 3D próprio entra na mesma interface, escolhido em `apps/web/lib/cadastro-guiado.ts` (`obterMotor`).

O motor falso responde na hora; o real será assíncrono. O estado `gerando` e a consulta de status da tela já existem para isso.

## Fora desta etapa

- Visualizador 3D na tela da armação pronta (hoje há o download do GLB e a página do produto na loja).
- Ler as medidas a partir de uma foto da haste.
- Folha de captura impressa com marcadores, e o botão "Catálogo no seu rosto".
- QR code para continuar no celular quando o cadastro começa no computador.
