# Verificação da demonstração

Esta revisão verifica o projeto independente e os recursos entregues.
Os modelos demonstrativos são genéricos, sem texturas fotográficas de produtos.

## Verificações reproduzíveis

Execute `npm run verify` após instalar os dois conjuntos de dependências próprios.

A auditoria cobre caminhos locais, links, pacotes, configurações de infraestrutura,
padrões de credenciais, recursos incorporados e os metadados dos arquivos GLB.
Os modelos incorporados devem corresponder aos GLBs e SVGs incluídos.

Os testes verificam destinos dos botões, contato comercial, alternância das
armações, giro, preferência de movimento reduzido e alternativa ao erro 3D.
O validador oficial glTF verifica a estrutura dos dois modelos originais.

## Correção do acesso à câmera

O início da câmera distingue acesso ao dispositivo, reprodução do vídeo e
preparação do detector. Erros do navegador são reconhecidos pelo nome, inclusive
quando não são instâncias locais de DOMException. Falhas de configuração tentam
novamente com qualquer câmera de vídeo, sem solicitar áudio. Recusas de permissão
não provocam uma segunda solicitação automática.

Três testes específicos passaram: recusa sem nova solicitação, recuperação de
configuração incompatível e mensagens distintas para dispositivo, reprodução e
detector. A verificação completa passou com oito testes, TypeScript, auditoria
de isolamento e validação dos dois GLBs. O iniciador no macOS abre a prévia HTTP
em um navegador do sistema.

## Conferência no navegador em 13/10/2026

Os dois GLBs carregaram no navegador e os controles de giro, pausa e retomada
passaram com a página ativa. A troca de armação e os botões de acesso local
funcionaram. As capturas dos modelos foram inspecionadas visualmente.

O detector reconheceu o rosto na fotografia ilustrativa local (960 × 1200).
A sobreposição e a troca das duas armações funcionaram, com a opção de salvar
habilitada. O teste com vídeo sintético reconheceu o rosto e encerrou as trilhas
quando solicitado. Esses resultados não comprovam uma webcam física.

As animações pausam quando a aba fica em segundo plano; o teste de giro deve
ser executado com uma página ativa de cada vez.

## Validação pendente em câmera física

As verificações de DOM simulam eventos e não comprovam uma câmera física.
A prova virtual é ilustrativa. Não confirma medidas, ajuste, desempenho em todos
os aparelhos ou fidelidade a um produto real.

Esta entrega não inclui publicação pública, painel, banco ou métricas operacionais.
