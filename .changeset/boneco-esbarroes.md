---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-crowd': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-kit-defaults': minor
---

Esbarrões: causa `bump` em `fallOf`/`staggerOf` (`bumpOf`: impulso inelástico entre os dois corpos pelas massas, velocidade de fechamento, ângulo do contato e base de cada um; quem esbarra também sente; números escolhidos em `BUMP_RULES`): ombro raspado andando é um tranco do tronco que o corpo atravessa andando, esbarrão mais forte reusa o limiar e os passos do empurrão (1 a 3 passos) ou a queda dele. `createPedestrianFlow` no game-crowd: pedestres com destinos cruzados numa rua, olhar à frente e desvio (separação da horda), lapsos de atenção que geram esbarrões, quem levou olha e às vezes encara; `kinds` e `behaviour` são o ponto de extensão para hordas, tipos de zumbi e correria. Novo tipo de worker `characters.stepping-keys` (passos de cambaleio fora do quadro). Sala do boneco: bancada "Rua: pedestres (esbarrões)" 10/30/60 no modo jogar, o jogador atravessa andando ou correndo (`play.pushPlayer`), medição 10/30/60 em `docs/desempenho-pedestres-esbarroes.md`.
