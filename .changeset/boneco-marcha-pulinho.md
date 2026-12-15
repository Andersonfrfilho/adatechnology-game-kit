---
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
---

O ciclo de caminhada do boneco deixa de dar pulinho.

- Causa: o corpo se apoia no pé mais baixo (`poseSkeleton`), então a altura da pelve era a da perna de apoio, que encurtava 4,5 cm em 80 ms na saída do pé (o joelho dobrava antes de a outra perna receber a carga, já que o ciclo tinha a saída do pé em 50% e a literatura em 60%) e subia e descia de 3 a 4 vezes por meio passo (cada junta parava a cada uma das 8 chaves, `smoothstep`).
- `game-characters`: `plantStance` resolve quadril, joelho e tornozelo das pernas em apoio para a pelve seguir a trajetória de quem anda (duas subidas por passada, pico no apoio médio aos 30%, 4,8% da altura do quadril de excursão, mínimo no meio do duplo apoio) com o pé no chão, para qualquer corpo; `DemoSequence.cyclic` junta as chaves por um cúbico periódico (sem parar em cada chave, sem degrau na emenda); `lowestSupport` passa a aceitar um lado. Fontes em `walk-gait.json` (Perry & Burnfield; Winter; Saunders, Inman & Eberhart). A corrida só ganha a interpolação contínua (ainda sem fase aérea).
- `game-characters-three`: a guarda da virilha ganha 2 entradas de dívida (`full_f walk`, `strong_f walk`: 1 triângulo, a flexão do quadril no contato do calcanhar é agora 32 graus, antes 28).
