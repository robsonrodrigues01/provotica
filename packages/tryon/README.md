# @provotica/tryon

Modulo de Provador Virtual (Virtual Try-On) para o catalogo Provotica.

## Principios de Privacidade e Arquitetura

1. **Execucao 100% no cliente**: Este modulo roda exclusivamente no navegador do usuario.
2. **Privacidade garantida**: Nenhum rosto, foto, video ou dado biometrico sai do aparelho do cliente. Toda a deteccao facial e sobreposicao do modelo 3D ocorrem localmente no hardware do usuario.
3. **Carregamento de modelos**: Os arquivos de armacao em formato 3D (.glb) sao baixados pelo navegador da URL publica e renderizados diretamente no canvas local.
