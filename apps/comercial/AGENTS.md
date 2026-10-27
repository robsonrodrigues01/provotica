# Provador Óptico Comercial

Landing comercial do Provótica, com um provador de demonstração próprio.
Vive em apps/comercial do monorepo provotica (o repositório antigo
provador-optico-comercial foi arquivado). O provador do produto é o de
packages/tryon; o de source/tryon serve só a esta demonstração.
O app web copia estes arquivos para apps/web/public/demo (scripts/copiar-demo.mjs).

Use somente arquivos, dependências e recursos deste repositório. Não vincule
catálogos, bancos, painéis, contas de hospedagem ou credenciais de clientes.
Não use caminhos absolutos de outros projetos nem dependências locais externas.

Usar somente os dois modelos 3D anteriores aprovados pelo usuário: Guess GU2827
052 e NEXT redondo preto. Manter suas cópias locais, com imagens e texturas.
Não substituir por armações genéricas nem gerar novos óculos.
scripts/prepare_assets.py incorpora esses arquivos, sem recriar os GLBs.
O contato comercial autorizado é +55 51 99988-4374.

Os botões Testar provador abrem provador.html. Foto, câmera e detecção facial
funcionam localmente. Preserve as licenças das bibliotecas e das fontes.

Antes de publicar alterações, execute npm run verify. Instale os pacotes da raiz
e de source/tryon com seus próprios package-lock.json. Não use node_modules de
outras pastas. Registre apenas verificações efetivamente realizadas.
