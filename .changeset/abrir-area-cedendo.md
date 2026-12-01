---
'@adatechnology/game-test-room': minor
---

`openAreaAsync` monta a área um item por vez e espera `between` (por padrão uma volta do laço de eventos) depois de cada um: uma área de itens pesados (a de
veículos monta dez veículos de um segundo ou mais cada) não trava mais a página, nem o worker de um teste, do primeiro item ao último. Num runner de CI
carregado, a frota montada de uma vez prendia o worker além dos 60 s do RPC do vitest ("Timeout calling onTaskUpdate"). `openArea` monta os mesmos itens
na mesma ordem, de uma vez; a montagem saiu do `room.ts` para `area-steps.ts`.
