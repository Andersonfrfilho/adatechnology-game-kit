# @adatechnology/game-characters

## 0.5.0

### Minor Changes

- 9b0e62d: Armas brancas e ferramentas na mão do boneco novo (PR 4 do plano de animação).

  - `game-characters` (esqueleto puro): `createArmIk` (o braço alcança o punho por cinemática inversa sobre a própria cinemática direta do esqueleto, então todo limite de junta vale; alvo fora do alcance é reportado pelo erro, nunca cortado em silêncio; o giro em torno do cabo é livre) e `closureOf`/`applyClosure` (os dedos fecham no cabo pelas falanges, uma vez por configuração). `HAND_FRAME`, `palmOfWrist` e `wristOfHand` ligam a mão do jogo ao punho do esqueleto.
  - `game-weapons-three`: `createMeleeInHand` monta a arma branca na mão pelo mesmo caminho do jogo (modelo, pegada de `holdOfProp`, golpe de `TOOL_MOTIONS` por fração do golpe, destro/canhoto por `mirrorToolMotion`, alcance e pesos de `box-fx`) sem alocar por quadro; `createMannequinTools` lista, para cada animação de golpe, as armas da família (contrato de `game-weapons`) e seus golpes. As 18 armas das famílias e a pá (cavar, aterrar, golpear) entram.
  - `game-characters-three`: `createHeldRig` põe a arma no nó do punho, o braço no cabo e os dedos fechados; a sala do boneco ganha os seletores de arma, golpe, mãos e lateralidade (opção `tools`), e a fileira também empunha a arma.
  - Limites declarados (testes e PR): só uma mão (duas precisa de cadeia fechada), sem ferramentas de oficina, arremesso, arco, mira e recarga; o giro da mão de trabalho fica até 1,9 rad do que o placement do jogo pede (os limites das juntas), a solução aloca cerca de 1 KB e o polegar fica a cerca de 1 cm do cabo.

- a5a7694: Rosto do boneco por sexo e idade.

  - Medidas do rosto por sexo e idade (K16S), com o queixo e o násio postos a partir do tragus, os lábios pela linha Sn-Pg' (Legan e Burstone, via Celebi 2013) e o côndilo da ATM a 37,33 graus.
  - A boca aberta: o leque da placa do queixo usa o peso lido no centro (não a média da borda); o peso que segue a mandíbula decai em ângulo em torno da dobradiça, na largura que a abertura máxima exige; o pescoço por dentro da cabeça não leva a fenda dos lábios; a cavidade da boca tem a largura da boca em toda a altura.
  - Cabelo: a linha do cabelo sobe da costeleta até sobre a orelha em curva suave.

## 0.4.0

### Minor Changes

- 7604642: Catálogo de animações do esqueleto puro e os 14 golpes do corpo antigo portados para ele.

  - `skeleton.BODY_ANIMATIONS` / `bodyAnimationsOf(skeleton)`: cada animação com id, categoria (`ANIMATION_CATEGORIES`), nomes em en e pt-BR, duração, quadros no formato das sequências de demonstração, legendas e eventos.
  - `src/skeleton/clips/attack-clips.json`: os 14 clipes de `attack-clips.json` convertidos uma vez (`tools/body-clips/port-attack-clips.mjs`) para as juntas do esqueleto, dentro dos limites; o JSON antigo fica intacto para o corpo antigo.
  - Sala do boneco: seletor de categoria e de animação lidos do catálogo; palco e fileira tocam a escolhida, com a legenda traduzida.

### Patch Changes

- de8c3e4: Variações de corpo na sala do boneco: grupos de corpos e testes na grade.

  - `anthropometry.json` ganha `body.variants` com as estaturas de fonte: P5/P95 do ANSUR II por sexo (altura baixa e alta), adolescente de 15 anos (CDC 2000 P50), perda de altura do idoso (Sorkin 1999) e a perda de músculo com a idade (Mitchell 2012).
  - Sala do boneco: seletor de grupo de corpos (atual, alturas, idades, gordura, músculo) que troca a fileira; cada grupo tem os extremos e o meio do seu eixo. A fileira padrão não muda. Corpos novos: baixa e alta (f/m), adolescente, idoso, androide e ginoide, músculo fraco.
  - `mannequinGridOf` (todos os corpos de todos os grupos) e `mannequinMeasuresOf`; os testes do boneco rodam na grade.

- Updated dependencies [27b8380]
  - @adatechnology/game-contracts@0.62.1

## 0.3.2

### Patch Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0

## 0.3.1

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.3.0

### Minor Changes

- cd62457: Uma convenção só de lados no corpo (spec 027): o personagem olha para +z, a esquerda dele é +x e a direita −x. As chaves de pose (`armL/armR`, `elbL/elbR`, `armLz/armRz`, `legL/legR`, `kneeL/kneeR`), os canais dos clipes, `mirrorPoseClip`, as posturas dos mortos-vivos e os cortes do construtor chamam de esquerdo o membro que está em +x (antes o braço em +x se chamava `armR` e a perna em −x `legL`). O rig ganha os campos nomeados `armL`, `armR`, `legL` e `legR` (nenhum índice de lista carrega lado); `RestPose` e `GaitSample` passam de lista para `{ L, R }`. Nenhuma pose, tamanho ou desenho muda: os hashes de matriz de todos os nós de cada clipe, marcha e estado do avatar ficam idênticos.

## 0.2.53

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.2.52

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0

## 0.2.51

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.2.50

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0

## 0.2.49

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.2.48

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.2.47

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.2.46

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.2.45

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.2.44

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.2.43

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.2.42

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.2.41

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-physics@0.11.2

## 0.2.40

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.2.39

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.2.38

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.2.37

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.2.36

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0

## 0.2.35

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.2.34

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0

## 0.2.33

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0

## 0.2.32

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0

## 0.2.31

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0

## 0.2.30

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0

## 0.2.29

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0

## 0.2.28

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0

## 0.2.27

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.2.26

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.2.25

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.2.24

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.2.23

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.2.22

### Patch Changes

- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0

## 0.2.21

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.2.20

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.2.19

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.2.18

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.2.17

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.2.16

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.2.15

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.2.14

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.2.13

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.2.12

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.2.11

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.2.10

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.2.9

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.2.8

### Patch Changes

- 7b77aa7: Cost contract of `DestructibleImpl` (spec 005, D8): `describe()` and `state()` are O(1), allocation-free and cached between changes. `checkDestructible(impl, { cost: true })` measures 10 000 reads of each (new object per read, time and heap ceilings, all configurable). The character and the terrain now cache what they return; the values are the same.
- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [7b77aa7]
- Updated dependencies [d97cf9f]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
  - @adatechnology/game-contracts@0.22.0

## 0.2.7

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0

## 0.2.6

### Patch Changes

- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [9e0aa58]
- Updated dependencies [7051d83]
- Updated dependencies [a1ce099]
- Updated dependencies [53babb5]
- Updated dependencies [711af5d]
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0

## 0.2.5

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.2.4

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.2.3

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.2.2

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.2.1

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.2.0

### Minor Changes

- 1331018: An explosive part can carry `explodes.lethalRadius` (and a blast `Hit` its `lethalRadius`; the `explode` event repeats it). A character inside it takes the whole blast, between it and `radius` it takes at most `blast.injuryPoints` (default 15 per segment) falling off to nothing at `radius`, so it is hurt but not killed. Without `lethalRadius` the blast is the old one: points fall off over `radius`.
- 95691ff: First-person clips: the `FirstPersonClip` format (hands and a foot as poses in the camera's space, with a weight that hands the pose back to what the hand is doing otherwise, and the same events as a `PoseClip`) and `sampleFirstPersonClip`, which eases between keys with the smoothstep of the pose clips.
- 15c5da6: The kick alternates legs (`kickLeg`: `alternate` default, `left`, `right`). `mirrorPoseClip` mirrors a pose clip (legs and arms swap, sideways channels flip, events and times stay); the first-person arms play a kick with `play(clip, { leg: 'left' })`; the room logs the leg in the strike entry.
- 4ecaa9f: Keyframed pose clips and the player's body. `game-characters`: `PoseClip`, `samplePoseClip` (the Bestiário `sample`), `clipEventsBetween`, `createPoseClipRegistry` and the two
  "grab and bite" clips (`POSE_CLIPS`, texts in `pt-BR` and `en`). `game-characters-three`: `createPlayerAvatar`, the team game's player body (rich human, default spec as data) that
  walks with the gait tied to ground speed, crouches, goes down, plays pose clips over the gait (upper or full body, with blend and events) and has a hand socket for weapons.

### Patch Changes

- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [1b1d611]
- Updated dependencies [d610199]
- Updated dependencies [9b27571]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [024d0e8]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0

## 0.1.6

### Patch Changes

- b6e8131: New package `game-crowd` (spec 001, T8.1a): any crowd as a struct of arrays, a literal port of the team game's horde (`hordeUpdate` and everything it calls).
  Relevance bands with hysteresis, perception by sight, hearing and smell, the sliced flow field, the spatial hash and separation, six attack slots, chain
  alerts, doors (`createDoors`), piles against walls, the special moves as type traits, corpses, the blood trail, the population and migrations, on the game's
  grid (`createNavGrid`). The golden `game-crowd.json` (8 scenes of the game code) is replayed frame by frame; global `GameCrowd`.
  `game-characters-undead` gives `undeadCrowdPack()` (the 13 types with the horde's numbers and traits); the corpse ledger of `game-characters` gains `remove(index)`.

## 0.1.5

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0

## 0.1.4

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0

## 0.1.3

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0

## 0.1.2

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0

## 0.1.1

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0

## 0.1.0

### Minor Changes

- d8177f4: Modelo de dano do corpo (fase 4): o personagem é um `DestructibleImpl`. Resolve a parte, proteção em camadas (presets que reproduzem as roupas do jogo: coletes, capacete de uma bala, roupa de bombeiro; mordida e arranhão pela fórmula em camadas), penetração `physical` (P = √(E·m/A), calibrada: 9 mm atravessa 2 corpos, 5,56 três, .308 quatro) e `team-game`, pontos `3,5·E^0,37` ou tabela por calibre, multiplicadores, gravidade por segmento (quebra, arranca, destrói, cascata, manca, rasteja, partido ao meio, cabeça e mandíbula), regra de morte, sangramento em eventos `leak`, os dois níveis de detalhe (segmentos e as regiões do jogo) e `penetrateLine`. Presets `arsenal` e `elenco` reproduzem as páginas dos times.
- 038d6f1: `game-characters`: passada e pose em números puros (`walkGait` igual ao do jogo, `animateProfile`, cascata, `MOVES` do Elenco, poses do corpo instanciado), `createConditionTimeline`, `kit.createCorpses()` (400 corpos, 900 s) e o gerador de aparência (`drawBodyVariance`, `drawAppearance`, regra ZVAR).
- 5e64ab9: Novo pacote `@adatechnology/game-characters` (fase 4): corpo vivo sem engine. Proporções `GUIDE` (guia do Elenco, 1,80 m, ombros 0,61 m) e `TEAM_GAME` (juntas do jogo), rig com 17 juntas e os 12 ossos do corpo instanciado, árvore de 17 segmentos (os 11 tipos do Arsenal) com as 6 regiões da multidão, registro de presets por pacote (`packs`, `patch`, `remove`) e `createCharacters`.

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0
