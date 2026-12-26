# @adatechnology/game-vfx

## 0.25.4

### Patch Changes

- 7c85a59: Pistolas nas mãos do manequim, com o estande de tiro (`examples/characters-test-area`, `sala-tiro.html`).

  - **Contrato de pistola** (`HANDGUNS`, `handgunOf`; regra §20): cão, gatilho, trava, desarmador, seletor, tamanho, armação e fonte de cada arma curta. Um teste do CI reprova pistola sem contrato completo.
  - **Pistola no corpo** (`createBodyGuns`): pegada com uma mão, com as duas em volta ou com a de apoio por baixo; destro e canhoto; uma pistola em cada mão e uma terceira no coldre; cada uma com coldre e carregadores próprios na cintura, coxa, peito ou tornozelo; recarga, ferrolho, conferir câmara, pane, trava, cão, inspeção e acessórios com animação, som e peso da arma. Ajoelhado e deitado também.
  - **Escudo balístico** (`SHIELDS`, `createBodyShields`): polo de policarbonato e aramida que para tiro e estilhaço por material, com cinta de antebraço, bandoleira e golpe; junto com a pistola na outra mão. Materiais novos `aramid` e `polycarbonate`.
  - **Desarme** (`createSeizing`, `knockOutcome`): o NPC agarra a arma, ou a derruba com um golpe, e o jogador puxa de volta ou pega do chão.
  - **Recarga**: a arma vazia só estala; quem recarrega é o jogador. Com bala na câmara o carregador novo deixa capacidade + 1.
  - As Taurus de mão e a submetralhadora SMT9 e o fuzil T4 (com o civil) saem do menu (`offMenu`) e continuam no catálogo por id.
  - **Travadas**: `skeleton.sharedSequence` compila cada clipe uma vez para os corpos de mesmas medidas; `writeClipLegs`/`readClipLegs` e `writeGrips`/`readGrips` levam na página as pernas e as pegadas resolvidas no build. O primeiro passo de lado parava a cena por até meio segundo.
  - **O que cai da arma fica onde caiu**: carregador, cápsulas, munição e recarregador do revólver são corpos da física do mundo (`createBodyGuns(...).create({ loose })`); antes andavam com o jogador.
  - **Arremesso**: as próximas granadas continuam vindo à mão sozinhas; só a arma de fogo espera o R.
  - **Bloqueio do duelo**: o punho da luva que bloqueia tem limite próprio de desvio, menor que o da pegada da pistola.
  - **Guarda alta e baixa** (`MannequinGunner.guard`): cano para cima à frente do peito ou para o chão à frente; andando, as duas mãos na arma; correndo, ela sai da mira sozinha e a mão de apoio balança com a corrida. O disparo traz a arma à mira.
  - **O jogador desarma quem lhe aponta uma pistola** (`createRetaker`): agarra pelo cano e arranca (`Seizing.pull`), ou derruba com um soco.
  - **Travas como as reais**: `safesOnlyCocked` e `locksSlide` no contrato (1911, CZ 75), `tool.refuses` diz por que a ação não sai, e a marca vermelha (`parts.fireMark`) some com a trava ligada.
  - A patrulha da PM leva Glock 17 na cintura ou SIG Sauer P320 no lugar das Taurus (PT100 e SMT9); a escolta tática e o policial rodoviário levam Colt M4A1 no lugar do T4.

- e8165ee: O corpo da multidão reage ao tiro onde foi acertado. Antes o acerto só tirava vida: `damageWith` conhecia a região, mas não o ponto, a direção nem a força, então nada chegava ao desenho nem ao equilíbrio. Agora `shootCrowd` passa o impacto (`CrowdHit.impact`) e: a cabeça, o tronco, o braço ou a perna leva um tranco no sentido do tiro, somado ao clipe em curso e amortecido em menos de um segundo (`skeleton.flinchPose`), com a rajada limitada ao alcance das juntas; a força sai da energia e do momento do projétil, e nenhum corpo ganha velocidade com a bala; tiro pesado ou vários em pouco tempo fazem cambalear, perder ritmo ou cair (`FALL_CAUSE.SHOT`), e o tiro na perna derruba mais fácil; quem morre cai a partir da pose em que estava, para o lado do tiro. Liga por padrão só para acerto com `impact`; `createCrowd({ hitReaction: false })` desliga e `CrowdType.hitReaction` ajusta por tipo. O tranco é um exagero de leitura, para se ver a 20 m de frente, e não a física da bala (um projétil quase não move 75 kg): a força entre calibres segue a energia e o momento, o tamanho é escolha de desenho. Os pés ficam onde o clipe os tem; é a bacia que desce, só sobre a perna que carrega o corpo; quem está caído não cede a perna, encolhe para fora do chão.

  Muda o comportamento de quem já usa a multidão: para quem pode cambalear (`balance` ligado e `canFall`), um tiro com `impact` troca o atordoamento antigo (`hitStun`, parado) pelo cambalear, que começa parado pelo mesmo tempo e segue em `staggerSpeed` (que já não depende de `pressure`), e interrompe o golpe e a chamada; quem não pode cambalear (rastejante, tipo com `canFall: false`, multidão sem `balance`) continua com o atordoamento. Para voltar ao antigo: `createCrowd({ hitReaction: false })`.

  O formato do snapshot da multidão (`writeHordeSnapshot`/`readHordeSnapshot`) mudou: campos `hit*` e `flinch`, de 288 para 441 bytes por agente. Quem escreve e quem lê precisam ser da mesma versão; um snapshot gravado antes não serve.

  O efeito `impact_flesh` aceita a idade da infecção em `param`.

## 0.25.3

### Patch Changes

- b634e59: Tiro em metal (folha do portão, poste e tubo de aço, chapa): o furo, a mossa e as faíscas de um tiro tocam uma vez o efeito de impacto em metal do kit (`impact_bodywork`, pelo mapa de eventos `hole`/`dent` da família `metal`): faíscas em risco pelo caminho refletido, clarão e lascas da tinta e do aço, no lugar dos pontinhos genéricos.

## 0.25.2

### Patch Changes

- 7ceb1ea: A small flame (a lighter's, 1.5 cm wide) is drawn as the same faceted puffs as a big fire, proportioned: its puffs take the wind in proportion to their size (they lay the flame down sideways at the Lab's 0.4), are born as many as `1 / glow` (capped, `SMALL_FLAME_MAX_DENSITY`) so they overlap into one flame, and cool to a dark ember, not a smoke-coloured lump, when the fire declares no smoke. A full fire is born as before.

## 0.25.1

### Patch Changes

- b62b498: Every fire draws its flames and smoke in the one puff layer, the Lab's faceted 3D standard: the lasting fires (hearth, campfire, burning parts, cars, a molotov's burning stain) no longer go to a second soft see-through layer (`vfx-puffs-soft`). Removed `Puff.soft`, `LASTING_SMOKE_OPACITY` and `VfxRendererOptions.lastingSmokeOpacity`; the lasting fire keeps its flames and light sized by what burns.

  The look of that layer is configured by `VfxRendererOptions.puffLook` (`PuffLook`: `flameOpacity`, `smokeOpacity`, `writesDepth`, `detail`; default the Lab's opaque faceted look) and `KitWorldOptions.fireLook`; the preset `LIGHT_SMOKE` gives the light translucent smoke of checklist 10.16.

## 0.25.0

### Minor Changes

- c6f8819: Rastro de fumaça dos foguetes: `smoke_trail` é um emissor novo do `game-vfx` (`play('smoke_trail', ponto, { track })`), que deixa a fumaça 3D do mundo ao longo do caminho do que voa, um sopro a cada 25 cm do caminho andado no quadro (sem buraco por mais rápido que seja), com o espaçamento dobrando a cada 160 sopros para caber no pool num voo longo. A sala toca o rastro em todo foguete com motor (RPG-7, M72, AT4, Carl Gustaf) enquanto o motor queima.
- 5964d4d: `tracer` emitter: a burning tracer is a hot point with a steady light riding on its round for `values.life` seconds, never under 0.01 rad of the view (`Glow.minAngle`).
  `smoke_trail` puffs grow with the spacing so the trail stays a line down a long flight. The effect shaders hold what lies past the far plane on it, so a burst or a
  tracer in the sky is drawn past the view distance. The test room lights the AT4 round's tracer from the launch.

### Patch Changes

- b48e019: A luz da explosão só se apaga depois do pico: o tremor de ±15 % a ~10 Hz do Laboratório (0,85 + 0,15 sen 60t) fazia a cena piscar enquanto a luz caía. Vale para todas as explosões do catálogo.
- 49cd170: Míssil: 1 s de chama e 4 s de fumaça. As explosões do M72, AT4 e PG-7V fumam 3,6 s (antes 6 a 7 s) e o rastro do motor vive 2,4 a 4 s (antes até 5 s).

## 0.24.0

### Minor Changes

- 862a5e3: A fumaça, a poeira e o vapor batem no proxy do veículo, não na superfície desenhada. O proxy (`DestructibleImpl.proxy`, `vehicleProxy`, `MAX_PROXY_BOXES`) são até 12 caixas no referencial do `describe()`, medidas quando o veículo é montado e recolocadas quando ele vira ou afunda no referencial (capotagem, roda perdida, explosão): a carroceria cortada no começo e no fim da cabine e a cada 2 m, cada pedaço a caixa dos vértices desenhados nele, e as rodas de um lado que ficam perto uma caixa só. O raio do mundo ganha `RaycastOptions.bodies` (`'drawn'`, o padrão; `'proxy'`; `'none'`) e `RayHitInto.proxy`; `worldAirSolids` passa a ser exportado e usa `'proxy'`. Cada passo do ar diz se encontra os corpos que o host move (`ConfineMove.bodies`): partícula de vida curta ou pequena (`meetsBodies`, `BODIES_MIN_LIFE` 1 s, `BODIES_MIN_SIZE` 6 cm: as línguas do fogo, a cinza, o rastro de uma lasca, a lasca fina) passa pelo veículo e só bate no chão e no que está parado; `ConfineMove.bodies` ausente vale `true`. Um corpo sem proxy (`proxy()` devolve `undefined`) continua respondendo pela superfície desenhada. Para o jogador: a fumaça não escapa mais pelos furos de bala da lataria, e um puff pode parar um pouco fora do painel. A fumaça dentro da cabine sai pelo vidro fechado quando o host não acompanha o espaço da cabine (`trackCabinEnclosure`); a área de veículos da sala acompanha.

## 0.23.0

### Minor Changes

- ffb9128: Explosão no chão deixa a cratera à vista. O host diz o que o chão rasgado joga (`VfxOptions.groundDebrisAt`, cores das camadas): com isso, os pedaços da explosão, os da borda e as pedras marcadas na borda saem pequenos (até `GROUND_PIECE_MAX_SIDE`, 14 cm), na cor das camadas do chão e caem em volta do buraco, nunca por cima. O invólucro de botijão, barril, tanque e bomba (`chunks.casing`) segue com a cor e o tamanho do catálogo. Sem o gancho, sobre a água ou com a explosão no alto, tudo sai como antes. O `createKitWorld` liga o gancho ao terreno (`terrainDebrisAt`). `TERRAIN_PIECE_SHAPE` passa a ser exportado.

## 0.22.1

### Patch Changes

- 5111b68: A fumaça de um carro em chamas não trava mais o quadro: os passos de fumaça de um quadro (fumaça das explosões, sprites e a do Workshop, a do fogo) são uma passada só (`SurfaceRay.pass`), e o veículo atualiza a árvore uma vez por passada, arquiva as malhas numa grade de mundo e lê os triângulos de uma malha grande por grupos de blocos. Mesmos acertos de antes, raio a raio. Um raio de uma passada (as sondas da fumaça, que vão até o tamanho do sopro) usa a grade do próprio mundo da destruição em vez do raio gordo do Jolt (`setRayBroadPhase`), como já faziam os passos curtos.

## 0.22.0

### Minor Changes

- O destroço grande de efeito (capô, porta, roda, laje de um desabamento) vira corpo do mundo: `WorkshopEngine.setRigidDebris` recebe um `EffectRigidDebris` (no desenho do `RigidDebris` do `game-destruction-three`, sem malha), e a peça com `mass`/`material` na receita, ou com lado de 0,3 m ou mais, é movida por um corpo do host; o pool copia a pose, mantém a vida e o desaparecimento e devolve o corpo. No máximo 12 corpos vivos; o que passa disso segue no integrador leve e conta em `rigidOverflow`. `game-kit-defaults` empresta os corpos do motor (camada `debris`) a toda oficina do mundo do kit (`lendEffectBodies`). Receitas do capô, da porta, da roda e da tampa do barril com massa e material do SDK.

### Patch Changes

- c2ccf16: O destroço de efeito (os pedaços da oficina e os das explosões) deita numa face em qualquer tamanho, de 5 cm a 2 m: no repouso fica na face mais próxima do chão em que pode ficar (placa e tábua deitam, roda de lado), mantendo o lado de cima e a direção (`rest-pose.ts`). Antes o giro travava x e z em quarto de volta e o apoio era o menor lado, e de 40 a 60% dos pedaços paravam na aresta, com o capô de um carro enterrado em quase 1 m. O apoio é a meia altura real da pose, também nos quiques, o giro padrão sai da velocidade da ponta (não de 12 rad/s para qualquer tamanho), o pedaço parado empilha sobre os parados embaixo, e o que cai sobre o topo de um sólido declarado pelo host (`VfxWorld.solid`) também deita numa face, sobre o topo. `debrisRest: 'labQuarterTurn'` mantém a regra das páginas do time, bit a bit, só para os registros que comparam o porte.

## 0.21.0

### Minor Changes

- 9405144: O fogo de dentro do carro não atravessa mais o teto. A chama passa a ser carregada pelo ar como a fumaça (os sprites aditivos do Workshop e o tipo
  fixo `fire` respeitam os espaços fechados; brasa e gota continuam caindo). Dentro de um espaço fechado o efeito fica a meio tamanho da parede
  (`ConfineMove.inner`, e o parâmetro `inner` de `Confiner.confine`), sai livre por abertura inteira e, por fresta com vazão, já aparece do lado de
  fora. Banco e painel pegam fogo na temperatura do material (`CABIN_PARTS` com `ignitionC` e `fuelShare`): antes a cabine só queimava na carcaça.

  O espaço fechado aceita um teto que não é reto: `Enclosure.ceiling` (`game-contracts`, `VfxEnclosure.ceiling` em `game-vfx`), alturas do teto ao longo
  do comprimento da caixa. A cabine do veículo passa a declarar a linha do teto e dos vidros, lida do corpo desenhado (`roofLine`, `knownRoofLine`,
  `roofLineAt`, `ROOF_LINE_SAMPLES`, `UNDER_SKIN` em `game-vehicles`): junto ao para-brisa a caixa ficava até 35 cm acima da chapa.

## 0.20.1

### Patch Changes

- 7db848b: O sopro de fumaça, vapor e poeira desenhado como ponto (`SpriteKindPool`) é cortado na face da parede que alcança, como o sopro das explosões já era (`lookForWalls`): o pool guarda duas faces por sopro (`cutA`, `cutB`) e o shader descarta a parte do quadrado atrás delas. Antes o quadrado, desenhado na profundidade do meio, passava metade pela parede quando ela se afastava do olho, e a fumaça de um cômodo fechado aparecia no cômodo vizinho.

  O sopro guarda três faces (`PUFF_CUTS`, o canto de duas paredes e o teto, ou o batente, a verga e a parede), também o das explosões. O sopro parado em cima de uma face volta a achar a parede (a sonda parte de 2 cm antes dela; da face, o raio do mundo começava "dentro" e o corte caía). Quem passa do plano de uma face para o rebaixo de um vão procura a face do fundo à frente.

- d609345: O sopro de fumaça deixa de olhar para a frente, ao longo da velocidade, num turno sim e outro não. Esse turno era tirado das outras direções, que passavam a ser olhadas a metade das vezes, e a bola que a granada joga contra a parede atravessava antes da vez dela. Num quadro próprio, a sonda punha cerca de 40 KB por quadro na cena com a parede (`m32_wall`). Cada direção volta a ser olhada no ritmo de antes.

## 0.20.0

### Minor Changes

- 991b2e8: O vidro de um carro pede o efeito pelo tipo de vidro. `game-vfx` ganha `vehicle_glass_chip` (laminado: pó e grãos no ponto do tiro) e `vehicle_glass_shatter` (temperado: brilhos e pó, os grãos são do veículo). O módulo de veículos deixa de pedir `glass_burst` (a vitrine, 75 cacos de 5 a 18 cm) para todo `hole` e `fracture` de vidro e pede um efeito por vidro (`glassEffectsOf`); `VehicleEffectIds` ganha `glassChip` e o padrão de `glass` passa a ser `vehicle_glass_shatter`. **Quem monta `VehicleEffectIds` à mão precisa passar `glassChip`** (campo obrigatório novo). O que é vidro vem do modelo de peças (`paneIdsOf`), não do nome: `glassEffectsOf` e `isGlassEvent` recebem o conjunto de vidros do veículo.

## 0.19.0

### Minor Changes

- 3421cd0: Cada bola de fumaça é cortada nas faces das paredes ao seu alcance (`Puff.cuts`, até duas: a parede e o rodapé), e o desenho descarta o que passa da face. A fumaça encosta e achata na parede, em vez de crescer através dela. A partícula parada fica a 5 mm da face, e a poeira de uma explosão nasce a partir da carga.

## 0.18.0

### Minor Changes

- 872bbaa: A fumaça, o pó e o vapor param nos sólidos do host e passam só pelos furos: `VfxWorld.solid(id, query)` recebe o mundo sólido, e a fumaça de uma explosão nasce do lado da carga. O renderizador de destruição declara o mundo de destruição (`world.raycast`, que passa onde as unidades saíram).

## 0.17.0

### Minor Changes

- af6b0b0: Fogo e fumaça voltam a ser os volumes facetados do Lab (`VfxRendererOptions.puffStyle`, padrão `faceted`; `soft` mantém as esferas translúcidas).
  O fogo ganha altura (`FireOptions.height`, `FireBody`) e as peças de um objeto que queimam juntas são um fogo só, da altura do corpo (`BodyFires`).

## 0.16.0

### Minor Changes

- 1fede95: A quina de pilar e parede quebra como obra:

  - `game-destruction`: um membro moldado (peça com `reinforcement`) dentro da caixa de uma parede de unidades (o pilar que fecha a ponta da parede, a verga, a cinta) tira da parede os tijolos daquele lugar, e o tiro, o golpe e o raio que caem ali (também no reboco por cima) vão para o membro.
  - `game-vfx`: `PIECES_DRAWN_VARIABLE`; com ela os efeitos de rombo e desabamento soltam só a poeira, sem os blocos de enfeite (até 1 m) que jogam numa cena sem pedaços de verdade.
  - `game-destruction-three`: os efeitos de evento vão com `piecesDrawn` (o renderer já desenha os pedaços); `BindOptions.marksOn` põe as marcas de uma peça sem malha própria nas malhas das peças que a desenham.
  - `game-floorplan-three`: o pilar sem malha própria leva as marcas nas paredes em que está.

## 0.15.0

### Minor Changes

- f4cf94f: A primeira explosão não liga programa nem decodifica som no meio do jogo.

  - `createProgramWarmup`: no primeiro desenho do aquecimento, todo objeto que projeta sombra entra nos mapas de sombra (sem o recorte pela câmera da sombra; `shadowCasters: 'visible'` volta ao de antes). O three r160 só liga o programa de profundidade de um objeto quando a passada de sombra o desenha, e o `compile` nunca faz isso: a parede texturizada da calçada da casa, fora da caixa do sol na carga, ligava o programa `USE_MAP ... DEPTH_PACKING 3201` quando entrava na caixa, no meio do jogo.
  - `shadowCasterProbes(THREE)`: sondas que projetam sombra com material iluminado, com e sem textura, nos três lados; a sala registra.
  - `explosionEffectIds(explosions?)` do `game-vfx`: toda explosão do catálogo de efeitos. A sala aquece todas (antes, uma lista à mão de nove, sem o P13, o barril, o tanque do carro e os foguetes).
  - `AudioEngine.preload(ids)`: decodifica agora os arquivos desses sons (e das variantes de um conjunto), uma vez só. `blastSoundIds()` do `game-destruction-three`: o estrondo de cada família, o eco distante, a cauda em lugar fechado, o fogo e os destroços por material. A sala pré-carrega esses e o `water_splash` na primeira tecla ou clique.

- 0e0d121: Trocar a planta na bancada de casas não deixa mais nada da casa anterior no mundo. Os pedaços que se soltaram dela continuavam no mundo da destruição (invisíveis, colidindo e queimando), com o fogo, os fragmentos, as marcas no chão e as partículas que eram deles; a sala os guardava na lista de peças soltas.

  - `game-vfx`: `FireOptions.source`, `ExplosionOptions.source` e `SpriteSpawnOptions.source` dizem para quem um efeito foi feito, e `VfxWorld.clearSource(source)` tira de uma vez o fogo, as chamas, a fumaça, as brasas, o que a explosão jogou e os sprites dele.
  - `game-destruction-three`: os efeitos que o renderer faz para um objeto levam o id dele; `release(objectId)` tira do mundo os pedaços que se soltaram do objeto e todos os efeitos dele e dos pedaços (fogo, som do fogo, vazamentos, eventos na fila, fragmentos, marcas, ferragem, partículas), e desfaz a ligação; `releasePieces(objectId)` faz o mesmo mantendo a ligação (reset). `onReleased` avisa o host dos pedaços que saíram.
  - `game-floorplan-three`: a casa descartada (`dispose`, troca de planta, `clear`) chama `release`, e o `reset` chama `releasePieces`; a vista de rombo libera as formas dos tijolos ao sair.
  - `game-test-room`: a sala esquece os pedaços que o renderer soltou.

## 0.14.0

### Minor Changes

- 9dc3676: O que cada material solta em tiro e explosão vem do material: `debrisLook`, `debrisFamily`, `debrisColor`, `dustColor` e `fragmentTone` (game-destruction) dizem, para cada material e evento (tiro, spall, estágios 1 a 3, ferragem exposta, fratura, explosão, colapso), o tipo de detrito, a cor, a poeira e a marca. Os efeitos de estágio e colapso do game-vfx passam a ser por família (`stage_crack_<família>`, `breach_dust_<família>`, `collapse_dust_<família>`, com `debrisColor`/`dustColor` em `values`), e `rebar_expose` solta lascas e pó de concreto com ferrugem em vez de lascas de madeira. O renderer passa a família e a cor da peça a esses efeitos, lança o estágio 1 do ponto do tiro (não da raiz do objeto) e pinta os detritos de fratura na cor do material. Antes, um tiro de AK na viga de concreto soltava lascas marrons de madeira.

## 0.13.0

### Minor Changes

- 91bbed8: Water splashes by weapon and by charge: `createWaterEffects` (game-vfx) with a profile per class of round (pistol, rifle, battle rifle, sniper, buckshot, slug...) and per explosive (TNT and kind), ricochet off grazing shots, trails of bubbles, columns, domes, shock rings, waves that push what floats, rain of drops, mist and foam, all with lives and pool limits; `createWaterEffectsLayer` (game-vfx-three) draws them instanced. A `pond` ground 1.4 m deep (game-terrain) in the ground area; impact-fuzed rounds go off on the water and thrown charges sink (`ExplosiveBody.isTriggeredBy`); the test room splashes every shot where it crosses water, skips grazing ones off it, draws blasts under or over water (no fireball under it) and adds `blastAt(explosive, point)`.

## 0.12.0

### Minor Changes

- 08b9519: The muzzle flash stays on the muzzle while it burns. It was played into the world at the muzzle and stayed there, while the gun follows the view: turning the view at 2 rad/s, in the three frames the flash lives it slid 50 to 95 px back over the gun (onto the receiver and the trigger of a rifle, off the side of a pistol), more with a faster turn or the kick of a heavy round.

  - `EffectRequest.track` (`game-contracts`, with `EffectPose`): the live pose of the thing an effect belongs to, asked every frame while the effect lives.
  - `game-vfx`: an effect played with `track` rides on it. Its grouped pieces (the flash's cones and core) and its light keep their place on the thing; the smoke it throws leaves from the thing and stays in the air. `VfxWorld.follow()` moves them to where the thing is now, and `PlayOptions.track` carries the pose.
  - `game-vfx-three`: `VfxRenderer.present()` puts what rides on a thing where it is after the frame moved it, before drawing; a host that does not call it draws those effects one frame late.
  - `game-weapons-three`: the flash of the gun in the hands (and of its grenade launcher) tracks the muzzle mark, seen through the first-person lens.
  - `game-test-room`: calls `vfx.present()` once the modules have posed the gun.

  `muzzle-mark.test.ts` checks that every firearm with a model has its `muzzle` mark at the front of its barrel. `muzzle-screen.test.ts` now also measures the smoke and a shot while the view sweeps, in both views, and fails when a firearm has no muzzle mark.

## 0.11.0

### Minor Changes

- 99183cb: Pushing, as in the real world. A pushed piece that meets a loose one shoves it along when the legs beat the frictions of the whole row (`canPush`, `pushSpeedFor` and `pushAccelerationFor` take a row; `FurniturePush.setLoad`), and locks when they do not. Dragging scratches the floor by its material (`dragMarks` in `FurniturePushRules`, `dragMarkFor`): wood and tile scratch, concrete scuffs, dirt and sand furrow, carpet and grass keep no mark; the scratch is a persistent `scrape` mark of `game-vfx` (`VfxWorld.scrape`, at most `SCRAPE_LIMIT`, the oldest leaving first), drawn instanced by `game-vfx-three`. Civilians walk round a piece of furniture along its face instead of shoving it (`crowd.movableAt`, `bodyRadius`), and `flee` starts its own stuck count. A liquid spilled on a table top goes with the pushed table (`FluidWorld.moveSurface`). `world.sweepBox` ignores a list of objects.

## 0.10.1

### Patch Changes

- 8976efa: Grit and dust go on falling where a blow broke a hard face. A spall or a unit knocked out of masonry or concrete keeps shedding a pinch of grit and dust for 2 to 5 seconds, less and less as the loose bits run out; dust hangs 2 to 5 seconds before it settles and chips stay 2 to 4 seconds, long enough to reach the floor.

## 0.10.0

### Minor Changes

- 5170e39: First lot, part C: the M32 multiple grenade launcher (Milkor MGL), the M18 smoke grenade, the Semtex charge, the KA-BAR, the katana and brass knuckles.

  - game-weapons: the `m32_mgl` launcher (six 40x46 mm grenades, 778 mm with the stock out and 565 mm folded, 5.3 kg, 75 m/s; launcher family `revolver`); the `smoke_grenade` explosive (`kind: 'smoke'`, no blast, fuse 1.0 to 2.3 s, coloured smoke for 50 to 90 s, new `ExplosiveDef.smoke` carried by the `Detonation`); the `semtex` explosive (500 g, 0.83 kg TNT, remote or about 30 s fuse); the melee weapons `kabar`, `katana` (two-hand) and `brass_knuckles` (harder punch over a smaller contact area than `fists`). Generated data comes from `tools/weapons-catalog` (`multiLaunchers`, `radii`).
  - game-weapons-three: a model of its own for each (`mgl` builder with the swing-out cylinder, front grip, collimator sight and folding stock; new `cylinder` model family that reloads and cycles like a revolver and is held as a long gun, with the support hand on `parts.foreGrip`; `buildHandheldModel` for the melee weapons, with a `support` mark for the second hand; the M18 and Semtex builders next to the other explosives).
  - game-test-room: a burning smoke canister lets out puffs of its colour through the effects world until its filling is spent and tells the host of no explosion; brass knuckles punch with the fists clip and the one-hand punch rule.
  - game-vfx: `semtex` blasts like the C4 (alias).

## 0.9.0

### Minor Changes

- 45fd34d: Bare rock (`bedrock`) as a ground of its own, with a lot in the test room; the HUD names every ground profile. `cratersAt` of the effects: on rock, asphalt or a slab a blast leaves only soot, not a dirt crater.

## 0.8.0

### Minor Changes

- 6c3877d: The scorch and dirt marks of a blast follow the crater the host's terrain dug instead of lying flat over it and hiding it: `VfxWorld.hostGroundAt` hands over the host height (`VfxOptions.groundAt`), the renderer passes it to the mark layer (`MarkLayerOptions.heightAt`), and where the ground dips under the mark its grid is finer (20 steps per metre, up to 64) so it reaches the bottom of the bowl; flat ground keeps the Explosion Lab grid.
- 78e76b0: More grounds to stand on, each with its own answer to a blow: mud, gravel, dry clay, snow, cobblestones, concrete pavers and shallow water. The room's default page lays a lot of every ground with its sign. Fixes the player standing twice as deep in a hole and twice as high on a heap.

## 0.7.0

### Minor Changes

- 65ccb0c: `particle_puff`, `particle_glow` and `particle_streak` (spec 005, A9): one sprite per play, every number from `EffectRequest.values` (`vx`, `vy`, `vz`, `life`, `size`, `grow`, `color`, `alpha`, `gravity`, `drag`). The adapters that had particle systems of their own hand their particles to the effects world through them, so the effects world's budget is the only one.

## 0.6.0

### Minor Changes

- 379e44f: A shut car keeps the smoke out. The contracts get `Enclosure` and `EffectSink.enclose`: a closed space (a turned box with openings and a leak) that the
  host's smoke, dust, steam and gas go round. `game-vfx` holds them out in all three particle systems (`VfxWorld.enclose`: the puffs of blasts and
  fires, the carried sprite kinds `smoke`, `dust`, `steam` and `ash`, and the Workshop's light sprites); they cross a wall only through an opening,
  a bullet hole at its small rate, or the leak of the gaps, and what starts inside stays inside. `game-vehicles` gives the cabin of a car as one
  (`cabinEnclosure`): shut, it only seeps; an open door or lid, a shattered window, a door, glass or roof torn off open it; a bullet hole lets a little
  in at the hole, more for a bigger round. `game-vehicles-three` keeps the host told (`createCabinSmoke`) and the vehicles area uses it.

## 0.5.0

### Minor Changes

- 2a1bb17: Wall damage stays where the shot lands. The house no longer redraws a whole wall as plain white blocks on the first brick that comes out: the wall keeps
  its geometry, plaster and paint, and is cut by a mask only where units came out, with a ragged edge of plaster and the bricks (in their mortar) or the
  rough concrete of a beam showing around the hole. Bullet holes, spalls and the impact marks of the effects go with the brick that comes out
  (`DecalPool.clearInside` in game-vfx). A bullet now wears only its stretch of a joint (`BULLET_JOINT_SPAN`), so a row of shots along a ten-metre wall no
  longer opens the whole mortar bed and brings the wall down.

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.4.4

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.4.3

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.4.2

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.4.1

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.4.0

### Minor Changes

- d610199: A normal bullet that goes through a fuel tank, a jerrycan or a gas bottle now only leaks; it no longer blows the tank up by itself. The leak lights with a spark of a
  hard round on steel, an incendiary or tracer round, a fire near (a burning part or fuel stain) or a blast, and then the usual fire and explosion run.
  `game-contracts`: `IgnitionRules`, `DEFAULT_IGNITION_RULES`, `resolveIgnitionRules`, `ignitionChance`, `fillFactor`, `sparkTargetFactor` (the container side: a fill curve where a full
  tank mostly leaks and a nearly empty one lights easiest, what a spark needs to strike, the fire near). `game-weapons`: `rules.ignition` (chance of the core and the jacket of the round,
  built from the ammo table, plus the flame of incendiary and tracer) and `ammoIgnition`; the shot carries `ignition`. `game-destruction`: `DestructionOptions.ignition`, the roll in the
  ballistic hit of a container of `gas` or `fuel`, fire near and blast. `game-vehicles`: `VehicleDestructibleOptions.fuel` (starting level) and `ignition`; the `E > 1500` rule that
  heated the tank is gone. `game-vfx`: `vehicle_leak` is now the leak without the fire and the blast, and `vehicle_leak_ignited` is the whole Garagem sequence. `game-vehicles-three`:
  `defaultEffectIds.leakIgnited`, asked when the tank catches fire.
- 011e17a: Drive first-person muzzle smoke and flash scale from per-weapon data profiles (`smokeless`, `black_powder`, `suppressed`, `none`). Add `propellant` to `CaliberDef`, `.45-70 Government (black powder)` (`45_70_bp`), `MUZZLE_SMOKE` and `muzzleSmokeOf({ caliber, weapon, suppressed })` in `game-weapons`, parameterize `viewmodel_muzzle_flash` in `game-vfx` with smokeless defaults, pass the resolved profile through `createEffects().muzzleFlash` and `viewmodel-events.ts` in `game-weapons-three`, and refine the hot-barrel smoke wisp into a thin rising thread.

  Add a `gallery` smoke profile (never chosen by default) and optional `driftSpread`, `riseSpread`, `sideSpread` and `lifeSpread` values so the recipe can still reproduce the Arsenal gallery's original muzzle smoke exactly.

  Cool the barrel closer to real life: `rules.heat.perShot` is lower (a rifle magazine no longer glows), and the new `rules.heat.visual` (`smokeFrom`, `smokeSeconds`, `glowFrom`, `glowSpan`) sets when the player sees the hot-barrel thread of smoke (only above `smokeFrom` and for `smokeSeconds` after the last shot) and the red glow. `GALLERY_HEAT` keeps the numbers the Arsenal gallery recorded.

### Patch Changes

- 5679830: English effect costs read "particles" instead of the Portuguese "part." abbreviation.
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

- 0aafb73: game-vfx: `GAME_EFFECTS` ganha `vehicle_fire`, `vehicle_exhaust` e `vehicle_leak`, as receitas `engine_smoke` e `fuel_leak` da Garagem escritas em torno de um carro (âncora no carro da Oficina) para tocar no ponto do veículo. game-vehicles-three: o módulo pede a `host.effects` ids que existem (`car_fuel_tank`, `glass_burst`, `impact_metal` e as três acima), no formato do `EffectSink`.

## 0.2.0

### Minor Changes

- 485acc7: The weather reaches the other packages (T6.2b). `game-weather` gets `createWeatherBridges(targets, options)`: every target is optional and a small interface of its own (so the weather imports none of them) - the fluids film (`setWeather({ rain, drying })`, with `wash()` every second while the rain is heavy or stronger), `interactables.water.setRain(mm/h)` and `setWind(x, z)`, the vegetation `setWind({ direction, strength: min(1, speed / 20), gust })`, the vfx `setWind`, the environment bus (`environmentOf(sample)`) and the sound. The rain, wind and thunder are recipes of `game-audio` (`WEATHER_BANK`: `rain_loop` and `wind_loop` from the art scene L1314-L1315, `rain_hiss_game` from the game L62116, `thunder` from the game's boom plus a rumble), played by `createWeatherSound` (rain 0.035 in a light rain to 0.06 in a heavy one, wind 0.05 at the breeze and in proportion, the thunder at its bearing when `thunder` arrives). `createWeatherTestModule` takes `targets` and `sound`. `game-fluids` films take `drying` (an extra scale on the drying; extreme heat is 2) and `wash(maxDryness = 0.5)`; `game-fluids-three` passes both on (`FilmBridge.setWeather({ rain, drying })`, `wash`, option `washable`, default blood and old blood); `VfxWorld` gets `setWind` and `wind`; the test room exposes `room.vfx`. `@adatechnology/game-weather` now depends on `@adatechnology/game-audio`.
- d15e990: The weather is drawn (T6.2c). New package `@adatechnology/game-weather-three`: `createWeatherRenderer(THREE, { scene, camera, weather, vfx })` draws the game's rain curtain (14 000 GPU points in a 70 m box falling 13 m/s, shader texts of `jogo.js` character for character, sized by `drops` and the profile), the near rain on the `game-vfx` pools (streaks, splashes, rings), mist and ash, linear or exponential-squared fog with zone fog, the sky (night to day by the sun, dimmed by the weather), the Workshop's double lightning flash, headlights in rain (two spot lights and cones on any object, lit drops in the beam) and a heat haze (SDK-made). `createWeatherVisual` gives the weather bench seven layers and a lamp rig. `game-weather`: `createWeatherTestModule` takes `visual` (`WeatherVisualFactory`). `game-vfx`: the Workshop's `chuva` (`rain_and_puddles`, three intensities), `neblina` (`fog_and_ash`) and `farol` (`headlights_in_rain`) become effects, with `RainField` (`engine.rain`: `init`, `update`, `drive`), the `rain` behavior and the car `point` query. `game-vfx-three` draws the rain field (`workshop-rain` lines).
- f49e466: The effects of the weapon in the hands move onto `game-vfx`, drawn as the Arsenal gallery draws them. `game-vfx` gets a solid-particle primitive (`MeshSpawn`, `MeshPool`, the `mesh` step: cone, open cone, sphere, icosahedron with their segments, additive or lit material, a place and a turn inside a group, a scale ramp, growth, drag, gravity, spin, fading opacity), the whole turn of a thing (`PlayOptions.orientation`, `Placement.orientation`: pitch and roll included), named numbers (`PlayOptions.values`, read with `variable(name)`), the expression `exp`, a flash light that holds its strength (`flash(..., steady)`), and four recipes in the weapon's own axes with the gallery's numbers and order of draws (`VIEWMODEL_EFFECTS`): `viewmodel_muzzle_flash` (an open cone, four small cones and a core for 55 ms growing from 0.6 by 0.9, a light of 4 k over 2 k metres, six spheres of smoke), `weapon_smoke_puff`, `launcher_backblast` (26 spheres and 14 icosahedra) and `flame_jet` (`floor(420 dt scale)` icosahedra a frame and, half the frames, a sphere of smoke). `game-contracts`: `EffectRequest.orientation` and `EffectRequest.values`. `game-vfx-three` draws the solid particles (`workshop-meshes`) and passes `orientation` and `values` on. `game-weapons-three`: `createWeaponFx({ effects })` and `createViewmodel({ effects })` play those recipes through the host's effect sink; without a sink the viewmodel makes a world of effects of its own (new dependencies on `game-vfx` and `game-vfx-three`). Casings, magazines, the flying rocket and the burning droplets stay as they were.

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0

## 0.1.3

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0

## 0.1.2

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0

## 0.1.1

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0

## 0.1.0

### Minor Changes

- 3f89fd3: New package: renderer-free visual effects, a literal port of the Explosion Lab (T5.1b). `createVfx` with the layer compositor (`explosion`: flash and light, fireball that cools into smoke, own smoke, shock wave that pushes the smoke, dust, shrapnel and embers, glowing debris, scorch, crater with a deformable `GroundField`, mushroom, lingering fires), `fire`, `push`, `update` and `pools` for a renderer; seeded streams (`lehmer`, `lcg`, `streamFor`; `per_event` or `shared`), ordered pools that reuse their records, blast lights and fire lights, screen shake and flash with the Lab and Workshop decays, `LOD_GAME` and `LOD_LAB`, the game's area cap (6 in 4 s within 40 m, the extra ones at 0.3), `PROFILES`, `EVENT_BUDGET` and `estimateCost`, a schedule that runs due timers from the last added to the first, and side requests (`crater`, `blast_front`, `ignite`) for what the host does.
- 55037ce: The catalogue of the Lab (T5.1c). `EXPLOSIONS` has the 16 profiles of the Explosion Lab (`PROF`, L795-812) with English names, keyed by the id of the explosive in `game-weapons` (`m67`, `molotov`, `pipe_bomb`, `propane_p13`, `dynamite`, `c4`, `claymore`, `flashbang`, `m79_40mm`, `m72_66mm`, `at4_84mm`, `pg7v`, `fuel_barrel`, `car_fuel_tank`, `fuel_pump`, `fuel_station_tank`), each listing the Lab lines it comes from, and a `generic` one (the M67, for a part with no explosive id: scale it by `injury / 15`). `EXPLOSION_ALIASES` gives the Carl Gustaf the AT4 blast and the VOG-25 the M79 one. `patchExplosions(EXPLOSIONS, { m67: { lethal: 7 }, c4: null })` changes, adds or removes profiles; `createVfx` uses the catalogue by default. `estimateCost` gives the number of the Lab's effect sheet for each one.
- 51d16d1: New package `game-vfx-three` (T5.1d): the three.js renderer of the Explosion Lab. `createVfxRenderer(THREE, { scene, camera, vfx, overlay })` draws a `VfxWorld` with the Lab's shaders (puffs with the heat ramp and dissolve, streaked shrapnel, halos, shock shell and ground ring; verbatim, with the r160 `colorspace_fragment` chunk), debris with embers, blast and fire lights, scorch, dirt, rim rock and blood marks that conform to the ground as it was when they were made, and the screen overlay (flash, white, red edge, sides, gas). It implements `EffectSink` (`play`, `stop`, `configure`, `stats`, `catalog`) and `applyCamera()` shakes the camera around the render. `createGroundPatch` is the Lab's 60 m deformable patch. `game-vfx` gains `onMarks`, `fires()`, `randomState()`, a `trace` option that hears every spawn in order, and `colorOfChunk`.
- 6aa11f1: One sprite pool for the whole kit (T5.1f-g, spec 001). `game-vfx` gets `vfx.burst(kind, point, normal, count, speed?, options?)`, `vfx.spawn(...)`, `vfx.onLand(owner, fn)` and `vfx.sprites()` over 14 kinds (`data/sprite-kinds.json`, `patchSpriteKinds`; the numbers and the generator are the ones of the old `particles.ts`), with `floor` and `rise` spawn options; `game-vfx-three` draws them in two layers (`vfx-sprites-additive`, `vfx-sprites`). `game-destruction-three` and `game-fluids-three` delete their own `particles.ts` and use the pool (`ParticleKind` stays as an alias of `SpriteKind`; `FluidRendererOptions` gets `vfx` and `camera`; the destruction renderer plays the effects of the Phase 2 events through `eventEffects`, default `EVENT_EFFECTS_MAP`). `game-weapons-three` plays the muzzle flash and the casing of a shot seen from outside through `host.effects` (`muzzle_glock|ak|r870|barrett`, `casing_brass|shell|50`, by case type, in `data/world-effects.json`); the `shot` host event of `game-contracts` carries optional `origin` and `direction`, and the effect sink falls back from explosions to the Workshop recipes (`param` by index or id).
- 6aa11f1: The Workshop of VFX as data (T5.2a-c, spec 001). `vfx.play(id, point, { direction?, normal?, seed?, param? })` plays one of the 36 recipes (blood by infection age, headshot, dismemberment, bloater cloud, scream, muzzle flashes and casings by weapon, impact by material, glass, doors, collapses, fires, cars, the screen effects) into the Workshop pools (`vfx.workshop()`, `vfx.peekWorkshop()`: sprites, streaks, debris, decals, rings, lights, screen state, quality 0-2). The recipes are `EffectDef` data (`WORKSHOP_EFFECTS`, `GAME_EFFECTS`, `patchEffects`) run by `EffectInstance`, `EffectRunner` and `EffectPlayer` in the page's own order of random draws; `effectForEvent` and `data/event-effects.json` map the destruction events to effects (`impact_<material>`, `stage_crack`, `breach_dust`, `collapse_dust`, `rebar_expose`, `glass_burst`). Texts of every recipe in `en` and `pt-BR` (`locales`, with a group name for explosions). The goldens replay the recording of the page: 162 assertions over 54 runs and 36 page ids. Additive: nothing existing changes.

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
