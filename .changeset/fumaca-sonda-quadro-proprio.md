---
"@adatechnology/game-vfx": patch
---

A sonda que olha para a frente, ao longo da velocidade do sopro, roda no quadro seguinte a cada sonda, e as outras direções voltam ao ritmo de antes. Tirada dos turnos das outras, cada lado era olhado a metade das vezes, e a bola que a granada joga contra a parede passava dela antes da vez dela. A idade e o calor do sopro vão nos campos dele, e não como argumentos de `moveFree`: quando o V8 não inlinava `moveFree`, cada número passado virava um objeto na pilha, um por sopro por quadro.
