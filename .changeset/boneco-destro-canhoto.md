---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Lutadores destros e canhotos de verdade: `handedness.ts` no `game-characters` (`Handedness`, `leadOfHandedness`, `handednessOfSeed` com `LEFT_HANDED_SHARE` de 11 %, `handedAnimationOf`, `mirrorKeysOf`): a guarda, os socos, o empurrão e o chute frontal do catálogo são feitos uma vez, ortodoxos, e o canhoto (pé e punho direitos à frente) toca o espelho do clipe, com o mesmo id (esquerda e direita trocam, o giro e a flexão lateral das juntas centrais e o deslocamento lateral da raiz trocam de sinal; o espelho do espelho é o clipe), então tudo o que lê o clipe lê o braço do canhoto: a mão que bate, o cone da mira, a defesa que a encontra. `duelInteraction` e `InteractionRef` recebem a ponta de cada lutador (`leads`). Sala do boneco: o NPC é sorteado canhoto por semente estável (cerca de 11 %, configurável em `castingOf`), `play.cast(id, temperamento, estilo, mão)`; o jogador escolhe a mão em Shift+H ou no botão da bancada (`play.setHandedness`), com chutes, golpes e encenações do lado certo; a luta entre NPCs usa a mão de cada um. Novo `examples/characters-test-area/canhoto.mjs` com os prints.

Correção que vale também para quem é destro: `frontProfile` (`shell.ts`) lia as cápsulas do braço de 3 em 3 números quando cada uma tem 4, então o perfil de frente dos braços era lixo. Os duelos com guarda (block e dodge) passam a ficar a 0,930 m em vez de 0,838 m, e as falhas da grade do duelo orto×orto vão de 23 para 22.
