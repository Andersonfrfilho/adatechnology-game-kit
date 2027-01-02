# @adatechnology/game-characters-people

## 0.7.6

### Patch Changes

- Updated dependencies [38f41a9]
- Updated dependencies [85de81b]
  - @adatechnology/game-characters@0.9.0

## 0.7.5

### Patch Changes

- Updated dependencies [f1b2da2]
  - @adatechnology/game-characters@0.8.0

## 0.7.4

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [4cc67e7]
- Updated dependencies [8247bd4]
- Updated dependencies [08898ee]
- Updated dependencies [fb023df]
- Updated dependencies [04a3905]
- Updated dependencies [c4244b7]
- Updated dependencies [a7a2af1]
- Updated dependencies [694cb53]
- Updated dependencies [5944b64]
- Updated dependencies [ed61209]
- Updated dependencies [d732b1b]
- Updated dependencies [68ef5b0]
- Updated dependencies [5a78df9]
- Updated dependencies [f5a5a9c]
- Updated dependencies [d52512f]
- Updated dependencies [7ef05b4]
- Updated dependencies [9d80644]
- Updated dependencies [8ed9efa]
- Updated dependencies [6e19e11]
- Updated dependencies [3883793]
- Updated dependencies [8fd5fc4]
- Updated dependencies [318ffc6]
- Updated dependencies [6b95854]
- Updated dependencies [816c24d]
- Updated dependencies [b4d9983]
- Updated dependencies [6a381fe]
- Updated dependencies [bf00b24]
- Updated dependencies [fea383e]
- Updated dependencies [c6ce0af]
  - @adatechnology/game-characters@0.7.0

## 0.7.3

### Patch Changes

- Updated dependencies [9744f12]
- Updated dependencies [00cabcb]
- Updated dependencies [be54dff]
- Updated dependencies [e2d3525]
- Updated dependencies [c881193]
- Updated dependencies [f41a788]
- Updated dependencies [17c5e50]
- Updated dependencies [fe0bed4]
- Updated dependencies [63df1ae]
- Updated dependencies [5e5b16e]
- Updated dependencies [4e8fee2]
- Updated dependencies [0b1a3ea]
- Updated dependencies [71ae019]
- Updated dependencies [ef6ce5a]
- Updated dependencies [e9e37a8]
- Updated dependencies [ac535d7]
- Updated dependencies [1a90353]
- Updated dependencies [d47fc7d]
- Updated dependencies [3623e5c]
- Updated dependencies [1e253c8]
- Updated dependencies [ee9b053]
- Updated dependencies [d6823d7]
- Updated dependencies [d3ddb83]
- Updated dependencies [c110922]
- Updated dependencies [e81d915]
- Updated dependencies [3e41802]
- Updated dependencies [6ca0d36]
- Updated dependencies [985ed11]
- Updated dependencies [851ea95]
- Updated dependencies [8b48faf]
- Updated dependencies [d19d3e4]
- Updated dependencies [e14be77]
- Updated dependencies [4fab11a]
- Updated dependencies [0828bf6]
- Updated dependencies [54f4a66]
- Updated dependencies [d41bf31]
- Updated dependencies [6215d9a]
- Updated dependencies [c52a242]
- Updated dependencies [9974b98]
- Updated dependencies [1958995]
- Updated dependencies [53f4f27]
- Updated dependencies [c402610]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [e8165ee]
- Updated dependencies [0e53851]
- Updated dependencies [636b05b]
- Updated dependencies [7afc1f1]
- Updated dependencies [593a59f]
- Updated dependencies [1df776f]
- Updated dependencies [ad141a7]
- Updated dependencies [52cf9f6]
- Updated dependencies [9ed1423]
- Updated dependencies [3013962]
  - @adatechnology/game-characters@0.6.0

## 0.7.2

### Patch Changes

- Updated dependencies [9b0e62d]
- Updated dependencies [a5a7694]
  - @adatechnology/game-characters@0.5.0

## 0.7.1

### Patch Changes

- Updated dependencies [7604642]
- Updated dependencies [de8c3e4]
  - @adatechnology/game-characters@0.4.0

## 0.7.0

### Minor Changes

- cd62457: Uma convenção só de lados no corpo (spec 027): o personagem olha para +z, a esquerda dele é +x e a direita −x. As chaves de pose (`armL/armR`, `elbL/elbR`, `armLz/armRz`, `legL/legR`, `kneeL/kneeR`), os canais dos clipes, `mirrorPoseClip`, as posturas dos mortos-vivos e os cortes do construtor chamam de esquerdo o membro que está em +x (antes o braço em +x se chamava `armR` e a perna em −x `legL`). O rig ganha os campos nomeados `armL`, `armR`, `legL` e `legR` (nenhum índice de lista carrega lado); `RestPose` e `GaitSample` passam de lista para `{ L, R }`. Nenhuma pose, tamanho ou desenho muda: os hashes de matriz de todos os nós de cada clipe, marcha e estado do avatar ficam idênticos.

### Patch Changes

- Updated dependencies [cd62457]
  - @adatechnology/game-characters@0.3.0

## 0.6.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

## 0.5.0

### Minor Changes

- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

### Patch Changes

- @adatechnology/game-characters@0.2.35

## 0.4.1

### Patch Changes

- @adatechnology/game-characters@0.2.5

## 0.4.0

### Minor Changes

- a2b0bb3: Third-person punches redone from boxing technique: jab, cross, hook and uppercut move the whole body (guard, hip and shoulder turn, full extension, front knee) from and back to a new looping `fight_guard` clip; `toRoomAvatar` holds that guard between punches (`guardClip`, `guardHold`, `punchBlend`), and a `grip` event closes the fists on a clip with no impact.
- 8aa480b: A punch combo as an ability. `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` gain `jab`, `hook` and `uppercut` (written for the right hand, the left plays the mirror), and `PUNCH_COMBO` (`StrikeCombo`) chains jab (left), cross (right), hook (left), uppercut (right). The test room takes it as `strikeCombo`: while it is on (N, its button, `setStrikeCombo`, `strikeComboOn`) each punch is the next step and a pause longer than `reset` starts over; off, the punch is the usual one. The player body closes the hands for any clip whose impact is a punch.

### Patch Changes

- @adatechnology/game-characters@0.2.4

## 0.3.3

### Patch Changes

- 454e821: Punches alternate hands and the third-person punch reads as one. The room throws `hand`/`fists` punches right, left, right (`punchHand`: `alternate` default, `left`, `right`; `punchTools`) and logs the hand; `strike(clip, { hand: 'left' })` plays the mirror of the clip on the body and the left fist on the first-person arms (`arms.play(clip, { hand: 'left' })`). On the body, `punch_right` and `front_kick` now move the same arm and leg the first-person view shows (they moved the other side), the punch aims at the centre with the guard up, and the joints follow a clip that does not loop 5 times faster (`clipCascade`), so the arm reaches the shoulder by the impact instead of lagging halfway.
  - @adatechnology/game-characters@0.2.3

## 0.3.2

### Patch Changes

- @adatechnology/game-characters@0.2.2

## 0.3.1

### Patch Changes

- @adatechnology/game-characters@0.2.1

## 0.3.0

### Minor Changes

- 6546677: The player's attack pose clips as data: `ATTACK_CLIPS` (`punch_right`, `shove_two_hands`, `front_kick`, `recoil_rifle`, `recoil_pistol`, in the `PoseClip` format of `game-characters`, one `impact` each) and `ATTACK_CLIP_LOCALES` (the phase texts in pt-BR and en). Authored in the kit; replace with the Elenco team's clips when delivered.
- 95691ff: `FIRST_PERSON_CLIPS`: the first-person counterpart of the strikes of `ATTACK_CLIPS` (`punch_right`, `shove_two_hands`, `front_kick`), with the same duration and the same `impact` second as the third-person clip, so both views hit at the same moment. Authored in the kit; replace with the Elenco team's clips when delivered.

### Patch Changes

- Updated dependencies [1331018]
- Updated dependencies [95691ff]
- Updated dependencies [15c5da6]
- Updated dependencies [4ecaa9f]
  - @adatechnology/game-characters@0.2.0

## 0.2.0

### Minor Changes

- e2f0f02: New package `game-stories` (spec 001, T8.2): stories as data, a literal port of Os Vivos do Vale (`life()`, `simulate()` and the event engine) and of the
  Personagens sheet. Stories of beats with roles, conditions, text pieces and changes; the casting (a pinned person, someone who fits, or a person made from
  the name pools); the chronicle; the character sheet (point buy, derived values, skills and milestones, memory and opinion); the life simulation between
  the stories, with the infection layer off by default. Every number has its source; the golden `game-stories-life.json` (7 full lives, 40 by hash, 96 sets
  of player actions and 48 sheets of the team code) is replayed. `createStoriesTestModule` is the `stories_area` bench; global `GameStories`.
  `game-characters-people` gives the Personagens ruleset as data (`SHEET_RULESET`: attributes, skills, professions, traits, derived formulas) and the
  name pools (`NAME_POOLS`, `getNamePools`).

### Patch Changes

- Updated dependencies [b6e8131]
  - @adatechnology/game-characters@0.1.6

## 0.1.5

### Patch Changes

- @adatechnology/game-characters@0.1.5

## 0.1.4

### Patch Changes

- @adatechnology/game-characters@0.1.4

## 0.1.3

### Patch Changes

- @adatechnology/game-characters@0.1.3

## 0.1.2

### Patch Changes

- @adatechnology/game-characters@0.1.2

## 0.1.1

### Patch Changes

- @adatechnology/game-characters@0.1.1

## 0.1.0

### Minor Changes

- 66d8587: Novo pacote `@adatechnology/game-characters-people` (fase 4): 12 profissões genéricas como presets do `game-characters`, 4 faixas de idade, pools de aparência e os ids dos acessórios, com nomes `en` e `pt-BR`.

### Patch Changes

- Updated dependencies [d8177f4]
- Updated dependencies [038d6f1]
- Updated dependencies [5e64ab9]
  - @adatechnology/game-characters@0.1.0
