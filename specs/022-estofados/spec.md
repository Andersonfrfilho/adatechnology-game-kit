# 022 — Estofados: estrutura real e destruição por material

**Dono:** Anderson · **Aberta em:** 2026-11-29 · **Regras:** CLAUDE.md §1 (SDK primeiro), §6 (21 critérios), §11 (estrutura real), §12 (objetos quebrados),
§16 (causa raiz, nunca remendo)

## Problema

Sofá, poltrona, cama, cadeira estofada e pufe são desenhados como blocos maciços de "tecido" (`game-interactables-household/src/builders/seating.ts`,
`sofaLike`) e, na planta, pelos móveis de `game-floorplan-three/src/furniture/`. Não há estrutura de madeira, nem molas, nem capa sobre espuma: o mundo de
destruição recebe tecido ou espuma maciços, e o comportamento que o dono pediu não tem de onde sair.

## Comportamento pedido pelo dono (2026-11-29), por material

| Golpe | Tecido (capa) | Espuma | Madeira da estrutura | Molas de aço |
|---|---|---|---|---|
| Tiro | furo pequeno | tufo de espuma e um pouco de pó saem pelo furo; nada de bloco | furo e farpas (como hoje) | furo/amassado |
| Vários tiros no mesmo ponto | rasga e mostra a espuma amarela por baixo | — | — | — |
| Golpe/corte | rasga em tiras | é cortada | — | — |
| Explosão | rasga | pedaços moles e irregulares | quebra em tábuas e farpas | ficam expostas e tortas |
| Fogo | pega fácil | derrete e encolhe; fumaça preta densa, volumétrica | queima (esqueleto carbonizado fica) | ficam, sem queimar |

Almofadas soltas voam inteiras numa explosão. Vale para **sofá, poltrona, colchão, cama box, cadeira estofada e pufe**, cada um com a sua estrutura real.

## O que muda

1. **Materiais (game-destruction, dados):** `foam` ganha cor de miolo amarela (`visual.innerColor`), derrete e encolhe no fogo (`thermal.meltC`, como o
   plástico), fumaça preta (já é); `fabric` rasga em tiras num golpe/corte (`MaterialHit.tear: 'strips'`, forma nova) e solta tufo de espuma num tiro
   quando cobre espuma; material novo **`spring_steel`** (aço mola: dúctil, entorta e não quebra).
2. **Capa sobre miolo (contrato existente):** a almofada é uma parte de **espuma** com a capa de **tecido** como `PartSpec.layers`; o tiro faz `spall`
   da capa no ponto (mostra o miolo amarelo, `innerColor`) e tiros no mesmo ponto alargam o rasgo. Onde `layers` hoje só cobre as faces do eixo fino, a
   capa passa a poder cobrir todas as faces, porque uma almofada é forrada inteira.
3. **Estrutura real dos estofados (household e floorplan):** quadro de madeira (base, travessas, braços, encosto), molas em zigue-zague de `spring_steel`
   entre as travessas, espuma por cima, capa de tecido; almofadas de assento e encosto **soltas** (parte própria, junta `tie` fraca, que uma explosão abre
   e a almofada voa inteira). Colchão: miolo de molas ensacadas ou espuma, capa; cama box: caixa de madeira com molas, colchão solto.
4. **Testes de construção** (§11) por peça: quadro fecha caminho de carga até os pés; molas presas nas travessas; nenhuma parte maciça de tecido; almofadas
   soltas; massa total na faixa real (sofá 3 lugares 45–80 kg).
5. **Prints na 4280** de cada peça × (tiro, vários tiros, golpe, explosão, fogo).

## Critérios de aceite

- A1 Tiro de fuzil no assento do sofá: furo na capa, nenhum `fracture` da almofada, tufo de espuma no furo.
- A2 Dez tiros a menos de 5 cm: a capa rasga (`spall` cobrindo a área) e o miolo amarelo aparece no print.
- A3 Golpe de faca/facão: a capa sai em tiras (fragmentos longos e finos), a espuma é cortada.
- A4 Explosão M67 a 1 m: almofadas soltas voam inteiras (parte desprendida, não fraturada); quadro em tábuas e farpas; molas expostas e tortas.
- A5 Fogo: a espuma derrete e encolhe, fumaça preta volumétrica, sobram quadro carbonizado e molas.
- A6 Testes de construção das 6 peças verdes; catálogo sem z-fighting novo (§13); nada quebrado no ar (§12).

## Fora do escopo

- Couro (mesmo modelo com outro material de capa; entra depois por dado).
- Interações de sentar/deitar (outra tarefa).
