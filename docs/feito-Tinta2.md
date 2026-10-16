# Feito Tinta2 (@provotica/shared)

## O que fez
1. Criou `packages/shared/src/palavras-ofensivas.ts` com `PALAVRAS_OFENSIVAS`:
   - Lista imutável (`Object.freeze`) contendo mais de 230 termos ofensivos em português do Brasil (palavrões, insultos, termos de ódio, sexuais explícitos e drogas pesadas), todos em minúsculas e sem acento.
2. Atualizou `packages/shared/src/slug.ts`:
   - Exportou `PALAVRAS_OFENSIVAS`.
   - Adicionou helper `normalizarLeet` que mapeia substituições comuns (0->o, 1->i, 3->e, 4->a, 5->s, 7->t).
   - Implementou função `ehPalavraOfensiva` com regras defensivas contra falsos positivos:
     - Palavras curtas (menos de 5 letras): verificação por segmentos do hífen e agrupamento de letras isoladas separadas por hífen (ex: `p-u-t-a` ou `c-u`).
     - Palavras longas (5 letras ou mais): verificação por substring (`includes`) com hífens removidos e normalização leet.
   - Atualizou `validarSlug` para retornar o motivo `'ofensivo'` quando houver termos proibidos, mantendo o motivo `'reservado'` para `PALAVRAS_RESERVADAS` e `'invalido'` para formato ou comprimento incorreto, além de preservar as propriedades `valido` e `ok`.
3. Escreveu testes unitários completos em `packages/shared/test/slug.test.ts`:
   - Validação da quantidade de palavras (mais de 120 termos) e sanitização (minúsculas sem acento).
   - Validação de leetspeak e hífens intercalados (ex: `put4`, `p-u-t-a`, `b-0-s-t-a`, `c-a-r-a-l-h-o`).
   - Bateria de testes com 40 slugs ofensivos bloqueados com motivo `'ofensivo'`.
   - Bateria de testes com 29 slugs legítimos do cotidiano de óticas aceitos com sucesso (sem falsos positivos para termos como `otica-classe`, `passos`, `cassino-otica`, `otica-sao-paulo`, `lentes-passos`, etc.).
4. Não realizou git commit nem git push.

## Como rodar os testes
Para rodar a suíte de testes do pacote:
```bash
npm run test -w @provotica/shared
```

Para rodar todos os testes do monorepo:
```bash
npm test
```

## O que ficou pendente
Nenhum item pendente para a tarefa Tinta2.
