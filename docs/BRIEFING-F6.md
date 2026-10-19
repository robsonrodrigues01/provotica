# Fase 6: abertura (contrato)

Leia antes: docs/BRIEFING.md (regras gerais), este arquivo e o seu roteiro em docs/tarefas-f6/<SeuNome>.md.
Identidade visual e telas de exemplo: ~/Library/Mobile Documents/com~apple~CloudDocs/Provótica/identity/ (applications/02-dashboard.html, 03-catalog.html, colors.md, typography.md). Reaproveite os tokens que já existem em packages/themes.

## Regras que valem para todos
- NÃO toque no motor de 3D (packages/tryon/**). Nada de git commit/push/add/checkout/stash/reset. Nada de matar processos que você não iniciou.
- Só edite os arquivos que o seu roteiro diz que são seus. Se precisar de mudança em arquivo de outro agente, escreva em docs/PEDIDOS.md (acrescente no fim) e siga em frente.
- Português do Brasil, tom da marca, sem travessão longo e sem emoji em textos de interface.
- Imports relativos em TypeScript SEM extensão .js. Nunca gerar arquivos .js dentro de src/ ou test/.
- Nenhum segredo em código, docs ou testes. Nada de console.log de e-mail, IP ou dados pessoais.
- Celular de 390 px: nenhuma tela pode ter rolagem horizontal da página. Foco visível e contraste AA (4.5:1 texto) nas telas que você mexer.
- Testes: vitest. Para testes do app web use SEMPRE a sua porta e pasta próprias para não colidir com os outros agentes: `cd apps/web && TEST_PORT=<porta> NEXT_DIST_DIR=<pasta> npx vitest run test/<arquivo>`. Portas e pastas: Coleta 3210 .next-test-c | Painel 3220 .next-test-p | Previa 3230 .next-test-v | Producao 3240 .next-test-r | Legal 3250 .next-test-l | Lupa7 3260 .next-test-t. O servidor dev do usuário roda na 3000, não mexa nele.
- Testes que criam lojas e não são de cobrança precisam liberar a loja com `liberarLojaParaTeste(sqlOwner, idLoja)` de apps/web/test/helpers/assinatura.ts (loja sem assinatura fica bloqueada).
- Ao terminar: escreva docs/feito-<SeuNome>.md (arquivos criados/alterados, como testar, pendências honestas) e responda CONCLUÍDO. Nunca diga "não testado" como saída: rode.

## Eventos anônimos (Dados, Coleta, Painel)
Tipos (enum de texto): visita, produto_visto, prova_camera, prova_foto, quero_este, favorito, compartilhamento, busca_sem_resultado.
Tabela agregada por dia (nunca por visitante): `eventos_dia(loja_id uuid, dia date, tipo text, produto_id uuid null, termo text null, quantidade int)`, único por (loja_id, dia, tipo, coalesce(produto_id), coalesce(termo)). Sem IP, sem user agent, sem id de sessão, sem imagem, sem ponto facial, sem hora exata. RLS FORCE: provotica_app só faz SELECT das linhas da própria loja; escrita só pela função SECURITY DEFINER `registrar_evento(p_loja uuid, p_tipo text, p_produto uuid, p_termo text)` (search_path public, pg_temp; valida tipo; produto precisa pertencer à loja, senão ignora; termo só em busca_sem_resultado: minúsculo, trim, 3 a 60 caracteres, rejeita se tiver '@' ou 6+ dígitos; faz upsert somando 1). Retenção: `eventos_limpar_antigos()` apaga linhas com mais de 400 dias (chamada pelo cron).
Contrato TypeScript exportado por @provotica/db (arquivo packages/db/src/eventos.ts):
```ts
export type TipoEvento = 'visita'|'produto_visto'|'prova_camera'|'prova_foto'|'quero_este'|'favorito'|'compartilhamento'|'busca_sem_resultado';
export const TIPOS_EVENTO: readonly TipoEvento[];
export async function registrarEvento(lojaId: string, e: { tipo: TipoEvento; produtoId?: string|null; termo?: string|null }): Promise<void>;
export async function limparEventosAntigos(): Promise<number>;
export type DiasIndicadores = 7 | 30 | 90;
export interface Indicadores {
  dias: DiasIndicadores; de: string; ate: string; // AAAA-MM-DD
  totais: { visitas:number; modelosVistos:number; provasCamera:number; provasFoto:number; cliquesQueroEste:number; favoritos:number; compartilhamentos:number; conversao:number /* cliques/visitas, 0 se visitas=0, entre 0 e 1 */ };
  serie: { dia:string; visitas:number; cliques:number }[]; // um item por dia do período, com zeros
  ranking: { produtoId:string; nome:string; vistas:number; provas:number; cliques:number }[]; // ordenado por cliques, provas, vistas; só produtos com algum evento
  semVisita: { produtoId:string; nome:string }[]; // produtos da loja sem nenhuma vista no período
  buscasSemResultado: { termo:string; quantidade:number }[]; // top 20
  uso: { produtos:number; saldoCreditos:number };
}
export async function indicadoresDaLoja(lojaId: string, dias: DiasIndicadores): Promise<Indicadores>; // lê via withLoja (RLS)
```
Rota pública de coleta: `POST /api/eventos` (apps/web/app/api/eventos/route.ts). A loja é descoberta pelo host (resolverDestinoHost em apps/web/lib/host.ts), NUNCA pelo corpo. Corpo JSON até 1 KB: `{tipo, produtoId?, termo?}`. Resposta sempre 204 para robô/filtrado e para sucesso (sem revelar nada); 400 para corpo inválido; 429 para excesso; 404 se o host não for de loja ou a loja estiver fora do ar. Filtro de robôs: user agent vazio ou casando bot|crawler|spider|headless|lighthouse|preview|facebookexternalhit|slurp|curl|wget|python|node-fetch|axios; método HEAD; cabeçalho Sec-Purpose/Purpose com prefetch. Robô: responde 204 e NÃO conta. Limite: janela deslizante em memória, 60 requisições por minuto por origem (IP lido de x-forwarded-for só para a chave em memória, nunca gravado nem logado) e 600 por minuto por loja; excedeu = 429. O cliente conta visita uma vez por aba (sessionStorage), sem cookie e sem identificador.

## Layouts (Layouts A e B, Previa)
Os 10 ids já estão registrados: classico, moderno, minimalista (existem) e lista, vitrine, escuro, revista, compacto, galeria, faixa (arquivos packages/themes/src/layouts/<id>.css já existem como esqueleto, registrados em layouts.ts, package.json do themes, packages/shared/src/produto.ts e no layout do catálogo). Todos usam a MESMA estrutura HTML e as mesmas classes do catálogo (.cat, .cat-grade, .cat-card, .cat-card-midia etc., ver packages/themes/src/catalogo-base.css e layouts/moderno.css como exemplo), com seletores sempre prefixados por `.cat[data-layout="<id>"]`. Variáveis da loja: cor principal, logo, e a regra de contraste já existente em packages/themes (corTextoSobre, ajuste de contraste). Cada layout precisa de: celular de 390 px sem rolagem horizontal, foco visível, alvo de toque mínimo 44 px nos botões, contraste AA, cartão sem preço quando a loja oculta o preço (isso é no HTML, não mexa), e imagens com aspect-ratio para não pular.
