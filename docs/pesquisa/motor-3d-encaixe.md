# Motor 3D: como é chamado hoje e o que dá para integrar

Pesquisa do ticket #13, feita em 31/10/2026. Só leitura: nada foi rodado. Fontes: `motor-3d/` e `bancada-3d/` (pastas do Robson, fora do git) e, neste repositório, `packages/motor/src/tipos.ts`, `packages/shared/src/cadastro-guiado.ts` e `docs/decisoes/cadastro-guiado.md`.

Convenção: **FATO** tem arquivo e linha. **SUPOSIÇÃO** é conclusão minha e precisa de confirmação. Caminhos sem prefixo são relativos a `/Users/robsoncoffy/Documents/Provótica/`.

## Resumo

1. O motor que está na produção do Robson hoje é a **bancada** (`bancada-3d/api_motor.py`, FastAPI na porta 8790), não o `motor-3d/`. O `motor-3d/` antigo é usado só como biblioteca de recorte.
2. Entra: 5 fotos, marca, modelo, material e três medidas em mm. Sai: GLB, 5 PNGs sem fundo, painel de conferência, checagens com veredito e (por baixo) uma descrição da IA.
3. Tempo: cerca de 2 a 3 minutos por armação (quase tudo é geração de imagem). Custo: **não encontrado** o total por armação; só o preço por imagem (US$ 0,022 a 0,047) e o número de imagens (8 no comentário, até 18 no código).
4. Já existe API HTTP com token, mas ela é **síncrona e de um óculos por vez**; para ficar assíncrona faltam fila, status por job e callback.
5. Maior risco: a medida "lente" do app não é a medida "frente" que o motor usa como escala. Também falta Blender fixo, servidor fixo (hoje é túnel temporário) e validação com fotos reais de lojistas.

---

## 1. Entradas e saídas

### Entradas (FATO)

- 5 fotos, nas vistas `frente`, `esquerda`, `direita`, `traseira`, `cima`: `bancada-3d/api_motor.py:47`.
- Campos de texto: `marca`, `modelo`, `material`, `aro`, `cor_lente`, `frente_mm`, `haste_mm`, `ponte_mm`, `ajustes` (JSON): `api_motor.py:289-302`.
- Atalho: em vez das fotos cruas, a rota `/gerar` aceita os 5 PNGs já limpos, ou um `preparo` vindo de `/preparar`: `api_motor.py:291-295, 303-304`.
- A API não exige as medidas: `frente_mm`, `haste_mm` e `ponte_mm` vêm como texto vazio por padrão (`api_motor.py:300`). Sem a frente, a escala real não é fixada: no motor antigo assume-se 140 mm (`motor-3d/README.md:30`).
- Opcional: folha A4 com marcadores ArUco na foto, para medir a escala sem digitar (`bancada-3d/CAPTURA-FOLHA.md:3`). O app ainda não usa isso; está em "Fora desta etapa" (`docs/decisoes/cadastro-guiado.md:30-32`).

### Saídas (FATO)

Resposta de `/gerar` (`api_motor.py:189-200`): `glb_url`, `painel_url`, `conferencia_url`, `ver_url`, `veredito` (`aprovado`, `revisar` ou `reprovado`), lista de `falhas`, `checagens`, `ajustes`, `tipo_aro`, `logos`, `placas`, `captura_folha`, `mb` e `segundos`.

Resposta de `/preparar` (`api_motor.py:249-259`): `pngs` por vista (URLs), `pecas`, `logos`, `conferencia_url`, `veredito`, `falhas`, `chamadas` (quantas imagens foram geradas).

Arquivos publicados por job: só `oculos.glb`, `painel.jpg`, `conferencia.jpg`, `checagens.json`, `captura-folha.json` (`api_motor.py:49-50`).

### Como isso casa com `tipos.ts`

| Interface do app (`packages/motor/src/tipos.ts`) | O que o motor tem | Situação |
|---|---|---|
| `EntradaMotor.fotos` (5 `Buffer`) | 5 uploads multipart | Casa. Nomes de vista diferem (FATO): app usa `lateral_esquerda`, `lateral_direita`, `tras` (`packages/shared/src/cadastro-guiado.ts:4`); motor usa `esquerda`, `direita`, `traseira` (`api_motor.py:47`). É só traduzir. |
| `EntradaMotor.ficha` (`frenteMm`, `ponteMm`, `hasteMm`, `material`...) | `frente_mm`, `ponte_mm`, `haste_mm`, `material` | Casa nos nomes, **não no significado** (ver pergunta 5, item 1). |
| `SaidaMotor.glb` (`Buffer`) | `oculos.glb` por URL | Casa: o app baixa a URL. |
| `SaidaMotor.tratadas` (5 `Buffer`) | `png/<vista>.png`, 5 PNGs sem fundo, por URL, na rota `/preparar` (`api_motor.py:252`) | Casa, com a ressalva de que as "tratadas" são geradas por IA (imagem), e não recortes das fotos. |
| `DescritorIA` (`corArmacao`, `corLente`, `descricao`) | `descritor.json` rico: cores em hexadecimal por parte, lente por faixa de transparência, logo, aro, acabamento (ex.: `bancada-3d/entregas-codex/michael-kors-18963h/descritor.json`) | **Não sai pela API.** O arquivo é copiado para a pasta do job (`api_motor.py:339-340`), mas não está na lista de arquivos públicos (`api_motor.py:49-50`) nem na resposta (`api_motor.py:189-200`). |
| `Motor.descrever()` (não gasta crédito) | Só roda por dentro de `/preparar` (`bancada-3d/fluxos/imagens.py:378-392`), junto com a geração de imagens | **Não existe rota própria.** |

---

## 2. Onde e como roda

### Comando (FATO)

- API: `~/.venvs/motor3d/bin/python -I api_motor.py`, escuta em `127.0.0.1:8790` (`api_motor.py:4, 440`).
- Túnel público: `cloudflared tunnel --url http://127.0.0.1:8790`, endereço temporário que muda quando reinicia (`api_motor.py:5`; `bancada-3d/CONTEXTO-CODEX.md:32`).
- Linha de comando equivalente: `gerar.py "<pasta da entrega>"` (`bancada-3d/README.md:3-6`).
- Autenticação: `Authorization: Bearer <token>`, token em `bancada-3d/api/.env` (`api_motor.py:7-8, 53-67, 106-108`).

### Ambiente (FATO)

- Python num venv fixo em `~/.venvs/motor3d` (existe hoje na máquina do Robson). Dependências do `motor-3d`: `numpy`, `Pillow`, `opencv-python-headless`, `scipy`, `triangle`, `cma` (`motor-3d/requirements.txt:1-6`). A bancada usa também `fastapi` e `uvicorn` (`api_motor.py:34, 439`), que **não estão em nenhum `requirements.txt`**.
- Node em `~/.local/bin`, para o triangulador (`api_motor.py:40`; `bancada-3d/README.md:11`).
- Blender, usado para os renders do painel: procurado em `BLENDER_BIN`, `/Applications/Blender.app` ou numa cópia dentro de `~/Documents/Codex/...` (`bancada-3d/fluxos/c_pecas.py:29-36`). `bancada-3d/CONTEXTO-CODEX.md:70` dizia que o Blender tinha sumido do `/Applications`; hoje o `Blender.app` está lá.
- Fonte `/System/Library/Fonts/Supplemental/Arial.ttf` no painel (`api_motor.py:151`): só existe em Mac.
- **GPU: não usa.** Procurei `cuda`, `torch` e `gpu` no código e na documentação e não achei nada. O cálculo é numpy, OpenCV, scipy e CMA-ES em CPU (FATO: `motor-3d/requirements.txt`, `motor-3d/README.md:46-71`). A única menção a "Modal" é uma regra de gasto em `bancada-3d/CONTEXTO-CODEX.md:64`, não código.

### IA de visão (FATO)

Há dois usos de IA, os dois por API de terceiros paga (não é o motor 3D, é o pré-processamento):

- **Imagem:** modelo `gpt-image-2.5-sunburst`, a escolha de provedor fica em `IMG_PROVEDOR` (`apimodels`, `reapi` ou `openrouter`); hoje está `apimodels` segundo `bancada-3d/CONTEXTO-CODEX.md:34` (`bancada-3d/fluxos/imagens.py:8-23`). Faz o fundo transparente, remove reflexos e etiquetas, gera peças isoladas (frente sem hastes, cada haste), mapas, closes e o logo.
- **Descritor por visão:** modelo `gemini-3.8-flash` pelo `api.apimodels.app` (`bancada-3d/fluxos/v_descrever.py:22-24`). Lê as 5 fotos e devolve o JSON da descrição.
- Chaves ficam em `bancada-3d/api/.env` (nomes: `MOTOR_TOKEN`, `OPENROUTER_API_KEY`, `IMG_PROVEDOR`, `REAPI_API_KEY`, `APIMODELS_API_KEY`). Não li nem copiei os valores.

**SUPOSIÇÃO:** como o cálculo é só CPU e o resto é chamada de API, qualquer servidor Linux comum serve, desde que tenha Python, Node e Blender. Não testei isso; o código tem dependências de Mac (a fonte do item acima e o caminho `/Applications`).

### Quem é quem (FATO, para evitar confusão)

- `motor-3d/` (antigo): etapa 1 gera PNGs (OpenRouter), etapa 2 e `etapa3d` montam o GLB por ajuste de câmera (CMA-ES). O `README` ainda o chama de "ponto de entrada para o produto" (`motor-3d/README.md:26`).
- `bancada-3d/` (atual): a API, o "fluxo D" que monta o GLB com o código do Codex e as medidas automáticas (`bancada-3d/gerar.py:13-19`; `bancada-3d/README.md:3-12, 48-53`). Importa `src.recorte` e `src.vistas` do `motor-3d` (`gerar.py:34-35`), então as duas pastas dependem uma da outra.
- `bancada-3d/CONTEXTO-CODEX.md:63` diz "Não mexer em `motor-3d/`: outra sessão é dona dessa parte."

---

## 3. Tempo e custo por armação

### Tempo (FATO)

| O que | Tempo | Onde achei |
|---|---|---|
| `/gerar` completo, com fotos cruas (imagens + GLB) | 2 a 3 min | comentário em `api_motor.py:73-74` |
| Só montar o GLB (fluxo D), 18 armações já geradas | 11 a 22 s | `bancada-3d/saidas/*/relatorio.json` (campo `segundos`, ex.: `.../kipling-kp-4069-j248/relatorio.json:85`, `.../john-john-jn-0007/relatorio.json:88`) |
| Cada imagem de IA | cerca de 22 a 27 s | `motor-3d/saida/lacoste/etapa1/relatorio.json:22, 65, 108` e outros |
| Motor antigo `etapa3d` | 10 a 11 s, e um caso de 372 s | `motor-3d/saida/lacoste/etapa3d/relatorio.json:88`, `.../john-john/etapa3d/relatorio.json:87`, `.../lacoste-l1212/etapa3d/relatorio.json:87` |
| Fluxo A antigo | cerca de 15 min | `bancada-3d/README.md:31` |
| Limite de tempo da etapa 2 antiga | 90 s | `motor-3d/src/rodar.py:16` |

**SUPOSIÇÃO:** as imagens rodam em 3 ou 4 blocos em paralelo (5 vistas; correções; peças, mapas, closes e logo: `imagens.py:410, 438, 514`), então 2 a 3 minutos é coerente com 25 s por bloco mais o descritor. Não vi um relatório de `/gerar` completo que prove isso.

### Custo (parcialmente encontrado)

- **Total por armação: não encontrado.** Nenhum relatório de `/gerar` ou `/preparar` grava custo; só os relatórios do `motor-3d` antigo gravam `custo_usd` por imagem.
- Preço por imagem, FATO: US$ 0,040 no apimodels (2K, `high`), US$ 0,022 no reAPI (`imagens.py:11-16`); no OpenRouter medido, US$ 0,0472 por imagem (`motor-3d/saida/lacoste/etapa1/relatorio.json:20` e seguintes; 5 imagens somam cerca de US$ 0,236).
- Número de imagens por armação, FATO e **divergente**: o comentário diz 8 (`imagens.py:6`), mas o código também gera até 2 correções, 4 mapas, 3 closes e 1 logo (`imagens.py:420, 93, 98-106, 497-512, 521`). O teto é cerca de 5 + 2 + 3 + 4 + 3 + 1 = 18 imagens.
- **SUPOSIÇÃO (conta minha, não medida):** a US$ 0,040, de 8 a 18 imagens dá entre US$ 0,32 e US$ 0,72 por armação (R$ 1,80 a R$ 4,00 a um dólar de R$ 5,50, câmbio que eu assumi), fora a chamada do descritor, de custo **não encontrado**. Cada nova tentativa do lojista paga tudo de novo. Isso precisa ser confrontado com o crédito de 1 unidade por armação (`docs/decisoes/cadastro-guiado.md:17-19`) e com `docs/decisoes/planos.md`.
- O código reenvia cada imagem 1 vez se falhar (`imagens.py:214-222`), então falha também custa.

---

## 4. Dá para chamar como serviço?

### O que já existe (FATO)

- API HTTP com autenticação por token (`api_motor.py:106-108`), rotas `/preparar`, `/gerar`, `/refazer`, `/corrigir`, `/saude`, `/arquivos/...`, `/ver/<job>` (`api_motor.py:1-21`).
- Cada geração tem um `job` aleatório e os resultados ficam em disco (`api_motor.py:317-321, 394-401`).
- Um script de linha de comando com saída JSON: `gerar.py --json` (`gerar.py:6-7`).
- Hoje é chamado por um fluxo no Dify Cloud, pelo túnel (`bancada-3d/CONTEXTO-CODEX.md:36-46`; `bancada-3d/dify/`).
- Resultado dos 18 jobs guardados que têm checagens: 15 `aprovado` e 3 `revisar`, nenhum `reprovado` (FATO, contagem dos arquivos `bancada-3d/api/jobs/*/checagens.json`). A amostra é de armações escolhidas pelo Robson, não de lojistas.

### Por que ainda não é assíncrono (FATO)

- A requisição fica aberta até o fim. O túnel corta resposta que não começa em 100 s, então um middleware responde 200 na hora e manda um espaço a cada 20 s (`api_motor.py:71-103`). É um remendo para o túnel, e o app precisaria segurar uma requisição de 2 a 3 minutos, o que não serve em função serverless.
- Uma geração por vez, travada por um `threading.Lock` (`api_motor.py:48, 178`), porque "o fluxo D e o Blender usam pastas fixas da bancada". Dois lojistas ao mesmo tempo ficam em fila escondida dentro de requisições abertas.
- Não há rota para consultar status de um job em andamento. O `job` só existe no fim (`api_motor.py:317`, gerado no meio da rota; a resposta só volta ao terminar).
- Os arquivos de trabalho são pastas fixas em `bancada-3d/armacoes/<slug>/` (`api_motor.py:319-321`) e `api/jobs`, sem limpeza (`api/jobs` tem 24 pastas hoje).
- O estado do job (o que o app chama de `gerando`) não vem de lugar nenhum: o app teria de guardar o `job` por conta própria.

### O que falta, na ordem em que eu faria (SUPOSIÇÃO)

Isto é um desenho, não código do app. O Robson decide.

1. **Rota que aceita o trabalho e responde na hora** com um `job`, e uma rota `GET /jobs/<job>` com `estado` (`na fila`, `gerando`, `pronto`, `falhou`), `devolver_credito` e as URLs. O motor antigo já tem esse vocabulário de falha (`motor-3d/README.md:73-79`, `devolver_credito = true`).
2. **Fila** de verdade (nem que seja um processo único consumindo uma lista em disco), no lugar do `Lock` dentro da requisição.
3. **Aviso ao terminar** (callback para o app) ou o app consulta (polling); o app já tem a tela de status (`docs/decisoes/cadastro-guiado.md:26`).
4. **Rota `descrever`** separada, sem gerar imagens, e devolvendo o descritor no formato de `DescritorIA`.
5. **Servidor fixo** no lugar do túnel temporário (já é pendência do próprio Robson: `CONTEXTO-CODEX.md:59`).
6. **Entrada por link assinado** e não por upload, e saída em armazenamento do app, em vez de pasta local.

---

## 5. Pontos frágeis ou incompletos

Ordenados por risco para a produção.

1. **Medida "lente" contra medida "frente" (FATO nos dois lados, conclusão minha).** O app pede `frenteMm` com o rótulo "A largura da lente", limites 30 a 70 mm, lida do formato "52□18 140" (`packages/shared/src/cadastro-guiado.ts:44, 51-54, 70`). O motor usa `frente_mm` como a **largura total da frente** para fixar a escala (`motor-3d/README.md:65`), e confere o resultado em até 5% (`bancada-3d/fluxos/d_checar.py:134-136`); a frente costuma andar na casa de 130 a 150 mm (exemplos em `motor-3d/README.md:48`: `--frente 147`). Mandar 52 como frente daria um óculos na escala errada, e a checagem de largura reprovaria como "revisar". **SUPOSIÇÃO:** é um erro de mapeamento e não do motor; falta alguém decidir se o app converte (lente × 2 + ponte, aproximadamente) ou pede a frente.
2. **Sem validação com fotos de lojistas.** A folha A4 "falta validar com a folha impressa e cinco fotos de um óculos real" (`bancada-3d/CAPTURA-FOLHA.md:33`), e a escala depende da impressão correta (`CAPTURA-FOLHA.md:25`). As armações testadas são de lote do Robson e do Codex.
3. **Depende de dois serviços de IA pagos e de terceiros**, com chave em arquivo `.env` local. Se o provedor de imagem muda de preço ou de modelo, o custo muda. As falhas deles aparecem como `a imagem veio sem transparência` (`imagens.py:225-236`). O `CONTEXTO-CODEX.md:34` já avisa que o OpenRouter está quase sem crédito.
4. **Etapa de imagens baixa fotos por link público** quando o provedor é `apimodels` ou `reapi`; por isso as fotos do lojista ficam públicas, sem token, em `/preparos/<id>/originais/` (`api_motor.py:207-209, 224-225, 404-416`). Fotos de produto de loja talvez não sejam sensíveis, mas é uma decisão a registrar. O `preparo` é um código aleatório de 16 caracteres, o que ajuda (`api_motor.py:215`).
5. **Montagem não mede tudo.** Os próprios limites do motor, FATO: a ponte é descontada em 2 mm "calibrado em só 2 armações" (`motor-3d/README.md:68`); a vista de cima é pouco confiável (`bancada-3d/agente/README.md:47-48`); metal fino, folhas dobradas e redesenho forte da IA "podem exigir nova captura" (`CAPTURA-FOLHA.md:27`); não modela almofadas do nariz nem dobradiças separadas (`motor-3d/README.md:85`).
6. **A régua é frouxa e a aparência não é medida.** Limiares de aprovação: forma 0,93, ponte ± 3 mm, haste ± 8% (`d_checar.py:127, 139, 149`); o critério de "aparência" está como "n/m" (não medido) (`bancada-3d/README.md:43`; `bancada-3d/notas/tabela.md`, coluna Aparência). O Robson escolheu critérios "frouxos" em 21/10 (`bancada-3d/criterios.json:2`).
7. **Pendências abertas do próprio Robson/Codex** (`CONTEXTO-CODEX.md:53-60`): testar metal fino, sem aro e meio-aro; lentes saem opacas no PNG; frestinha rosada entre a lente e o aro; reflexo listrado nas hastes; falta a placa âmbar na raiz da haste do Longchamp; a haste do Cavalera saiu 18 mm curta; mapas e ficha de peças ainda não são gerados.
8. **Reprodutibilidade fraca.** As duas pastas estão fora do git (`.gitignore:26-27`); não há `requirements` com `fastapi`; testes só existem no `motor-3d` antigo (`motor-3d/testes/`), e nenhum teste da API ou do fluxo D; uma rodada de montagem pode falhar com `check=True` do Blender sem limite de tempo (`bancada-3d/fluxos/d_codex.py:721-722`; `c_pecas.py:788-792`). Há também um arquivo solto de 26 KB chamado `--slug` na raiz da bancada (parece saída de comando redirecionada por engano).
9. **O comentário em `imagens.py:6` ("8 imagens") não bate com o código** (até 18), o que esconde o custo real.

---

## O que o Robson precisa decidir

1. **Qual medida o lojista digita:** a largura da lente (como o app pede hoje) ou a largura da frente (como o motor usa). Se for a lente, quem converte e como.
2. **Qual é "o motor" do produto:** a bancada com o fluxo D (o que roda hoje) ou o `motor-3d` antigo. E se vale juntar as duas pastas, hoje interdependentes.
3. **Teto de custo por armação** e quanto de tentativa extra o crédito cobre. Para isso falta medir um `/gerar` completo (custo e tempo reais). Pode medir com a conta dele; eu não rodei nada por causa da regra de gasto.
4. **Quais etapas de imagem ficam** (correções, mapas, closes, logo): cada uma custa e a conta cresce de 8 para 18 imagens.
5. **Onde o motor roda em produção:** o Mac dele, um servidor fixo próprio (precisa de Python, Node e Blender, e remover a dependência da fonte do Mac) ou outro lugar. Isso define a fila e o armazenamento.
6. **O desenho assíncrono:** aceitar o trabalho e consultar status, aviso por callback, ou os dois; e se a fila fica no motor ou no app.
7. **O que fazer com as fotos públicas do preparo** (pergunta 5, item 4).
8. **Quem fica com a rota `descrever` sem crédito** (o descritor existe, mas está preso dentro do `/preparar`) e se o texto "descrição" do lojista vem do `resumo_para_imagem` ou de outra regra.
9. **Quando validar com lojistas reais** (óculos de metal fino, sem aro, meio-aro e a folha A4 impressa), antes de abrir o cadastro guiado para o público.
