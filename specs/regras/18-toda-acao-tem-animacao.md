# 18. Toda ação tem animação — **OBRIGATÓRIO**

Texto completo da seção 18 do `CLAUDE.md` da raiz (lá fica só o resumo). Regra em vigor: mudar aqui é mudar a regra. A regra também está nas regras
globais de games do dono (repositório `ia`, `rules/games.md`), que valem para todo jogo.

Decidido pelo dono em 2026-11-30: uma ação que o jogador faz (abrir, pegar, sentar, ligar, acender, guardar, comer...) e que só muda o estado do objeto,
sem o corpo fazer nada, parece um defeito. O levantamento feito com a regra achou ações assim: ligar a TV, abrir a torneira, acender o fogão, virar o
disjuntor, ler um bilhete, pôr na lixeira, guardar na mochila.

## A regra

- **Toda ação criada tem uma animação do corpo** que mostra o jogador fazendo a ação: a mão vai até o botão e aperta, o braço gira o registro, o corpo
  senta, as mãos levam a comida à boca. O objeto também anima a sua parte (a porta abre, o botão afunda), mas a animação do objeto sozinha não basta.
- A animação nasce **junto com a ação, no mesmo PR**, e fica no SDK dono do corpo (`game-player` para o tempo e as fases, `game-characters-three`
  para a pose), reaproveitada por toda ação do mesmo tipo (um "apertar" serve à TV, ao interruptor e ao micro-ondas). Ação nova sem animação não entra.
- A animação é validada como manda o §5: primeira e terceira pessoa, com print por câmera, na sala de teste.

## A verificação automática

`node tools/kit-audit/actions.mjs --check` (roda no CI, dentro de `audit.mjs --check`) lê todas as ações que o kit declara:

- as interações dos objetos (`Action` de `game-interactables/src/types.ts`) e os usos deles (`UseSpec`, o mesmo arquivo);
- as ações do menu da sala (`listActions` de `game-test-room/src/action-menu.ts`);
- os usos dos itens do catálogo (`use.clip` de `game-items-goods`, em `kinds.json` e `use-effects.json`), que precisam existir entre os usos na mão
  (`hand-uses.json` de `game-items`) ou os usos de líquido (`item-uses.json` de `game-fluids`).

Cada ação das três primeiras listas está em `tools/kit-audit/action-animations.json`: em `animated`, com o arquivo e o nome do código que anima o corpo
(a verificação confere que o nome existe no arquivo), ou em `pending`, com o que falta. Uma ação nova que não está em nenhuma das duas reprova; uma entrada
de `pending` que ganhou animação tem que passar para `animated` (a lista de pendentes só diminui); um uso de item cujo clipe não existe reprova, salvo os
de `pending`.
