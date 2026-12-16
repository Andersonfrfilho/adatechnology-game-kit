---
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
---

O ciclo de caminhada do boneco deixa de dar pulinho.

- Causa: o corpo se apoia no pé mais baixo (`poseSkeleton`), então a altura da pelve era a da perna de apoio, que encurtava 4,5 cm em 80 ms na saída do pé (o joelho dobrava antes de a outra perna receber a carga: o ciclo tirava o pé aos 50% e a literatura aos 60%) e a pelve subia e descia de 3 a 4 vezes por meio passo (cada junta parava a cada uma das 8 chaves, `smoothstep`).
- `game-characters`: `plantStance` resolve quadril, joelho e tornozelo das pernas em apoio para a pelve seguir a trajetória de quem anda (duas subidas por passada, pico no apoio médio aos 30%, excursão de 4,8% da altura do quadril, mínimo no meio do duplo apoio) com o pé no chão, para qualquer corpo, e dobra mais o joelho do pé em balanço onde as chaves o raspariam no chão (folga de 1,4% da altura do quadril). `DemoSequence.cyclic` junta as chaves por um cúbico periódico monotônico (sem parar em cada chave, sem degrau na emenda; 50 chaves por ciclo); `lowestSupport` passa a aceitar um lado. As linhas do ciclo seguem Perry & Burnfield (saída do pé aos 60%, joelho 17 graus na carga e 57 no pico do balanço, quadril 28 no contato). Fontes em `walk-gait.json`. A corrida só ganha a interpolação contínua (ainda sem fase aérea).
- `game-characters-three`: a guarda da virilha ganha 2 entradas de dívida (`full_f walk`, `strong_f walk`: 1 triângulo; a flexão do quadril no contato do calcanhar é agora 32 graus, antes 28).
