# @adatechnology/game-fluids

## 0.9.4

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.9.3

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.9.2

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0

## 0.9.1

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0

## 0.9.0

### Minor Changes

- 4de27b9: Liquid lies where it lands: pools join only when they touch (`mergeDistance` is now the gap bridged, default 0), a pool is drawn as thick as `stainThickness` says with a rounded edge and follows the ground under it, and the test room no longer lays a flat floor surface over its ground (`groundPorosity` says how much the ground soaks up).

## 0.8.10

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.8.9

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.8.8

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.8.7

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0

## 0.8.6

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.8.5

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.8.4

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.8.3

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.8.2

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.8.1

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.8.0

### Minor Changes

- 6b6498c: Higiene no banheiro. Modelos do sabonete (barra de cera), shampoo (frasco de plástico que fura e vaza), pasta de dente (tubo) e escova; líquidos `shampoo` e
  `toothpaste`. Usos na mão `lather_body`, `shampoo_hair`, `brush_teeth` e `wash_hands`, com as ações `dose`, `lather`, `rinse`, `spit`, `dry` e a superfície de cada
  uma. O corpo ganha as poses `body` (ensaboar antebraço, peito e barriga) e `scalp` (as duas mãos no alto da cabeça) e a espuma por superfície (`AvatarUpdate.foam`).
  O box vem com sabonete e shampoo na prateleira e a pia do banheiro com sabonete, escova e pasta deitadas e um copo, como conteúdo explícito do construtor
  (`ctx.container({ contents })`, que a lista de uma planta só substitui nas posições que preenche). Item deitado num encaixe (`SlotSpec.lay`, `laidSize`,
  `placeOnSlot`). Usos `wash` no box (`lather_body`, `shampoo_hair`, só com o chuveiro ligado) e na pia (`wash_hands`, `brush_teeth`).

  Um só vocabulário de lavar o corpo em game-contracts (`WASH_SURFACES`, `BODY_FOAM_SURFACES`, `BODY_WASH_TARGETS`, `bodyFoamOf`): `HandUseSurface` e a espuma do corpo
  derivam dele, e `body` (o que o uso do chuveiro lava) chega a `arms` e `torso`. Os braços de primeira pessoa desenham a espuma das mãos e do antebraço
  (`FirstPersonArmsState.foam`, `createFoamClusters`); a espuma sai com o corpo (`dispose`). A dose de um uso de lavar só sai com a água correndo. O tempo de
  esfregar vem da duração do clipe (`scrubSecondsOf`); lavar as mãos gasta `HAND_WASH_SOAP_GRAMS` (0,4 g) da barra, a dose do catálogo (1,5 g) é a do corpo.
  `createContainedItemModel` desenha o desgaste pela idade da pilha (`data.ageDays`, `wearOfAge`, `wearOfFreshness`).

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.7.4

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.7.3

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0

## 0.7.2

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.7.1

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.7.0

### Minor Changes

- 87d8077: Os objetos da casa fazem o que o spec deles diz. `TestableItem.controls` (contrato novo, `ItemControls`) dá a cada objeto os controles dele; o
  `createObjectControls` do game-interactables monta esses controles a partir dos dados do objeto (aparelhos, torneiras, descarga, queimadores e os novos
  `ObjectSpec.uses`: programa com tempo, pôr o que está na mão, esvaziar, encher pote, fazer 1 ou 2), num mundo próprio alimentado pela rede (tomada e água).
  O `createControlsView` do game-interactables-three desenha o estado (tela da TV no canal, nível dos potes, o que ficou no vaso). A TV liga e troca de canal,
  a máquina de lavar lava e seca com a porta fechada e recebe a roupa da mão pela porta aberta, as pias abrem a torneira, o vaso tem descarga e 1 ou 2, as
  lixeiras recebem o lixo da mão e esvaziam, a casinha tem pote de ração e de água para encher, a churrasqueira acende e recebe a comida na grelha, a caixa de
  correio fica fixa no chão (abrir não a derruba) e a porta do box abre um vão do tamanho do corpo (72 cm).

  Na sala de teste, o menu U lista os controles do objeto (os indisponíveis em cinza, com o motivo), "Guardar na bolsa" só aparece quando o objeto cabe na
  mochila agora (peso, volume e comprimento contra o que ela já leva, `Inventory.canTake` novo do game-items) e "Empurrar" só no que fica no chão para ser
  empurrado (`pushable`). O E com mais de uma ação no objeto mirado abre a escolha por prioridade (abrir/usar antes de pegar, pegar antes de empurrar), a
  primeira já marcada; com uma só, faz direto. Empurrar vira escolha: E de novo solta. O passo do jogador para fora de algo que entrou no corpo (uma porta que
  abre sobre ele) não é mais recusado pela sobreposição de que ele está saindo (`stepOut`): a porta aberta sobre o jogador o faz recuar e abre inteira.
  `FluidWorld.decant` (game-fluids) despeja de um recipiente num pote que não é do mundo de líquidos.
  A porta de um objeto fixo aberta deixa de parar o jogador onde ficava fechada: a sala guardava a caixa do objeto até ele se mexer inteiro (as partes que se
  mexem dentro dele não contavam); agora a parte que se mexe (porta, tampa, registro) mede de novo o objeto na sala e no mundo físico
  (`DestructionRenderer.markPartsMoved`, novo). Com isso o jogador entra no box pela porta aberta. O que passa por cima da cabeça (o trilho de cima da porta do box) também não soma mais com o piso baixo
  (a borda do box) numa parede da altura dos dois: o jogador sobe a borda e passa sob o trilho.

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.6.14

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.6.13

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.6.12

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0

## 0.6.11

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0

## 0.6.10

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.6.9

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.6.8

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.6.7

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.6.6

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.6.5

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

## 0.6.4

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.6.3

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.6.2

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.6.1

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.6.0

### Minor Changes

- 99183cb: Pushing, as in the real world. A pushed piece that meets a loose one shoves it along when the legs beat the frictions of the whole row (`canPush`, `pushSpeedFor` and `pushAccelerationFor` take a row; `FurniturePush.setLoad`), and locks when they do not. Dragging scratches the floor by its material (`dragMarks` in `FurniturePushRules`, `dragMarkFor`): wood and tile scratch, concrete scuffs, dirt and sand furrow, carpet and grass keep no mark; the scratch is a persistent `scrape` mark of `game-vfx` (`VfxWorld.scrape`, at most `SCRAPE_LIMIT`, the oldest leaving first), drawn instanced by `game-vfx-three`. Civilians walk round a piece of furniture along its face instead of shoving it (`crowd.movableAt`, `bodyRadius`), and `flee` starts its own stuck count. A liquid spilled on a table top goes with the pushed table (`FluidWorld.moveSurface`). `world.sweepBox` ignores a list of objects.

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.5.5

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.5.4

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.5.3

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.5.2

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.5.1

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.5.0

### Minor Changes

- 78e76b0: More grounds to stand on, each with its own answer to a blow: mud, gravel, dry clay, snow, cobblestones, concrete pavers and shallow water. The room's default page lays a lot of every ground with its sign. Fixes the player standing twice as deep in a hole and twice as high on a heap.

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.4.4

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.4.3

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.4.2

### Patch Changes

- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [7b77aa7]
- Updated dependencies [d97cf9f]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
  - @adatechnology/game-contracts@0.22.0

## 0.4.1

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0

## 0.4.0

### Minor Changes

- 0c67a15: Cans open before they are eaten, and a holed or leaking can is no longer food.

  - `game-contracts`: `SealSpec` (what opens a closed container: `openWith` tools or `byHand`; `spoilsWhenBreached`), `sealOpener` and `sealBlock`, and `TestableItem.seal` (`ModuleItemSeal`, with `open` and `contents` to draw the item open and what is left in it). `ItemUseDef` keys take the `eat` action.
  - `game-items`: `ItemDef.seal`; `resolveUse` with `UseContext.seal` does not spend a sealed item that is still closed, holed through or leaking (`UseResult.blocked`).
  - `game-items-goods`: the `canned_food` kind opens with a can opener, a pocket knife or a knife; `canned_drink` and the sardines open by hand; both are spoiled by a hole or a leak. The kind's seal is on every item of the catalog.
  - `game-fluids`: the `eat` use (spoonfuls from an open tin); `drink(id, liters, { eaten })` takes the liquid packed with the food without the effects of drinking it.
  - `game-items-three`: `openItem` draws a model open (`data/opening.json`): the cut lid of a tin bent up with the food inside the rim, the peeled lid of the sardines, the mouth of a drink can; `setOpeningContents` empties it as it is eaten. The items area gives the tins `seal` and the `eat` use.
  - `game-test-room`: a use that empties a sealed item opens it first, by hand or with a tool of the seal within reach or in the loadout, and says what is missing; a holed or leaking item is refused for eating and drinking; eating logs what was eaten.

- 7ca2f8e: A screw cap is turned off by the other hand before the first bite or sip, in first and third person. `twistStroke` (game-contracts) is the hand turning a part round in strokes, for any cap, tap or knob; `ModuleItemSeal.openUse` and `turn` let a module open its seal with a use; the `unscrew` use (game-fluids) turns during its `turn` keys and opens at its `open` key; `turnItem` (game-items-three) turns and lifts the cap a model marks with `asLid`; the body takes the other hand's grip from `AvatarItemUsePose.gripL`.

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

## 0.3.6

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.3.5

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.3.4

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.3.3

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.3.2

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.3.1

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

## 0.3.0

### Minor Changes

- 485acc7: The weather reaches the other packages (T6.2b). `game-weather` gets `createWeatherBridges(targets, options)`: every target is optional and a small interface of its own (so the weather imports none of them) - the fluids film (`setWeather({ rain, drying })`, with `wash()` every second while the rain is heavy or stronger), `interactables.water.setRain(mm/h)` and `setWind(x, z)`, the vegetation `setWind({ direction, strength: min(1, speed / 20), gust })`, the vfx `setWind`, the environment bus (`environmentOf(sample)`) and the sound. The rain, wind and thunder are recipes of `game-audio` (`WEATHER_BANK`: `rain_loop` and `wind_loop` from the art scene L1314-L1315, `rain_hiss_game` from the game L62116, `thunder` from the game's boom plus a rumble), played by `createWeatherSound` (rain 0.035 in a light rain to 0.06 in a heavy one, wind 0.05 at the breeze and in proportion, the thunder at its bearing when `thunder` arrives). `createWeatherTestModule` takes `targets` and `sound`. `game-fluids` films take `drying` (an extra scale on the drying; extreme heat is 2) and `wash(maxDryness = 0.5)`; `game-fluids-three` passes both on (`FilmBridge.setWeather({ rain, drying })`, `wash`, option `washable`, default blood and old blood); `VfxWorld` gets `setWind` and `wind`; the test room exposes `room.vfx`. `@adatechnology/game-weather` now depends on `@adatechnology/game-audio`.

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0

## 0.2.3

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0

## 0.2.2

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0

## 0.2.1

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0

## 0.2.0

### Minor Changes

- ba652e9: The running film of the Fluid Standard (T5.3a, spec 001): `createFilm({ layout, profile, random })`, a literal port of the page's rules (F60-114). Drops land as impacts stretched by `1 / sin(angle)` with spikes, satellites and tails; a 180 Hz thin-film step limited to the wet box (at most 6 steps per frame, or `maxSteps`) runs rivulets with a bulb at the tip, follows the slope and the joints and dries from the thin edge in. Drips, continuous sources and drag smears are included. New: `PADRAO_LAYOUT`, `WORKSHOP_LAYOUT`, `createFoldedLayout`, `layoutFromSurfaces({ floor, wall?, curb?, center })` (the fold built from the host's `SurfaceSpec`s), `FILM_PROFILES` and `filmProfileOf` (`data/film-profiles.json`: blood, old blood, bile, motor oil, fuel, with the Workshop's `spikes` and `landsAsBlob`), `createFilmLcg`, the `FilmSimulator` interface (the CPU version is the reference for a later GPU one) and `film.setWeather({ rain })` (drying stops, spread x1.5; a no-op until `game-weather` drives it). The film never calls `Math.random`: the host gives the stream, so a LAN client with the same seed gets the same film. Additive: nothing existing changes.
- 0d9cb33: The team's values as the fluids defaults (T5.3b, spec 001 decision E2). `blood`: `stainColor` `0x3B1D14` (was `0x4A0506`) and `dryTime` 600 s (was 1200). `fuel`: `dryTime` 60 s (was 120) and `leavesMark: false` (was `true`: it evaporates and leaves nothing). `water`: `dryTime` 180 s (was 600). New liquids `old_blood` (`0x6C1C16` drying to `0x2A160E`, 360 s) and `bile` (`0x8A9A2A` to `0x3E4220`, 900 s), with `en` and `pt-BR` names. A game that wants the old values replaces the liquid by id: `createFluids({ liquids: [{ ...blood, dryTime: 1200, stainColor: 0x4a0506 }] })`. New `splash(liquid, point, liters, velocity, { tint: { fresh, dry } })` colours one splash and the stain it makes or joins (`StainState.tint`, kept by `serialize` and `load`), so the age of an infection stays in the characters' data and the liquid stays generic. The README imports `DestructionEvent` from `@adatechnology/game-contracts` (it said `DamageEvent` from `game-destruction`). `game-fluids-three` paints a stain with its `tint` when it has one.

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0

## 0.1.8

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0

## 0.1.7

### Patch Changes

- Updated dependencies [572f2fa]
  - @adatechnology/game-contracts@0.7.0

## 0.1.6

### Patch Changes

- Updated dependencies [bd41a66]
- Updated dependencies [16c1453]
  - @adatechnology/game-contracts@0.6.0

## 0.1.5

### Patch Changes

- Updated dependencies [d10c7f7]
- Updated dependencies [a569662]
- Updated dependencies [b3a5d99]
- Updated dependencies [9666008]
- Updated dependencies [9666008]
- Updated dependencies [f4da1a6]
- Updated dependencies [c0fcb62]
- Updated dependencies [85ac930]
  - @adatechnology/game-contracts@0.5.0

## 0.1.4

### Patch Changes

- Updated dependencies [71fb367]
  - @adatechnology/game-contracts@0.4.0

## 0.1.3

### Patch Changes

- Updated dependencies [6022fe5]
  - @adatechnology/game-contracts@0.3.0

## 0.1.2

### Patch Changes

- Updated dependencies [4babeca]
- Updated dependencies [5603151]
  - @adatechnology/game-contracts@0.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [930b9ab]
- Updated dependencies [632a45a]
  - @adatechnology/game-contracts@0.1.1

## 0.1.0

### Minor Changes

- 1691ef2: New package `@adatechnology/game-contracts` (global `GameContracts`, no runtime dependencies): the destruction contract (`DestructibleImpl`, `IMPACT_CONTRACT`, `checkDestructible`, `checkHit`, hits, events, state), weapons (`Shot`, `Use`, `shotToHit`), fluids (`ContainerSpec`, `LiquidId`, `ItemUseDef`), item animations (`AnimationClipSpec`, `checkAnimation`) and the `TestableModule` a module hands the test room. The destruction, destruction-three, weapons, fluids and test-room packages depend on it and re-export the moved types, so existing imports keep working; their IIFE bundles now include the contracts. `game-test-room` gains `room.loadModule(module)` (items under the module group, scenarios as buttons, contract checks written to the log), `room.playAnimation` / `room.animations()` with an animations panel, and `TestRoomItem.impl` / `animations`. `game-destruction`: collapse events are computed after all losses (never for a broken part), brittle thin parts break from drops (`fragility`), and `checkDestructible` takes its material ids from the built-in table. `game-destruction-three`: `hardLanding` syncs the transform before the hit and `Piece.localCenter`. `game-fluids`: tap API (`addTap`, `setTap`, `removeTap`, `taps`, `tap` event).
- e51b909: Initial release (0.1.0): renderer-free liquids with containers (level, tilt, temperature, fill, pour, drink, spill, leak through holes), ballistic streams, and stains that grow from a flow front, run downhill, soak and dry from the edge. 19 built-in liquids, scripted item uses (sip, drink, chug, pour, pour_out, open, close), deterministic seeded simulation with serialize/load, and an `en` / `pt-BR` locale table.

### Patch Changes

- Updated dependencies [1691ef2]
  - @adatechnology/game-contracts@0.1.0
