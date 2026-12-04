---
'@adatechnology/game-render-three': minor
'@adatechnology/game-kit-defaults': minor
'@adatechnology/game-test-room': minor
---

Todo módulo e toda área carregada é aquecida antes do primeiro desenho que a mostra (spec 024, P1): `KitWorld.invalidateWarmUp()` marca que entrou conteúdo, e no quadro seguinte o desenho do host liga os programas e desenha a cena antes de qualquer outro desenho (motivo `content_added` no `onWarmUp`). `WarmupOptions.scope: 'scene'` pula os efeitos e texturas, que a primeira passada já fez. A sala chama a marca ao fim de `loadModule`/`loadModuleAsync` e de `openArea`/`openAreaAsync`, sem saber qual é o módulo. `KitWorld.holdDraws()` segura o desenho enquanto um trabalho enche o mundo aos poucos (`loadModuleAsync`, `openAreaAsync`) e a soltura marca o conteúdo para aquecer. `invalidateWarmUp` e `holdDraws` são membros novos de `KitWorld`: um `KitWorld` feito à mão fora do repositório precisa deles. A desfazer de `forceDraws` só zera a contagem que ele mesmo pôs.
