---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

Na luta o corpo vira de frente para o oponente na hora: `fightPivotOf(ângulo, quadril, lead)` é o pivô de lutador (0,3 s para um quarto de volta, sobre a ponta do pé da frente, o pé de trás reposicionando para a base da guarda; o `Stepping` começa na base, com `pelvis.held` e passos de duração zero). Na sala de personagens, o NPC atacado, em guarda ou em luta pivota assim que o jogador passa de 15 graus da sua frente (antes só girava devagar, a cabeça primeiro, depois dos 72 graus); fora da luta nada muda.
