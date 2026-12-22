# Guia de Preparação e Lançamento em Produção - Provótica

Este documento contém o passo a passo literal, pensado para quem não é desenvolvedor, com todas as instruções necessárias para configurar os serviços externos, variáveis de ambiente, domínios, rotinas de segurança e testes antes do lançamento oficial da Provótica.

Observação de governança: o deploy e a execução de comandos finais são realizados pelo orquestrador. As configurações abaixo detalham o que deve ser conferido e preenchido nos painéis de controle da Vercel, Neon, AbacatePay, Resend e do provedor de DNS.

---

## 1. Lista Completa das Variáveis de Ambiente de Produção

Todas as variáveis devem ser cadastradas no painel da Vercel em:
1. Acesse o painel da Vercel (vercel.com).
2. Clique no projeto da Provótica.
3. Clique na aba "Settings" (Configurações) no menu superior.
4. Clique em "Environment Variables" (Variáveis de Ambiente) no menu lateral esquerdo.
5. Para cada item da tabela abaixo, preencha o campo "Key" (Nome) e "Value" (Valor), marque o ambiente "Production" (Produção) e clique no botão azul "Save" (Salvar).

### Variáveis Obrigatórias de Produção

| Nome da Variável | Para que serve | Onde conseguir (passo a passo) | Obrigatória? | Exemplo seguro (sem segredo real) |
|---|---|---|---|---|
| `DATABASE_URL` | Conexão do papel dono (owner) do banco de dados PostgreSQL. Usada exclusivamente para rodar migrações e manutenções de esquema estrutural. | Console do Neon (neon.tech) > Selecione o projeto > Clique em "Connection Details" > Selecione a branch principal > Copie a URL completa com usuário dono. | Sim | `postgresql://neondb_owner:exemplo_senha@ep-xyz.us-east-2.aws.neon.tech/provotica?sslmode=require` |
| `DATABASE_URL_APP` | Conexão restrita da aplicação com o papel `provotica_app`. Este papel obedece obrigatoriamente às políticas de isolamento RLS (Row Level Security), impedindo que uma ótica veja dados de outra. | Gerada na inicialização do banco pelo orquestrador / script de migração. Fica gravada no arquivo `.env.local` na raiz. | Sim | `postgresql://provotica_app:senha_aleatoria_app@ep-xyz.us-east-2.aws.neon.tech/provotica?sslmode=require` |
| `NEON_AUTH_BASE_URL` | Endereço base do serviço de autenticação gerenciado pelo Neon Auth. | Console do Neon > Menu "Auth" > Configurações gerais > Campo "Auth Base URL". | Sim | `https://oauth.neon.tech/api/v1/auth` |
| `NEON_AUTH_COOKIE_SECRET` | Chave criptográfica usada para assinar e criptografar os cookies de sessão de login dos usuários. | Gerar uma chave aleatória de 32 bytes (64 caracteres hexadecimais ou base64) usando gerador de senhas seguras. | Sim | `c8f1e2d3b4a567890abcdef1234567890abcdef1234567890abcdef123456789` |
| `STORAGE_DRIVER` | Define o provedor de armazenamento de arquivos de fotos e modelos 3D. Em produção, deve ser obrigatoriamente `s3`. | Digitar literalmente o texto `s3`. | Sim. Sem `s3` o app recusa subir em produção. | `s3` |
| `AWS_ACCESS_KEY_ID` | Chave de identificação da conta de armazenamento S3 (AWS, Cloudflare R2 ou MinIO). | Console do provedor de armazenamento (AWS IAM / Cloudflare R2) > Credenciais de Acesso. | Sim | `AKIAIOSFODNN7EXAMPLE` |
| `AWS_SECRET_ACCESS_KEY` | Chave secreta de autenticação do armazenamento S3. | Console do provedor de armazenamento > Credenciais geradas junto com o Access Key. | Sim | `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` |
| `AWS_ENDPOINT_URL_S3` | Endereço do endpoint do serviço S3 compatível. | Painel da AWS S3 (ou Cloudflare R2). Para AWS padrão na região us-east-2 use o endpoint da região. | Sim | `https://s3.us-east-2.amazonaws.com` |
| `AWS_REGION` | Região geográfica do bucket de armazenamento. | Região escolhida na criação do bucket (ex.: us-east-2). | Sim | `us-east-2` |
| `STORAGE_BUCKET` | Nome do bucket criado para armazenar fotos e arquivos da Provótica. | Painel do S3 > Nome exato do bucket criado. | Sim | `provotica-assets` |
| `STORAGE_SIGNING_SECRET` | Chave secreta dos tokens de upload do driver de disco local. O código só a lê nesse driver, que fica proibido em produção; com `STORAGE_DRIVER=s3` ela não é usada. | Gerar chave aleatória de segurança de 32 caracteres. | Não | `assinatura_upload_provotica_segredo_2026` |
| `ABACATEPAY_API_KEY` | Chave de API de produção do gateway AbacatePay. Deve começar obrigatoriamente com `abc_prod_` apenas no dia do lançamento oficial. | Painel do AbacatePay (app.abacatepay.com) > Menu "Configurações" > "Chaves de API" > Criar chave em Modo de Produção. | Sim | `abc_prod_exemploChaveProducao123456` |
| `BILLING_PERMITIR_PRODUCAO` | Trava de segurança que autoriza o envio de cobranças reais para o AbacatePay. | Digitar literalmente o texto `sim`. | Sim | `sim` |
| `ABACATEPAY_WEBHOOK_SECRET` | Segredo compartilhado enviado na URL do webhook para validar que as notificações vieram do AbacatePay. | Gerar uma chave de texto alfanumérica segura e cadastrar no AbacatePay. | Sim | `segredo_webhook_abacate_prod_882244` |
| `ABACATEPAY_BASE_URL` | Endereço base da API v2 do AbacatePay. | Documentação oficial: `https://api.abacatepay.com/v2`. | Sim | `https://api.abacatepay.com/v2` |
| `CRON_SECRET` | Senha de proteção das rotas de rotina `/api/cron/billing` e `/api/cron/empresas`. | Gerar uma chave alfanumérica segura de pelo menos 32 caracteres. | Sim | `cron_segredo_provotica_rotina_diaria_99` |
| `WEBHOOK_SIGNING_KEY` | Chave mestra que gera os segredos `whsec_` dos webhooks das Empresas. Trocar o valor invalida o segredo de todos os endpoints já cadastrados. | Gerar uma chave aleatória de 32 bytes (`openssl rand -hex 32`). | Para a API das Empresas | `chave_mestra_webhooks_exemplo` |
| `RESEND_API_KEY` | Chave de envio de e-mails transacionais (avisos de vencimento, bloqueio e links de cobrança). | Painel do Resend (resend.com) > Menu "API Keys" > Botão "Create API Key" com permissão de envio. | Sim | `re_123456789_abcdefghijklmnopqrstuvwxyz` |
| `EMAIL_FROM` | Nome e endereço de e-mail remetente que aparece para os donos de óticas. | Domínio validado no Resend (ex.: provotica.com.br). | Sim | `Provótica <avisos@provotica.com.br>` |
| `CONTATO_EMAIL_DESTINO` | Caixa interna que recebe as mensagens de `/contato`. Sem esse valor, `EMAIL_FROM` verificado e a chave do Resend, o formulário fica desativado. Os limites por IP e por serviço são locais à instância; configure proteção ou cota global antes de abrir para grande volume. | Defina o e-mail de vendas aprovado na Vercel. Não publique chaves ou endereços de clientes. | Para ativar contato | `vendas@exemplo.com.br` |
| `APP_URL_BASE` | Endereço do painel usado no retorno do checkout de cobrança. Sem ela, em produção a cobrança não carrega (o padrão seria `http://app.localhost:3000`). | Valor fixo oficial: `https://app.provotica.com.br`. | Sim (o app recusa subir sem ela) | `https://app.provotica.com.br` |
| `NEXT_PUBLIC_SITE_URL` | Endereço web público da página inicial de apresentação (marketing). | Valor fixo oficial: `https://provotica.com.br`. | Sim | `https://provotica.com.br` |
| `NEXT_PUBLIC_APP_URL` | Endereço público do painel usado nos links do site (entrar, cadastro). Sem ela, em produção o app usa o host `*.vercel.app` provisório ou `https://app.provotica.com.br`. | Valor fixo oficial: `https://app.provotica.com.br`. | Recomendada | `https://app.provotica.com.br` |
| `NEXT_PUBLIC_DOMINIO_BASE` | Domínio base dos catálogos das lojas (`<slug>.<domínio>`). Sem ela, o catálogo usa o endereço provisório da Vercel (`/lojas/<slug>`). | Domínio próprio, sem `https://`. | Quando o domínio próprio estiver no ar | `provotica.com.br` |
| `NEXT_PUBLIC_WHATSAPP_VENDAS` | WhatsApp de vendas mostrado no site (só dígitos são usados). Sem ela, o contato não aparece. | Número aprovado pelo Robson, com DDI e DDD. | Não | `5511999999999` |
| `NEXT_PUBLIC_EMAIL_VENDAS` | E-mail de vendas mostrado no site. Sem ele, o contato não aparece. | E-mail aprovado pelo Robson. | Não | `vendas@exemplo.com.br` |
| `NEXT_PUBLIC_GOOGLE_ENABLED` | Mostra o botão "entrar com Google" na tela de login. Só vale o texto `true`. | Ative somente depois de configurar o Google no Neon Auth. | Não | `true` |
| `NEXT_PUBLIC_APPLE_ENABLED` | Mostra o botão "Entrar com Apple". | Ative após configurar o Services ID, Team ID, Key ID e a chave privada no Neon Auth da branch correspondente. | Não | `true` |
| `PREVIEW_HOST_PAINEL` | Host exato de uma prévia `*.vercel.app` que deve servir o painel (as demais prévias servem o site). Use só no ambiente Preview. | Host da prévia, sem `https://`. | Não | `provotica-git-teste.vercel.app` |
| `GERAR_3D_HABILITADO` | Ativa geração de 3D, descrição por IA e a oferta, os indicadores e a venda de créditos de 3D. Desligada por padrão em todos os ambientes. | Aceita `sim`, `1` ou `true`. Ligue depois da integração do motor real. Hoje “Gerar 3D” usa o motor falso e devolve uma caixa. | Não | Não definir no lançamento |
| `BILLING_UF` | Sigla da unidade federativa para cálculo de feriados estaduais bancários. | Valor padrão: `SP`. | Sim | `SP` |
| `BILLING_FERIADOS_EXTRAS` | Lista de datas de feriados municipais ou extras no formato AAAA-MM-DD separados por vírgula. | Vazio por padrão, preencher se necessário. | Não | `2026-11-20,2026-01-25` |

---

### Travas de produção (o app falha cedo, com mensagem dizendo qual variável falta)

O critério é `NODE_ENV=production`, o mesmo da trava do gateway simulado. Atenção: na Vercel, as **prévias (Preview) também rodam com `NODE_ENV=production`**, então valem lá também. Em `next dev` e nos testes (`NODE_ENV` diferente de `production`) nada muda.

- `APP_URL_BASE` obrigatória (retorno do checkout não pode apontar para localhost).
- `STORAGE_DRIVER=s3` obrigatório, com `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` e `STORAGE_BUCKET`. Disco local é recusado.
- `ABACATEPAY_API_KEY` obrigatória e `BILLING_GATEWAY=simulado` proibido. A chave de teste `abc_dev_` continua aceita, e as prévias dependem dela.

Por isso o ambiente Preview da Vercel também precisa dessas variáveis (use um bucket e uma chave de teste, nunca os de produção).

### Observações sobre o bucket S3

- As fotos e modelos são servidos direto pelo endereço do bucket (`<endpoint>/<bucket>/<chave>`), então o bucket precisa de **leitura pública** nos arquivos.
- O navegador envia arquivos direto ao bucket com `PUT` por URL assinada, então o bucket precisa de **CORS** liberando `PUT` (e `GET`) a partir das origens do site e do painel.

### Variáveis `NEXT_PUBLIC_*` entram no build

Todas as `NEXT_PUBLIC_*` são gravadas no código no momento do build. Mudar o valor na Vercel só vale depois de um **novo deploy** (redeploy).

### Lançamento com a geração de 3D desligada

O lojista publica uma armação com a ficha completa e as cinco fotos da captura guiada. Ele escreve a descrição no assistente. O catálogo usa as fotos frontal e lateral originais para os cadastros publicados sem GLB. A assinatura e seus meios de pagamento ficam disponíveis.

Com a flag desligada, `POST /api/billing/pack`, `POST /api/cadastro-guiado/<id>/gerar` e `POST /api/cadastro-guiado/<id>/descrever` retornam HTTP 503 com o código `gerar_3d_indisponivel` antes de autenticar, cobrar ou chamar o motor. Essas rotas leem a flag a cada requisição. Para atualizar as páginas estáticas do site, como a página inicial, `/precos`, `/lojistas` e `/como-funciona`, faça um novo build e deploy com o valor atualizado.

### Variáveis que NÃO PODEM existir em Produção

As seguintes variáveis são destinadas apenas a testes e ambiente local. Se alguma delas for encontrada no ambiente com `NODE_ENV=production`, o sistema recusa a inicialização da cobrança e emite erro para evitar simulações indevidas em contas reais:

1. `BILLING_GATEWAY=simulado`
   Motivo: O aplicativo Provótica bloqueia a execução de cobrança simulada quando `NODE_ENV=production`. Todo faturamento em produção deve passar pela API do AbacatePay.
2. `BILLING_RELOGIO_TESTE`
   Motivo: Usado para avançar o relógio em testes automatizados. Em produção, o relógio deve ser estritamente o horário real do servidor.
3. `DEV_FORCAR_LOJA`
   Motivo: Usado para redirecionar conexões de túnel de desenvolvimento para uma ótica fixa. Em produção, a ótica é sempre descoberta pelo subdomínio.
4. `STORAGE_DRIVER=local`
   Motivo: Em produção na Vercel o disco do servidor é temporário e somente leitura. Todos os arquivos devem ir obrigatoriamente para o storage S3.

---

## 2. Como Criar o Webhook no Painel do AbacatePay

O webhook permite que o AbacatePay avise a Provótica assim que um Pix for pago ou uma mensalidade no cartão for aprovada.

Passo a passo literal:
1. Abra o navegador e entre em `https://app.abacatepay.com`.
2. Certifique-se de que o seletor no topo da tela esteja em "Modo de Produção" (chave `abc_prod_`).
3. No menu lateral esquerdo, clique em "Webhooks".
4. Clique no botão azul "Criar Webhook" ou "Novo Webhook" no canto superior direito.
5. No campo "URL do Webhook", digite a URL exatamente neste formato:
   `https://app.provotica.com.br/api/webhooks/abacatepay?webhookSecret=SEU_SEGREDO_AQUI`
   Substitua `SEU_SEGREDO_AQUI` pelo valor exato que você salvou na variável `ABACATEPAY_WEBHOOK_SECRET` na Vercel.
6. Na lista de eventos, selecione os seguintes eventos essenciais:
   - `subscription.completed` (primeiro pagamento da assinatura aprovado)
   - `subscription.renewed` (renovação mensal da assinatura aprovada)
   - `subscription.payment_failed` (falha na cobrança da assinatura)
   - `subscription.cancelled` (assinatura cancelada)
   - `subscription.plan_changed` (plano alterado para o ciclo seguinte)
   - `transparent.completed` (Pix mensal avulso ou pack de créditos pago)
   - `transparent.refunded` (Pix estornado)
   - `checkout.refunded` (pagamento com estorno)
7. Clique no botão "Salvar Webhook".
8. Pronto. O painel exibirá o webhook com status ativo.

---

## 3. O Cron da Vercel (vercel.json) e a Variável CRON_SECRET

A Provótica realiza automaticamente o controle de faturamento diário:
- Verifica assinaturas que vencem nos próximos dias.
- Emite o Pix de renovação para óticas que optaram por Pix.
- Notifica donos de óticas sobre vencimento ou atraso.
- Aplica o bloqueio automático após 3 dias úteis de inadimplência bancária.
- Expira créditos adicionais após 12 meses.
- Apaga registros estatísticos anônimos com mais de 400 dias.

Como funciona na Vercel:
1. O arquivo `vercel.json` no repositório já contém a instrução agendada:
   ```json
   {
     "crons": [
       {
         "path": "/api/cron/billing",
         "schedule": "0 11 * * *"
       },
       {
         "path": "/api/cron/empresas",
         "schedule": "30 11 * * *"
       }
     ]
   }
   ```
2. Isso significa que todos os dias, às 11:00 UTC (08:00 no horário de Brasília), a infraestrutura da Vercel envia uma requisição automática para a rota `/api/cron/billing`.
3. A Vercel adiciona automaticamente no cabeçalho da requisição o token cadastrado em `CRON_SECRET`.
4. A rota verifica esse segredo. Se a requisição não tiver o segredo correto, a execução é rejeitada com erro 401 (Não Autorizado).
5. Onde conferir na Vercel:
   - No painel do projeto na Vercel, clique na aba "Cron Jobs".
   - Você verá a rota `/api/cron/billing` listada com a próxima execução programada.

### A rotina das Empresas precisa rodar a cada minuto

`/api/cron/empresas` retoma Jobs 3D parados, reenvia os webhooks que falharam (esperas de 1, 5, 25 e 125 minutos) e zera o uso mensal das contas. O `vercel.json` agenda essa rota uma vez por dia porque o plano Hobby da Vercel recusa o deploy com agenda mais frequente. Antes de abrir a API para Empresas, escolha uma opção:

- Plano Pro: troque o `schedule` da rota para `* * * * *`.
- Plano Hobby: use um agendador externo que chame `GET https://app.provotica.com.br/api/cron/empresas` a cada minuto com o cabeçalho `Authorization: Bearer <CRON_SECRET>`.

Sem isso, o primeiro envio de cada webhook continua imediato, mas uma nova tentativa só sai na próxima atividade da mesma conta ou na rotina diária.

---

## 4. Origem Confiável no Neon Auth

O Neon Auth protege a autenticação contra redirecionamentos indevidos conferindo a lista de origens autorizadas.

Como conferir e autorizar:
1. Acesse o painel do Neon em `https://console.neon.tech`.
2. Selecione o projeto da Provótica.
3. No menu lateral esquerdo, clique em "Auth".
4. Clique em "Settings" ou "Configuration" (Configurações de Autenticação).
5. No campo "Authorized Origins" (Origens Autorizadas) ou "Redirect URLs", confira se o endereço oficial está presente:
   `https://app.provotica.com.br`
6. Se não estiver cadastrado, adicione `https://app.provotica.com.br` e clique em "Save Changes" (Salvar Alterações).
7. Observação: o orquestrador já efetua o cadastro inicial; esta etapa serve para conferência visual.

---

## 5. Configuração de DNS no Dia de Apontar o Domínio

**Enquanto o domínio próprio não estiver no ar:** o site e o painel podem compartilhar o endereço público `https://provotica.vercel.app`. Sem endereços explícitos, o app usa `VERCEL_PROJECT_PRODUCTION_URL` como endereço provisório quando o valor é um host `*.vercel.app`. Se o projeto não expuser essa variável, configure `NEXT_PUBLIC_SITE_URL` e `NEXT_PUBLIC_APP_URL` com o endereço HTTPS provisório.

Antes de liberar o painel ao público, confira a origem confiável no Neon Auth e `APP_URL_BASE` (retorno de cobrança) para o mesmo endereço. O site abre em `/` e o painel em `/painel`. Na Vercel, sem `NEXT_PUBLIC_DOMINIO_BASE` e com o host provisório detectado, o catálogo usa `/lojas/<slug>` e a armação usa `/lojas/<slug>/p/<id>`. O parâmetro `?loja=` continua restrito às prévias. Teste o catálogo, o retorno do detalhe, compartilhamento e uma visita nos indicadores antes de divulgar.

No dia em que o domínio `provotica.com.br` for apontado para produção, devem ser configurados três registros de DNS no provedor onde o domínio foi registrado (por exemplo, Registro.br ou Cloudflare).

### Registros Obrigatórios no Provedor de DNS

1. Registro Apex (Domínio raiz):
   - Tipo: `A` (ou `CNAME` com CNAME Flattening na Cloudflare)
   - Nome / Host: `@` (ou em branco, representando `provotica.com.br`)
   - Valor / Destino: `76.76.21.21` (IP oficial da Vercel)
   - Finalidade: Atende a página de apresentação pública (marketing).

2. Registro do Painel:
   - Tipo: `CNAME`
   - Nome / Host: `app`
   - Valor / Destino: `cname.vercel-dns.com`
   - Finalidade: Atende o painel administrativo dos lojistas (`app.provotica.com.br`).

3. Registro Curinga para as Lojas:
   - Tipo: `CNAME`
   - Nome / Host: `*` (asterisco)
   - Valor / Destino: `cname.vercel-dns.com`
   - Finalidade: Permite que qualquer ótica acesse seu catálogo próprio em `nomedaotica.provotica.com.br` sem precisar cadastrar DNS manualmente para cada cliente.

### Decisão do Robson: Validação do Domínio Curinga na Vercel

A Vercel precisa emitir um certificado SSL que cubra todos os subdomínios (`*.provotica.com.br`). Para que a Vercel gere esse certificado para domínios curinga, existem duas opções disponíveis:

#### Opção A: Delegar os Servidores de Nomes (Nameservers) para a Vercel
- Como fazer: No painel do Registro.br, altere os servidores DNS para os informados pela Vercel (ex.: `ns1.vercel-dns.com` e `ns2.vercel-dns.com`).
- Vantagens: Configuração simples de clique único; a Vercel gerencia e renova automaticamente todos os certificados SSL para qualquer subdomínio criado sem nenhuma intervenção.
- Considerações: A zona DNS inteira do domínio passa a ser editada no painel da Vercel.

#### Opção B: Manter o DNS no provedor atual e usar registro TXT de validação
- Como fazer: Manter o DNS no Registro.br ou Cloudflare. Ao adicionar o domínio `*.provotica.com.br` na Vercel, o painel da Vercel informará um registro de verificação do tipo TXT (exemplo: `_vercel-challenge.provotica.com.br` com um valor específico). Esse registro deve ser criado na tabela DNS atual.
- Vantagens: O controle do DNS permanece onde está hoje, sem migração de servidores de nome.
- Considerações: Exige adicionar o registro TXT manualmente e aguardar a validação do certificado antes do lançamento.

Esta é uma decisão do Robson. Recomendamos a Opção A se desejar automação total ou a Opção B se preferir manter o controle centralizado do DNS.

---

## 6. Política de Segurança de Conteúdo (CSP)

Os cabeçalhos de segurança estão ativados no arquivo `next.config.ts`:
- `Strict-Transport-Security` (HSTS de 2 anos com subdomínios)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: SAMEORIGIN`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (a câmera está expressamente permitida para o catálogo e provador virtual)
- `Cross-Origin-Opener-Policy: same-origin`

A diretiva `Content-Security-Policy-Report-Only` foi entregue cobrindo todos os recursos reais da aplicação:
- Modelos 3D do provador (o visualizador `@google/model-viewer` saiu em 19/12/2026)
- Rastreamento facial MediaPipe WASM (requer `wasm-unsafe-eval`)
- Web Workers (`worker-src 'self' blob:`)
- Imagens e mídias de câmera e upload (`blob:`, `data:`, endpoints S3 e Neon)
- Fontes locais da identidade visual (`/fonts/*`)

Decisão posterior: O cabeçalho foi configurado em modo relatório (`Report-Only`) para que nenhum recurso legítimo seja bloqueado em caso de atualizações de bibliotecas de terceiros. A decisão de converter o cabeçalho para bloqueio estrito (`Content-Security-Policy` ativo) deve ser tomada pelo Robson após monitoramento dos relatórios nos primeiros dias de produção.

---

## 7. Checklist de Lançamento (Ordem Exata)

Siga rigorosamente a ordem abaixo no dia do lançamento:

1. Banco de Dados e Migrações:
   - Conectar com `DATABASE_URL` (papel dono).
   - Executar as migrações estruturais do banco de dados (`npm run migrate -w @provotica/db`).
   - Conferir se as tabelas, funções e papéis (`provotica_app`) foram criados.

2. Variáveis de Ambiente na Vercel:
   - Conferir cada uma das variáveis de produção da tabela da seção 1.
   - Garantir que as variáveis proibidas (`BILLING_GATEWAY=simulado`, etc.) não existam no ambiente Production.

3. Configuração de Domínio e DNS:
   - Cadastrar os domínios `provotica.com.br`, `app.provotica.com.br` e `*.provotica.com.br` na Vercel.
   - Adicionar os apontamentos de DNS no Registro.br / Cloudflare conforme a decisão da seção 5.
   - Aguardar a propagação e a emissão do certificado SSL verde na Vercel.

4. Homologação da Cobrança:
   - Gerar a chave de produção no AbacatePay (`abc_prod_...`).
   - Cadastrar `ABACATEPAY_API_KEY` e `BILLING_PERMITIR_PRODUCAO=sim` na Vercel.
   - Cadastrar o Webhook no painel do AbacatePay com os 8 eventos selecionados.

5. Autenticação e E-mails:
   - Verificar a origem `https://app.provotica.com.br` no Neon Auth.
   - Verificar se o domínio de e-mail está validado no Resend (registros SPF, DKIM e DMARC com status verde).

6. Deploy Oficial de Produção:
   - O orquestrador dispara o deploy final na branch principal da Vercel.

7. Teste de Fumaça Imediato (Smoke Test):
   - Acessar `https://provotica.com.br` e verificar carregamento da página inicial.
   - Acessar `https://app.provotica.com.br/cadastro` e criar uma conta de ótica de teste.
   - Fazer login no painel e cadastrar uma armação de teste com foto frontal.
   - Acessar `https://<slug-teste>.provotica.com.br` e verificar se o catálogo abre normalmente.
   - Testar o provador virtual com a câmera no celular.
   - Gerar uma cobrança de teste da mensalidade via Pix para confirmar a geração do QR Code. (A compra de pack de créditos fica desligada enquanto `GERAR_3D_HABILITADO` não estiver ligado.)

---

## 8. Checklist de Volta Atrás (Rollback)

Se for detectado qualquer problema impeditivo logo após o lançamento, execute os passos abaixo:

1. Reversão Instantânea do Deploy na Vercel:
   - Acesse o painel da Vercel > Projeto Provótica > Aba "Deployments".
   - Localize o deploy anterior que estava estável.
   - Clique no menu de três pontos (...) à direita do deploy anterior e selecione "Instant Rollback" (Reversão Instantânea).
   - A Vercel redirecionará 100% do tráfego para a versão anterior em menos de 10 segundos.

2. Proteção Financeira de Emergência:
   - Se o problema for relacionado a faturamento incorreto, entre no painel do AbacatePay > Webhooks > Edite o webhook e clique em "Desativar".
   - Isso pausa o processamento automático de eventos sem perder as notificações, pois o AbacatePay retém e reenvia por até 18 horas.

3. Preservação do Banco de Dados:
   - Nunca apague o banco de dados nem reverta migrações que contenham dados de clientes já cadastrados.
   - O isolamento RLS e as tabelas são retrocompatíveis.

4. Comunicação de Manutenção:
   - Se for necessário tirar o sistema do ar temporariamente, aponte o DNS para uma página estática de manutenção ou mantenha o aviso informativo na landing page.

---

## 9. Como Testar a Câmera no iPhone pela Prévia HTTPS sem Domínio

A Apple e os navegadores móveis (Safari no iOS) exigem obrigatoriamente conexão HTTPS com certificado válido para autorizar o acesso à câmera via WebRTC (`getUserMedia`). Como o ambiente local (`localhost`) não possui certificado SSL confiável no celular sem certificados manuais complexos, a Provótica possui um mecanismo nativo para testes em prévias da Vercel:

Passo a passo:
1. Abra o painel da Vercel no projeto da Provótica.
2. Em "Settings" > "Environment Variables", adicione a variável:
   - Nome: `PREVIEW_LOJA_PARAM`
   - Valor: `1`
   - Ambiente: Marque exclusivamente a caixa "Preview".
3. Gere um novo deploy de prévia (ou use qualquer pull request / preview deployment ativo).
4. A Vercel fornecerá uma URL HTTPS segura, por exemplo:
   `https://provotica-git-teste.vercel.app`
5. No Safari do seu iPhone, abra o endereço da prévia passando o parâmetro `?loja=<slug-da-loja>`, por exemplo:
   `https://provotica-git-teste.vercel.app/?loja=otica-sao-jose`
6. O middleware da Provótica reconhecerá o parâmetro de prévia e exibirá diretamente o catálogo da ótica sob conexão HTTPS criptografada.
7. Toque no botão "Ver em você" / "Experimentar com câmera".
8. O iOS exibirá o diálogo nativo: "Deseja permitir que provotica-git-teste.vercel.app use sua câmera?". Toque em "Permitir".
9. Aponte a câmera para o rosto e teste o provador virtual em tempo real no iPhone.
10. Proteção de produção: Esse parâmetro só funciona quando `VERCEL_ENV=preview` e `PREVIEW_LOJA_PARAM=1`. Em produção real (`VERCEL_ENV=production`), o parâmetro é completamente ignorado para garantir a integridade dos subdomínios.

### Console da empresa e provador incorporado

- Aplique as migrações 020, 022, 023 e 024 em ordem antes da atualização. A 022 adiciona o vínculo de marca às chaves e aos domínios. A 023 guarda a aparência do botão.
- Aponte `console.provotica.com.br` e `embed.provotica.com.br` para a aplicação web. Confirme o login no console e configure `APP_URL_BASE`, `RESEND_API_KEY` e `EMAIL_FROM` para convites.
- No ambiente de teste, cadastre o domínio da loja, publique o TXT indicado e verifique o domínio. Use o trecho da tela Embed com uma chave publicável da mesma marca e ambiente. Nunca inclua chaves secretas no site.
- Valide o provador por HTTPS em um dispositivo com câmera antes de ativar produção. O evento de compra mede o clique no botão. Use os registros de pagamento para confirmar vendas.
- A tela de faturamento exibe os documentos registrados em `empresa_faturas`. O cron ou o primeiro uso do mês fecha o consumo de produção com os preços cadastrados no fechamento. Preços ausentes deixam a fatura pendente para revisão. Não há débito automático.
