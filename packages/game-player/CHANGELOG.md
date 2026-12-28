# @adatechnology/game-player

## 0.20.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.20.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.20.0

### Minor Changes

- d6823d7: Nocaute e luta até o desmaio: saúde, fôlego e atordoamento numa luta (`createFightVitals` no `game-player`, dano por zona e força, bloqueio que absorve quase tudo, golpes e defesas gastando fôlego, guarda caindo e golpes lentos com cansaço, atordoamento acumulado por golpes seguidos na cabeça, nocaute por atordoamento ou saúde zerada, números escolhidos em `FIGHT_VITALS_DEFAULTS` com as referências). A queda do nocaute fica no SDK (`fallOf` com a causa `knockout`): mole, para trás ou para o lado do golpe, alguns segundos no chão e levantar devagar em 3,7 a 3,8 s; o levantar da rasteira (`get_up`) cai de 6,5 s para 4,0 s. Uma luta pura e com semente entre dois corpos (`createBout`), e no modo jogar do boneco Shift+L (ou o botão da bancada) põe dois bonecos para lutar sério até um cair desmaiado, com as barras de saúde, fôlego e atordoamento na tela. O jogador também tem os mesmos dados: nocauteia um NPC e pode ser nocauteado (tela escurece e a vista vai ao chão em primeira pessoa, `TestRoom.knockOutPlayer`; o corpo cai em terceira pessoa).
- 3de5b97: Cliques seguidos encadeiam o combo do jogador. `createStrikeChain` (game-player) guarda o clique dado durante um golpe e solta o próximo golpe na janela do atual (o contato, `STRIKE_CHAIN_DEFAULTS` e `opensAtOf`), um só: o excesso é descartado; uma pausa maior que o `reset` do combo depois da volta à guarda recomeça a cadeia. A sala de teste usa a fila no soco de mãos nuas e nas ferramentas de soco e do combo (`fists`; antes o clique antes do impacto se perdia), larga o clique guardado com o jogador caído, sentado ou na escada, e conta os passos do combo por ela; um corpo canhoto (`RoomAvatar.lead` 'R') joga os passos com as mãos trocadas, o jab sempre na mão da frente. `BlowPhases` ganha `end` (o corpo de volta à guarda), dado pelo boneco e pelo corpo do jogador. A página da sala começa com o combo ligado (`?combo=0` desliga). A camada de luta do boneco segue a mesma regra (`opensAtOf`) e o golpe encadeado começa do `drive` (a preparação na guarda é pulada): um soco a cada 0,23 a 0,27 s, com a mistura de 0,15 s (`FIGHT_BLEND_CHAIN`) acabando antes do lançamento do próximo. O boneco diz o lado que lidera a guarda (`lead()`).

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-physics@0.14.0

## 0.19.2

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0

## 0.19.1

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.19.0

### Minor Changes

- 995c13a: A escolha de qual alvo cada mão segue (empurrão, trilhos da escada, gesto, peça da mão de apoio, maçaneta da porta, uso, carga e ferramenta na mão) sai da sala de teste e vai para o `game-player` como função pura, `arbitrateHands(sources)`: qualquer jogo que desenhe um corpo põe as mãos no mesmo lugar que a sala (CLAUDE.md §17). A sala só a chama; nada muda no que as mãos fazem.

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.18.1

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0

## 0.18.0

### Minor Changes

- ed40222: Guardar a arma (tecla J, spec 025 A4): arma longa vai às costas pela bandoleira só com o acessório `sling` montado; sem ele, cai no chão. `weaponHandsOf(arsenal, id, fitted)` diz se a arma tem bandoleira (`WeaponHands.sling`), `HandWeapon.sling` leva isso ao plano das mãos e `planStow` pendura a arma com bandoleira às costas (`BACK_SLOT`), o peito só com as costas ocupadas. Em 1ª pessoa a mão leva a arma pela vista no caminho entre a mão e o corpo (`HOLSTER_VIEW`, opção `eye` de `createHolsteredWeapons`): antes ela sumia em poucos quadros, sem a mão aparecer. `HeldHands.clear` tira do corpo o que estava guardado ao limpar a sala, e o lugar fica livre para a próxima arma.
- dc97a9e: Controles de registro (chuveiro, torneira, boca do fogão, válvula do gás): o controle diz para que lado o registro gira agora (`ItemControl.turn`: eixo e ângulo no objeto, abrindo para um lado e fechando para o outro) e o gesto `turn` gira a mão em volta desse eixo e para esse lado (`HostGesture.turn`, `GestureHandParams.turn`), em vez de girar sempre um quarto de volta para o mesmo lado. Vale na sala de teste e na casa.
- c7b8a98: Usos entre as palmas (lavar as mãos com e sem sabonete, ensaboar-se, lavar e enxaguar a louça: `HandUseDef.between: 'palms'`): as chaves giram o par de mãos a partir das palmas juntas diante do peito (`PALMS_HAND`, `palmsHandTurn`, `itemPoseBetweenPalms`), não os eixos do próprio item, e a outra mão fica de frente para a que segura (`facingHand`), palma com palma, com o item entre elas. Antes a mão que segura saía virada conforme as proporções de cada item (sabonete no dorso, dedos para o olho, braços tortos) e a outra ficava ao lado, com a palma para o mesmo lado. Escovar os dentes passa a levar a ponta da escova à boca (`entersTheMouth`) com a mão ao lado, o dorso para fora.
- 99fe9e1: A mão fecha no que está no punho, não na caixa do item: `gripSectionsOf` mede a seção do desenho no meio de cada eixo e `gripOfItem` (opção `sections`) usa essa seção para a profundidade e o fechamento dos dedos. Um item de cabo comprido (o desentupidor) tinha a caixa da largura da cabeça e os dedos ficavam abertos longe do cabo. A sala de testes mede e passa as seções ao pegar uma peça.

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.17.3

### Patch Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.
- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0

## 0.17.2

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.17.1

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.17.0

### Minor Changes

- d348e69: Pistolas e revólveres na primeira pessoa: recarga com arco e ferrolho, tambor e cão que guardam o lugar, miras no centro da tela, tecla de engatilhar (vírgula) e tecla de guardar (J).

  - Recarga da pistola: a arma inclina e sobe para o carregador cair, volta ao nível para o novo, é empurrada com a base da mão e, vazia, o ferrolho que o último tiro deixou travado atrás é solto para a frente (`slide_release`). Uma pistola pega vazia já vem com o ferrolho travado. Antes a recarga era reta e o ferrolho nem aparecia andando.
  - Revólver: a mão que atira segura o cabo enquanto a mão de apoio abre o tambor, traz o carregador do cinto e fecha (`data/reload-feed.json`); o cano sobe para os estojos caírem e desce só 0,05 rad para as balas entrarem (mais que isso passava o cotovelo do braço que atira à frente do plano próximo da câmera; remendo, a raiz é o solver do cotovelo em `game-characters-three`).
  - O tambor do revólver mostra um furo vazio ou a cabeça de uma bala em cada câmara (`ModelParts.rounds`), conforme a munição que a regra diz, e gira uma câmara por tiro, de qualquer revólver (6 ou 7 câmaras), guardando o ângulo entre os tiros (`fx/revolver-cylinder.ts`). Antes girava sempre um sexto, sem guardar o ângulo.
  - Cão do revólver: `WeaponState.setHammer(cocked)`, `hammerCocked` e o evento `hammer` (`HostEvent` `hammer`, clipes `cock`/`uncock`). O gatilho da ação dupla continua engatilhando e soltando sozinho; com o cão atrás o tiro só o solta (`shot_cocked`), e engatilhar já gira o tambor.
  - Mira (botão direito): a pistola e o revólver levam a mira à linha do olho (`sightTop`), no meio da tela; antes ficava 2 cm abaixo.
  - `planStow` (`game-player`) e `HeldHands.stow()` (`game-test-room`): guardar o que está nas mãos no lugar que a regra lista para cada arma (coldre, bandoleira, nenhum), com a mão indo até lá. Teclas da sala: `,` (vírgula) engatilha, `J` guarda (`hammer.keys`, `stow.keys`).

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.16.2

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.16.1

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.16.0

### Minor Changes

- 9405144: A mão do motorista vai ao comando antes de ele responder. `createDrivingHands().work(mão, comando, segurado?, lugar?)` (`game-player`) leva a mão do
  aro ao comando, `update` devolve o comando alcançado no passo, toques seguidos esperam a vez e a mão fica no mesmo lugar para clicar de novo.
  `controlPlaceOf`, `controlGrip` e `controlHand` (`game-vehicles-three`) dizem onde fica cada comando nos 69 veículos: buzina no volante, as duas
  alavancas e o painel. Rádio de comunicação nas viaturas (`game-vehicles-driving`): comando `comm`, tecla segurada `talk`, estado `comm`, evento
  `transmit`, opção `commRadio` e recusa `no_comm_radio`; sons `comm_key` e `comm_squelch` (`game-audio`).

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.15.1

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.15.0

### Minor Changes

- e413bdc: O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
  contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
  `game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
  que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
  `HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
  arena, levanta onde nada o impede.

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.14.0

### Minor Changes

- c418774: Toda ação de controle tem o gesto do corpo (CLAUDE.md §18): `BodyGesture` (apertar, girar, virar a tecla, riscar o fósforo, despejar, pôr dentro, virar o recipiente, guardar na mochila, ler, puxar) no contrato, com `ItemControl.gesture`/`at` e `ModuleHost.gesture`; tempo, fases e pose da mão no `game-player` (`createGestureTimeline`, `gestureHandPose`, `gestureHandOf`: a mão livre trabalha e a arma fica na outra); `GESTURE_OF_ACTION` e `GESTURE_OF_USE` no `game-interactables` (TV, interruptor, disjuntor, torneira, fogão, gás, máquina, lixeira, pote); a casa (`HOUSE_GESTURES`: portas de correr, portão, caixa de correio, cortina, gaveta, armário, interruptor) e a sala tocam o gesto e só então mexem na coisa. O kit-audit §18 passa a ler as interações da casa.

  Quem toca o gesto é o `game-player` (`createGestureHands`: o corpo anda até o ponto, se abaixa, a mão vai e a coisa reage quando ela chega; para se o corpo cai), usado pela sala e por qualquer jogo com corpo. `gestureHandOf` escolhe a mão que segura a coisa para `put_in` e `pour` e a livre para o resto, e devolve `null` com as duas mãos ocupadas (`freeHandOf`); `start` diz por que recusou (`busy`, `hands_full`, `no_body`). `ModuleHost.gesture` devolve `false`, e o host diz o motivo, quando nada foi feito; um host sem corpo o deixa de fora. A casa entrega o gesto de cada alvo (`gestureOfHouseTarget`). `HandsRules.byHandle` é opcional (`HANDS_BY_HANDLE`), para regras escritas antes da alça. O botão de um programa (máquina de lavar) é lido do spec (`devicePointOf`: a interação do aparelho, a peça que mostra que está ligado ou a tomada), nunca pelo id que a interação recebeu.

- c418774: A mão livre abre a porta (a pistola ou o copo ficam na outra mão, `RoomDoorOptions.hand`), e o que tem alça vai pendurado pela alça: `CARRY_HANDLE_TAG` marca a alça no modelo (o balde marca a sua), `gripOnHandle`/`gripOfItem(size, hand, handle)` e `HANDS_DEFAULTS.byHandle` (um balde de 10 kg vai numa mão só, pela alça), `hangingCarryPose` leva o braço ao lado do corpo.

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

## 0.13.5

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.13.4

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.13.3

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.13.2

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.13.1

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0

## 0.13.0

### Minor Changes

- 7856ce6: Fome e sede do jogador, e o efeito dos itens no corpo.

  - `game-player`: porte do `needs` do jogo do time (fome e sede de 0 a 100, começam em 20, sobem no relógio do jogo, mais rápido correndo e mais devagar com vigor alto; acima de 90 tiram vida até a morte por fome e sede). `player.use(efeito)` aplica o efeito que o catálogo resolveu: comida e bebida pela saciedade e hidratação do item, analgésico cura, curativo estanca, álcool limpa a ferida, calmante tira o pânico. `createBodyVitals` dá o mesmo corpo a quem não usa `createPlayer`; o HUD ganha as barras de fome e sede e `createVitalsPanel` mostra a caixa do corpo sozinha.
  - `game-test-room`: a sala tem esse corpo. Comer, beber (pelo litro e pela sede do líquido), tomar remédio e fazer curativo mudam vida, fome e sede; a caixa do corpo fica no canto de baixo à esquerda e a legenda diz quanto cada uma mudou (fome 20 → 12).
  - `game-items-goods`: a sede de uma bebida sai do volume bebido, numa fonte só: a sede que um litro do líquido mata (`drink.thirst` de `LIQUIDS` do game-fluids) vezes os litros de um uso (a garrafa, ou uma dose do galão). 500 ml da garrafa e 500 ml do líquido no copo dão o mesmo (`drinkHydrationOf`).

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.12.3

### Patch Changes

- 712b7f9: Andar não arrasta móvel pesado (T8.1). `game-player`: `PLAYER_WALK_PUSH_NEWTONS` (100 N, a ordem da força de empurrar sustentada da ISO 11228-2 para um homem). `game-test-room`: o corpo da sala usa essa força como `strength` do walker (`EngineBody.pushNewtons`), de modo que um sofá de 28 kg (atrito 115 N) para o jogador e uma cadeira leve cede; a caminhada por `moveBy` registra o esbarrão (`bump`) como no `own`.

  `game-player`: `footRestHeight` (o repouso de um pé redondo sobre o chão). `game-test-room`: o teleporte do jogador no motor põe o corpo onde a cápsula de fato repousa (bacia côncava: alguns milímetros acima do centro), não onde o chão está no centro.

## 0.12.2

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0

## 0.12.1

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0

## 0.12.0

### Minor Changes

- 7fcd9d8: O jogador da sala ganha o ponto `Locomotion` (TS.9g a TS.9m): o caminho `own` é o código de sempre, movido sem mudar comportamento; com `host.physics` (laço do motor) o corpo é um `createWalker` no mundo (`player-body.ts`), com o veto dos blockers, `kickLight` desligado, câmera na fase `present`, nocaute e batida, sentar/voar/veículo por `park`/`unpark` e o avatar lendo os pés desenhados. `Walker.teleport(feet)` novo no `game-player`; `Player.hold`, `Player.engine`, `drawnX`/`drawnZ` e o `bodiless` do `footing` na sala. Com `physics: 'own'` nada muda.

## 0.11.0

### Minor Changes

- 837d7f0: O jogador no motor (TS.9a a TS.9f): `pushCharacter` respeita o eixo y (pulo) e `CharacterDesc.gravity?` (9,81); `setCharacterShape` (três posturas, false se penetrar); `CharacterDesc.shadow?` e `characterBody` (cápsula-sombra); `readCharacterGround`; personagens no `saveState`/`restoreState`; `createWalker` no `game-player`.

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0

## 0.10.5

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0

## 0.10.4

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0

## 0.10.3

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0

## 0.10.2

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0

## 0.10.1

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.10.0

### Minor Changes

- 7e40a5b: Controlador de personagem atrás do contrato (spec 008, T4.1). `game-physics` ganha `createCharacter`, `moveCharacter`, `pushCharacter`, `readCharacter`, `teleportCharacter`, `characterSupported` e `removeCharacter` (sobe degrau de 18 cm, rampa de 30 graus, empurra caixa de 30 kg, é empurrado); `game-physics-jolt` os implementa com o `CharacterVirtual` por `CharacterId`; `game-player` aceita `PlayerWorld.controller` e traz `createPhysicsController`. Sem controlador o jogador anda pela grade como antes.

  Segurar, soltar e arremessar (T4.2): `grabBody` em `game-physics` (cinemático varrido contra o que é fixo, sem atravessar parede; solta como dinâmico e varrido) e `setContinuous` no contrato.

### Patch Changes

- Updated dependencies [7e40a5b]
  - @adatechnology/game-physics@0.3.0

## 0.9.2

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.9.1

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.9.0

### Minor Changes

- c6faa01: O corpo que anda em passos fixos deixa de tremer: `createStepPose` (game-player) guarda os dois últimos passos e mistura pelo `alpha` do agendador, e o distrito de referência desenha o corpo e a câmera por ele (a 144 Hz o corpo andava 0 ou 2 passos por quadro, variação de 118% na velocidade desenhada). Na sala, o braço da câmera em terceira pessoa volta a se afastar da parede (o `dt` da recuperação era sempre 0) e o olho sobe uma soleira ou borda de laje em poucos quadros, em vez de um salto de 4,5 cm.

## 0.8.1

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.8.0

### Minor Changes

- 81e70aa: Hands and holster (owner's rule, 2026-11-24): `planHands`, `drawBackOf` and `interactionHandsFor` in game-player; `rules.hands` and `weaponHandsOf` in game-weapons; the test room picks a small thing up in the off hand with the weapon still in hand, and a big thing or a push first puts the weapon away in the slot that fits (`bodySlots`, default a hip holster) or drops it to the floor, drawing it back after.

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.7.0

### Minor Changes

- fcf6f83: `@adatechnology/game-player/hud`: o HUD do corpo (vida, fôlego, sangramento, infecção, ferimentos, arma e munição, nome da cena, mensagens e mira em primeira pessoa) e a tela de morte ("Você morreu", causa, tempo sobrevivido, "Reiniciar cena" com Enter/R e "Voltar ao início"), em DOM e sem three.js, com textos em pt-BR e en.

### Patch Changes

- c8b5c71: Spec 008 (fases 1–3 até a T3.8): motor físico Jolt Physics como opção do kit, desligado por padrão.

  - Pacotes novos: `game-physics` (contrato do motor, fila de despertar, medidor de custo) e `game-physics-jolt` (adaptador do Jolt). O Jolt é escolhido por `physics`; sem ele, o solver próprio segue como hoje.
  - Entulho de explosão opcional (`blastDebris`): as peças despertam em lotes, com o mínimo e o máximo ajustados pelo custo medido na máquina.
  - Colisores fiéis ao desenho:
    - a caixa só vale quando as faces estão cobertas;
    - se as faces não estão cobertas, a peça colide pelos triângulos (batentes e molduras não são mais placas maciças).
  - Portas e janelas sem peças nascendo umas dentro das outras.
  - Fiação e canos se soltam em trechos (`segmentLimits`), cortados em lajes e paredes.
  - O chão é montado ao longo do caminho de peças rápidas.
  - Os estilhaços de granada sorteiam por alvo: um objeto novo na cena não muda mais onde eles caem.
  - A mão empurra a porta que se afasta, em vez de seguir a folha (spec 004).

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
- 1dea1ac: Pushing furniture with what rests on it, and being shoved by a horde. The push now speeds up as a person does (`accel` in `FurniturePushRules`: the force left over the friction over the mass, at most 1.5 m/s², braking at 3 m/s²), so a cup on a pushed table rides along, and a sudden stop (the piece hits something, or the player lets go) throws what rests on it forward with the speed it had (`slipsOnTop`, `frictionFor`, `pushAccelerationFor`; each step reports `velocity`, `acceleration` and `stoppedFrom`). The agents of a crowd stop at the faces of the host's movable furniture (`crowd.setMovables`), lean their force on it with the arms out and the body forward (`numbers.shoveForce`, the look's `shoveLean`), and their forces add up (`crowd.shoves`); the host moves the piece at the speed that force gives it (`ModuleHost.movables` and `ModuleHost.shove`). The test room's table is pushable, carries what rests on its top and adds its mass to the push; a module's bodies shove what the player can push, a piece too heavy for one of them moves for three, and a shoved piece stops at the player. The crowd bench has a `furniture_shove` scene.

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.5.8

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.5.7

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.5.6

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.5.5

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.5.4

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.5.3

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.5.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.5.1

### Patch Changes

- 9a151ad: `urgent` on a play (`PlayOptions`, `SoundRequest`): the voice is built at once instead of in the deferred start queue. The body's sounds use it (footsteps, jump, landing, swing, hit): at a low frame rate the queue started the hit of a knife, an axe or a bat 60 to 500 ms late, or dropped it.
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.5.0

### Minor Changes

- 15046ce: Body sounds by action and by floor. `game-contracts` names them (`footstep_<surface>_<walk|run>` on 12 surfaces, `land_<surface>_<light|heavy>`, the swing and the hit of each blow, hurt, bite, grab, body fall) with `surfaceOfMaterial` and the `footfall` host event; `game-audio` answers every id with `BODY_FOLEY_BANK` (four takes each) and adds sound sets (`SoundBank.sets`: a take that never repeats, at ±4% of rate, through `retunePlan`) and `SoundRequest.delay`; `game-player` emits the ids (`sound.ids`, the team class stays in `sound.sound`), reads the floor (`world.surfaceAt`, `input.surface`) and steps on the host's footfalls (`input.footfall`); the player body says when a heel is down (`footfall()`); the test room sends the footfalls, plays the jump and the landing on the floor under the feet, the swing just before the contact and the hit with it.
- 455522d: New `./testing` subpath on each package that ships a test area or bench (spec 005, D6): `import { createXTestModule } from '@adatechnology/game-<pkg>/testing'`. The test areas, benches and their texts moved behind it so the runtime entry does not carry them. Nothing is removed: every export that used to be on the package root is still there, `@deprecated`, and will be removed in the next major. The ESM build splits chunks (`splitting: true`), so the root and `./testing` share one copy of the module-level registries.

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

- 7051d83: Opening doors by hand: a tap of E on a door, lid or drawer of furniture or a vehicle (any part an `open_*` clip moves) opens or closes it. The player steps up to the handle, the hand takes the free edge and follows it in first and third person, the leaf swings at a speed set by its mass and stops at what is in its way, a door that swings into the player makes the player step back, and a locked leaf only rattles (`createDoorUse` in game-player, `room.useLeaf`/`lockLeaf`). New sounds for the latch, the hinge, the leaf meeting the frame and the rattle. House doors use the same hand and body through the new `ModuleHost.reachFor`.

### Patch Changes

- 7f7dd06: A leaf left between closed and open goes the other way from where the last use sent it: a door that hit something while opening closes on the next E instead of trying to open again forever (`DoorUseTarget.lastGoal`, `DoorUseRules.endTolerance`; the room remembers the last way of each leaf). At either end the old rule holds, so a leaf put back by a reset opens.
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

## 0.3.1

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.3.0

### Minor Changes

- e5ac121: Pushing furniture: holding the interaction button against a piece fills a ring by its mass, then the player walks with it, slower with the load; `world.sweepBox` tests the volume of the piece before each step, an obstacle or too much mass locks it and the player strains; poses in first and third person, and a drag sound by material.

### Patch Changes

- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.2.4

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.2.3

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.2.2

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.2.1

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

## 0.2.0

### Minor Changes

- e6452f5: New package: the player's body (spec 001, T8.3), a literal port of the team game's player. `createPlayer` gives vitals from an attribute sheet (derived values as data),
  stamina, wounds that bleed and the bandage, the grab with six pushes or the knife, knock-downs, low-wall vaults, footstep noise, panic, the shove and the melee blow against
  any crowd (`PlayerCrowd`), and an optional individual infection (off by default: the normal world first). Every number has its source in `defaults.json`; the golden
  `game-player.json` (18 scripted runs of the game code) is replayed frame by frame. `createPlayerTestModule` is the `player_area` bench; texts in `en` and `pt-BR`; global `GamePlayer`.
