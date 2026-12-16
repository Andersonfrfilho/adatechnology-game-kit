---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

Andar e correr agachado e rolamentos do boneco.

- `crouch_walk` e `crouch_run` (categoria locomotion): saem do mesmo gerador de marcha do andar e do correr, com a pelve mais baixa, joelhos e quadris flexionados e tronco inclinado (Steele, van der Krogt, Schwartz e Delp, J Biomech 2012, doi:10.1016/j.jbiomech.2012.07.028; tempos de Perry e Burnfield 2010). Pé plantado no apoio do andar para toda a fileira de corpos. Profundidade, alcance e passo são escolhas de projeto declaradas no código.
- `roll_forward`, `roll_backward` e `roll_log` (categoria ground): rolamento para frente e para trás sobre o ombro e as costas (Lockhart et al., Int J Environ Res Public Health 2022, doi:10.3390/ijerph19074259; sem ângulos nem tempos na fonte, declarados no código) e giro lateral deitado no chão. O corpo avança pelo contato com o chão (sem deslizar) e volta à marca no fim do laço.
- Faixa da pelve nas três direções passou de 180 para 540 graus (um rolamento gira o corpo todo, um ângulo contínuo). Nova checagem `support` no chão para trechos dinâmicos.
