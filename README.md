# Provador Óptico Comercial

Landing comercial e demonstração local de prova virtual de óculos.

Repositório privado: https://github.com/robsonrodrigues01/provador-optico-comercial

## Abrir a demonstração

Abra `index.html` diretamente ou execute `python3 preview.py` nesta pasta.
No macOS, para testar a câmera, abra **Iniciar prévia.command** na pasta do
projeto. Ele serve a página em localhost e abre o Chrome, quando instalado, ou
o Safari. Permita o acesso quando solicitado pelo navegador. Se estiver bloqueado
no sistema, confira Ajustes do Sistema > Privacidade e Segurança > Câmera.
Feche outros aplicativos que estejam usando a câmera se ela não conseguir iniciar.

Os botões **Testar provador** abrem `provador.html`. O modo de foto funciona
com os recursos incluídos; o modo de câmera depende da permissão do navegador.
Para publicação pública, use HTTPS. A criação deste repositório não publica um site.

O contato comercial está em `config.js`: +55 51 99988-4374.

## Óculos 3D existentes

A demonstração usa somente **Guess GU2827 052** e **NEXT redondo preto**, os
modelos 3D anteriores escolhidos pelo usuário. As cópias locais mantêm geometria,
texturas e imagens frontais. Não são gerados novos óculos no build.
`scripts/prepare_assets.py` incorpora os arquivos existentes em dados locais
para que a página também funcione ao abrir `index.html` diretamente.
Os checksums em `assets/models/manifest.json` conferem que os GLBs permanecem
idênticos aos modelos restaurados.

A vitrine oferece giro automático, pausa, arraste e aproximação. O provador
sobrepõe uma imagem frontal demonstrativa a uma foto ou à câmera. A escala é
ilustrativa, baseada em uma distância pupilar média; não mede o ajuste físico.

## Compilar e verificar

Requisitos: Node.js 22, npm e Python 3.

```sh
npm ci --no-audit --no-fund
npm ci --prefix source/tryon --no-audit --no-fund
npm run verify
npm run package
```

Os dois conjuntos de pacotes têm versões fixadas e arquivos de trava próprios.
A compilação não usa dependências de diretórios externos. O ZIP é gerado em
`release/provador-optico-comercial.zip`, sem histórico Git ou `node_modules`.
O fluxo de integração verifica a compilação, a auditoria e os testes.

## Recursos locais e privacidade

Modelos 3D, imagens das armações, fontes, detecção facial e runtime WASM estão
incluídos neste projeto. A demonstração não precisa buscar catálogo remoto.
Foto, vídeo e pontos faciais são processados no aparelho. Não há upload,
banco, autenticação, painel administrativo ou coleta de métricas implementados.
O contato comercial abre o WhatsApp quando a pessoa escolhe esse botão.

Identidade visual, catálogo real, gestão, hospedagem e suporte de uma implantação
comercial precisam ser definidos em um escopo próprio.

## Licenças

- Outfit: `assets/FONT-LICENSE.txt`.
- Google model-viewer 4.2.0: `assets/vendor/MODEL-VIEWER-LICENSE.txt`.
- MediaPipe Tasks Vision 0.10.35: `assets/tryon/MEDIAPIPE-LICENSE.txt`.

A fotografia ilustrativa foi gerada para a landing e não mostra uma cliente real.
As reconstruções dos óculos são aproximadas por fotos, conforme os metadados dos GLBs.
As cópias locais foram preservadas por solicitação do usuário.
Consulte `VERIFICACAO.md` para os testes realizados e seus limites.
