# @adatechnology/game-weapons-three

## 0.37.3

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-weapons@0.21.0
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-characters@0.9.1
  - @adatechnology/game-floorplan-three@15.0.4
  - @adatechnology/game-audio@0.16.13
  - @adatechnology/game-items-three@0.14.17
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-vfx-three@0.12.5

## 0.37.2

### Patch Changes

- Updated dependencies [38f41a9]
- Updated dependencies [85de81b]
  - @adatechnology/game-characters@0.9.0

## 0.37.1

### Patch Changes

- Updated dependencies [f1b2da2]
  - @adatechnology/game-characters@0.8.0

## 0.37.0

### Minor Changes

- d732b1b: O golpe de duas mãos mantém as duas no cabo e a ferramenta fora do corpo ao mesmo tempo: a subida e a volta são varridas junta a junta, sem trocar o ramo do braço, pelo caminho mais barato entre corpo, mão de apoio e vista (`sweepOver`). A mão de apoio escorrega na linha do cabo (`HandPathSlide.haft` e `aside`), não na linha da pegada ao fio, e não entra na dobra do cotovelo. Em 1ª pessoa o braço alcança com a escápula do corpo, a mão de apoio gira em volta do cabo redondo como a do corpo, e a mão que bate fica na vista, com o olho do momento (`ReachTrial.eye`). Também `armSwivelBetween` e `segmentsApart`.

### Patch Changes

- d1d37a8: O golpe planeja os dois braços inteiros, não só a mão que segura a arma: o antebraço e o braço ficam fora da cabeça num golpe mirado para cima, o ombro não vai além de 60° para trás do corpo, e o braço de apoio é marchado pelo golpe todo com o limite de velocidade do outro, sem atravessar o tronco nem dar a volta na cabeça num quadro.

  Em primeira pessoa, os dois braços e a arma entram no golpe e voltam dele em 0,16 s, em vez de saltar no primeiro e no último quadro.

  `HandStrikeTrack` ganha `support` (`HandStrikeArm`), o braço de apoio do golpe, e `game-characters` ganha `armThread`, `armEasiest` e `armLay`.

- fb023df: O golpe decidido no clique, sem mira segurada, faz de 58% a 70% menos contas e escolhe exatamente o mesmo golpe: a busca do braço guarda os momentos que não mudaram, larga cedo o que já custa mais que o melhor, não recalcula a linha do braço a cada cotovelo tentado nem reposiciona a arma inteira a cada pegada perguntada, e a pose do tronco é tentada sem resolver os braços.

  A vista roteirizada em primeira pessoa chega de volta ao ponto pedido depois de um golpe, em vez de só se aproximar dele: o golpe seguinte não é mais decidido de novo a cada quadro.

- 0446abb: O golpe sai na mira do olho no momento do impacto. Em primeira pessoa o corpo leva o olho durante o golpe e a sala acerta de onde ele está no impacto, mas a arma era desenhada na linha do clique, 22 a 27 cm ao lado do que acertava. Uma vista pedida por roteiro (`room.look`) acompanha os olhos do corpo durante o golpe em primeira pessoa e volta depois (`RoomAvatar.striking`, opcional: sem ele a vista fica parada como antes). O olho previsto olhando para baixo já não sai 4 cm alto, e a subida da arma não dobra mais o cotovelo além de 125 graus.
- af273df: O golpe foi redesenhado: o tronco fica de frente para o alvo e a face que bate vai à frente. O giro do corpo somava por cima do giro do clipe, desfazia a subida e dobrava depois do impacto (o taco terminava com o peito 180 graus virado e as mãos atrás das costas). Agora ele só cresce na batida, quadril e peito não passam da própria amplitude, e cada ataque diz quanto dele usa (`BodyCommit.turnShare`, obrigatório). A batida e o acompanhamento são uma varredura só das juntas do braço pelo ponto mirado, e o tronco só se curva quando a mira está abaixo do ombro: o taco no nível não passa mais por cima da cabeça. Também `ReachTrial.head` (opcional).
- 441d77b: Trocar o tipo de carregador (estendido) já mostra o novo na mão durante a animação, e não só no fim dela.
- Updated dependencies [d1d37a8]
- Updated dependencies [cd5ee20]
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
- Updated dependencies [af273df]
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
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-weapons@0.20.0
  - @adatechnology/game-audio@0.16.12
  - @adatechnology/game-floorplan-three@15.0.3
  - @adatechnology/game-items-three@0.14.16
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-vfx-three@0.12.4

## 0.36.2

### Patch Changes

- de7e9aa: Recarregar, puxar o ferrolho, conferir ou mexer num acessório correndo: a mão de apoio volta à arma e fica nela até a ação acabar (antes a corrida a devolvia ao balanço, e a pistola vazia não tinha o ferrolho puxado). `FirearmInHand` ganha `takesBothHands(action)`.

## 0.36.1

### Patch Changes

- de7bede: Pistola na mão: a mira a duas mãos leva a arma um pouco mais à frente, para os punhos dos corpos largos ficarem na amplitude deles e os dedos não entrarem na arma; o braço chega ao fim do alcance aos poucos, sem o salto do cotovelo na troca de guarda; em primeira pessoa a pistola apontada fica perto do meio da tela e a guarda alta não sai pela borda ao correr. Ao fim de uma ação (sacar, conferir, ferrolho, coronhada) a arma volta ao lugar junto com ela, em vez de parar e andar de novo.
- 141d075: A meia-volta com uma mão, com duas pistolas ou atrás do escudo volta a manter o cano erguido e a arma à vista em primeira pessoa, e a pistola apanhada do chão sai dele na mão. O golpe em quem volta a cair mira onde o corpo vai estar: a previsão (`FallAgain.foresee`, `createRisenAt`) segue a queda passo a passo e conta a reação ao golpe anterior.

  O braço recolhido para desviar de um corpo que cai é solto no tempo que resta até o contato: o soco guardado parava até 6 cm antes da pele, porque a volta tinha velocidade fixa.

  A meia-volta não aloca mais conforme o V8 embute ou não uma função: `about-face-alloc` ficava vermelho em cerca de metade das execuções.

- Updated dependencies [141d075]
- Updated dependencies [de7bede]
  - @adatechnology/game-characters@0.6.1

## 0.36.0

### Minor Changes

- ac0e219: Tiro na horda e sobreviventes armados. O `game-crowd` ganha `rayHitCrowd`/`shootCrowd`/`shootThrough`: o raio do tiro para no primeiro corpo da multidão antes do mundo (cilindro em pé ou deitado, região pela altura do acerto), o dano vem da energia do calibre na distância (`pointsFromEnergy`) e o corpo morto cai e fica no chão; sem corpo no caminho, o tiro segue para `world.shoot` da destruição. `createSurvivors` faz o NPC armado: escolhe o zumbi vivo mais perto no alcance e na linha de visada, mira, atira com a arma do `game-weapons` (cadência, rajada, recarga, munição) pelo mesmo caminho do tiro do jogador, recua sob ordem, limpa a pane da arma (`clearFault`), atira também no zumbi parado logo além do alcance (`stalledMargin`) e morre mordido. O monte de mortos ganha ângulo de repouso: o morto empilhado mais de 0,3 m acima de uma célula vizinha escorrega para ela, e a fila de mortos de uma horda vira rampa que se sobe, não uma crista de 1,6 m que segurava a horda atrás dela (dois hashes fixados de `game-crowd` mudam por isso). O `game-weapons-three` ganha `createFirearmInHand` (arma de fogo no corpo em terceira pessoa, coronha no ombro e cano na mira, postura de lado `blade` para a mão de apoio alcançar o guarda-mão) e o `game-characters-three` ganha `createSurvivorBodies`, `MannequinAvatar.setHeld` e `HeldTool.placed`/`blade` (ferramenta posta no corpo, as duas mãos alcançam as empunhaduras por IK). O `game-vehicles-driving` exporta `flyAlong` para voar um `FlightPath` já montado. O tiro visível: `createTracers` sai da sala de testes para o `game-render-three` (a sala e a batalha usam o mesmo, §17). A arma na mão ganha `setView` (em primeira pessoa a arma vai para a linha de visada, as duas mãos nela) e `update(dt, {fired, reloading})` (coice para trás e para cima a cada tiro, mão de apoio no carregador na recarga, braços por IK, §18); `HeldTool.update` repassa o movimento e `createSurvivorBodies` agacha metade dos sobreviventes atrás da barricada e todos na recarga e na pane (`crouchers`). O alcance da mordida do sobrevivente (`SURVIVOR_DEFAULTS.reach`) passa a ser o `attackRange` da horda (1,15 m; era 0,85 m). Horda variada: `HordeLook` ganha `stature`, `build` e `clothes` (cada tipo é um assado e seus lotes, poucas chamadas de desenho por tipo); `MannequinClothes` pinta camisa e calça como regiões de cor da pele do manequim (tronco e braço; pelve e pernas), com rasgos em manchas (`torn`), sem vértice novo. `UNDEAD_MANNEQUIN_LOOKS` passa a ter dez corpos (os dois sexos, estaturas e compleições, nove cortes e cores de cabelo e careca, tons de pele claros a escuros sob a palidez, roupas da paleta dos civis do jogo) e as juntas em tom escuro da própria pele, não mais o vermelho que lia como pulseira. O `game-crowd` ganha `targetBody` (raio do corpo do alvo; 0 por padrão, a horda do jogo original): com ele, nenhum agente fica dentro do corpo do alvo, que deixa de ser empurrado rua abaixo e a câmera em primeira pessoa não entra nas cabeças. `createSurvivors` passa a usar a grade de caminhada da multidão (`crowd.grid`): o sobrevivente nasce, é mandado e anda só em chão livre (corpo de `body` 0,3 m fora de carro, parede e barricada; desliza ao longo do obstáculo) e ganha o membro `manual` (o jogador conduzido pelo host). O sobrevivente que não se aproxima do ponto por `giveUp` segundos (preso contra um carro) desiste dele e luta de onde está. A escolha do alvo gasta no máximo `sightChecks` raios do host por passo (repartidos entre os sobreviventes; quem fica sem continua no passo seguinte de onde parou), sem alocar por escolha.
- 8b48faf: Coronhada em toda pistola e revólver de `HANDGUNS`: `whipOf` (tempos, velocidade e energia pelo peso da arma), ação `whip` da arma na mão, com som, e na sala de tiro a tecla G, que bate na região do corpo sob a mira, dá o passo que falta e recua depois. Marca de golpe contundente na pele do manequim: `bluntWoundOf` (`game-characters`) e `mannequin.holes.addBlow` desenham o hematoma, que passa de vermelho a roxo, e, sobre o crânio, o corte que sangra. Corrigido: ao trocar de clipe, a mistura partia de uma pose que já tinha a inclinação do olhar e a do golpe, e o tronco mergulhava ao começar ou parar de andar olhando para baixo. A mão que solta a arma desce e volta dobrada (`HeldTool.released.folded`), e quem bate firma os pés (`RoomPlayerShove.planted`): com W apertado o corpo entrava em quem apanhava.
- 3e41802: O escudo balístico entra no menu de armas: Shift+J, segurar J e o número, ou E ao lado dele, para pegar e largar. Largado, cai no chão, e a mão apanha o mesmo escudo de lá (`addObject().takeUp`, `ShieldInHand.lift`, `standByShield`). A pancada para no primeiro corpo ou escudo à frente (`against`), só conta no contato, e quem a leva recua em passos (`bashImpulse`, `shoved` em newton-segundo). Escudo contra escudo tem som próprio (`shield_clash`).
- 1958995: Meia-volta mirando: com a pistola na mira, S duas vezes rápido vira o corpo 180° (S segurado continua recuando de frente para o alvo). A arma recolhe à guarda, a cabeça vira primeiro, depois o tronco e o quadril, os pés dão a volta em passos sem deslizar, e a arma volta à mira olhando para trás, em cerca de um segundo, à vista o tempo todo em primeira pessoa (`FirearmInHand.lead`); a câmera gira junto nas duas visões, somada ao mouse, e nenhum tiro sai no caminho. Vale com uma mão, duas, par de pistolas ou escudo, de pé, andando para a frente ou de costas, agachado ou ajoelhado (levanta ao agachado, gira e volta ao joelho); sentado no calcanhar e deitado não. Em primeira pessoa, com o tronco inclinado, a pistola fica mais ao centro e a mão de apoio alcança o cabo. A regra e a pose são genéricas (`skeleton.createAboutFace`, `skeleton.createAboutFaceBody`, números em `ABOUT_FACE`) e servem a outra arma trocando só a guarda; a ligação ao boneco é `createAboutFaceTurn`, e o estande recebe `player.turnView`.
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

- cb904c5: Pistolas no boneco: cores de fábrica por arma, fratura exposta e órgãos no caminho da bala.

  - `finishesOf(id)` e `buildWeaponModelById(..., { finish })` cobrem as cores de fábrica de 16 armas curtas (a primeira é a de sempre); ferrolho e armação são pintados separados.
  - Cão em fresta própria no ferrolho e Five-seveN desenhada pela foto.
  - Tiro forte num osso de braço ou perna quebra e, com energia bastante, expõe a fratura (`boneStrikeOf`, `createMannequinFractures`).
  - A bala acha os órgãos no caminho (`organHarmOf`, `createMannequinOrgans`); `setLevel('xray')` mostra órgãos e ossos.
  - `GunnerSettings.finish` virou `finishes`, a cor escolhida por arma.

### Patch Changes

- e2d3525: Um buraco que chega à ponta de um tubo leva a ponta junto (o anel ficava desenhado no ar). O bloco arrancado de um poste tira do corpo só a largura dele. O gerador portátil é uma peça só. O bloqueio desce a luva ao tronco quando o soco não alcança o rosto, e o passo lateral abre os braços. O avatar do manequim mora em `src/avatar`. As pistolas montam em um terço do tempo: cilindros, guarda-matos e medidas são feitos uma vez e reusados.
- d19d3e4: Estaciona o golpe na mira (`specs/golpe-na-mira-design.md` §13.10): o golpe de arma branca volta a ser desenhado pelo movimento escrito, com a ferramenta presa na mão. Saem `armPinAt`, `WeaponFx.blowDecisions` e as métricas `blows_prepared`, `blows_decided_late` e `blow_begin_ms`.
- d522a88: As guardas da pistola cabem no braço: a guarda baixa pedia ao punho 25 a 36 graus a mais do que ele gira, a mão ficava torta no cabo e os dedos entravam 15 a 22 mm na arma. Agora cada guarda tem uma pose por câmera e por jeito de segurar (duas mãos, a de apoio por baixo do cabo, uma mão), alcançada pelos oito corpos, e nenhum dedo passa de 4,5 mm na arma. A arma desce para a guarda baixa em arco, em volta do ombro, e o cotovelo não estala mais no caminho.
- c52a242: A mão e a pistola não tremem mais andando nem correndo, nas duas câmeras. A corrida tem a fase aérea que faltava (`DemoSequence.push`, `RUN_PUSH`): o corpo troca de pé sem o tranco de 9 g de um quadro. A vista pelos olhos do corpo não bate mais num limite seco, e o que está nas mãos é posto no olho do mesmo quadro (`MannequinAvatar.steadiedEye`), não no do anterior. Correndo, a arma baixa pende de um braço que cede ao sobe e desce do tronco, numa inclinação que o punho alcança.
- 14def51: Guardar uma pistola não solta mais a geometria que as outras do mesmo tipo desenham (a cópia do modelo não a marcava como compartilhada), e a cópia fica igual ao modelo até o último bit.
- 300dc27: `buildWeaponModelById` monta cada pistola ou revólver uma vez e, da segunda do mesmo tipo em diante, copia a árvore já juntada (`model-copy.ts`), com os nós, as posições e os materiais que esquentam próprios de cada arma. A CPU do construtor cai cerca de 2 a 3,5 vezes (5 modelos medidos em Node; TH380 de 0,37 para 0,11 ms, máquina carregada); a primeira de cada tipo paga também uma cópia, cerca de 0,1 ms. Não é medida de quadro nem de GPU. O desenho é o mesmo, vértice por vértice.
- Updated dependencies [9744f12]
- Updated dependencies [00cabcb]
- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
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
- Updated dependencies [ac0e219]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [851ea95]
- Updated dependencies [8b48faf]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [d19d3e4]
- Updated dependencies [217b308]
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
- Updated dependencies [5f42442]
- Updated dependencies [c402610]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [22f8efd]
- Updated dependencies [e8165ee]
- Updated dependencies [0e53851]
- Updated dependencies [636b05b]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [7afc1f1]
- Updated dependencies [593a59f]
- Updated dependencies [1df776f]
- Updated dependencies [ad141a7]
- Updated dependencies [52cf9f6]
- Updated dependencies [9ed1423]
- Updated dependencies [78a0fbf]
- Updated dependencies [3013962]
- Updated dependencies [fc84838]
  - @adatechnology/game-characters@0.6.0
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-render-three@0.8.0
  - @adatechnology/game-floorplan-three@15.0.2
  - @adatechnology/game-items-three@0.14.15
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-weapons@0.19.0
  - @adatechnology/game-physics@0.14.0
  - @adatechnology/game-audio@0.16.11
  - @adatechnology/game-vfx@0.25.4
  - @adatechnology/game-vfx-three@0.12.3

## 0.35.0

### Minor Changes

- 9b0e62d: Armas brancas e ferramentas na mão do boneco novo (PR 4 do plano de animação).

  - `game-characters` (esqueleto puro): `createArmIk` (o braço alcança o punho por cinemática inversa sobre a própria cinemática direta do esqueleto, então todo limite de junta vale; alvo fora do alcance é reportado pelo erro, nunca cortado em silêncio; o giro em torno do cabo é livre) e `closureOf`/`applyClosure` (os dedos fecham no cabo pelas falanges, uma vez por configuração). `HAND_FRAME`, `palmOfWrist` e `wristOfHand` ligam a mão do jogo ao punho do esqueleto.
  - `game-weapons-three`: `createMeleeInHand` monta a arma branca na mão pelo mesmo caminho do jogo (modelo, pegada de `holdOfProp`, golpe de `TOOL_MOTIONS` por fração do golpe, destro/canhoto por `mirrorToolMotion`, alcance e pesos de `box-fx`) sem alocar por quadro; `createMannequinTools` lista, para cada animação de golpe, as armas da família (contrato de `game-weapons`) e seus golpes. As 18 armas das famílias e a pá (cavar, aterrar, golpear) entram.
  - `game-characters-three`: `createHeldRig` põe a arma no nó do punho, o braço no cabo e os dedos fechados; a sala do boneco ganha os seletores de arma, golpe, mãos e lateralidade (opção `tools`), e a fileira também empunha a arma.
  - Limites declarados (testes e PR): só uma mão (duas precisa de cadeia fechada), sem ferramentas de oficina, arremesso, arco, mira e recarga; o giro da mão de trabalho fica até 1,9 rad do que o placement do jogo pede (os limites das juntas), a solução aloca cerca de 1 KB e o polegar fica a cerca de 1 cm do cabo.

### Patch Changes

- Updated dependencies [b634e59]
- Updated dependencies [d14d484]
  - @adatechnology/game-vfx@0.25.3
  - @adatechnology/game-floorplan-three@15.0.1

## 0.34.5

### Patch Changes

- Updated dependencies [622e172]
- Updated dependencies [73e0afe]
- Updated dependencies [4e78996]
- Updated dependencies [27b8380]
- Updated dependencies [18dae89]
  - @adatechnology/game-floorplan-three@15.0.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-shapes-three@0.6.1
  - @adatechnology/game-items-three@0.14.14

## 0.34.4

### Patch Changes

- Updated dependencies [bdca65e]
- Updated dependencies [80e8900]
- Updated dependencies [e099193]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [0e1cc8a]
- Updated dependencies [2e30af0]
- Updated dependencies [d651052]
  - @adatechnology/game-floorplan-three@14.1.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-items-three@0.14.13
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-render-three@0.7.3
  - @adatechnology/game-vfx-three@0.12.2
  - @adatechnology/game-weapons@0.18.3

## 0.34.3

### Patch Changes

- Updated dependencies [5aa022f]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-floorplan-three@14.0.2
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-items-three@0.14.11
  - @adatechnology/game-render-three@0.7.2
  - @adatechnology/game-vfx-three@0.12.1
  - @adatechnology/game-weapons@0.18.2

## 0.34.2

### Patch Changes

- 66fecc0: Lighting a molotov by hand: the free hand's fist no longer faces straight ahead (which bent its wrist to the limit of the range in both cameras, the crooked arm); its fingers lean in across the body and down, along the forearm that comes from the hand's own side (`RAG_LIGHTING.inward`, `droop`).
- Updated dependencies [7ceb1ea]
  - @adatechnology/game-vfx@0.25.2

## 0.34.1

### Patch Changes

- Updated dependencies [b62b498]
  - @adatechnology/game-vfx@0.25.1
  - @adatechnology/game-vfx-three@0.12.0

## 0.34.0

### Minor Changes

- 94dcbd7: `weaponDrivers(def, { THREE, arsenal })` em `@adatechnology/game-weapons-three/testing` (spec 025, TA.0 passo 5): as ações de uma arma para o amostrador de pose de `game-characters-three` — `fire` (sacar, mirar, dois tiros, uma fase por passo do clipe de recarga — os marcadores de estágio, ou os passos do clipe quando ele não os tem —, alimentação tiro a tiro, guardar; lançadores pelo mesmo caminho), `blow` (os golpes da família) e `throw` (carregar e arremessar).

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-floorplan-three@14.0.1
  - @adatechnology/game-items-three@0.14.10
  - @adatechnology/game-render-three@0.7.1
  - @adatechnology/game-vfx-three@0.11.19
  - @adatechnology/game-weapons@0.18.1

## 0.33.1

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0

## 0.33.0

### Minor Changes

- 62e8b6a: O cano da arma na mão aponta para o que a mira cobre. `ModuleHost.aimTarget()` (novo, opcional) diz onde a linha da mira encontra o mundo (o raio do olho na 1ª pessoa, o da câmera de ombro na 3ª); a sala de teste o empresta (`body-frames.ts`, um raio por quadro) e o `game-weapons-three` gira o que atira (`turnBoreOnto`) em volta do ponto do cano junto da empunhadura até a linha do cano passar por esse ponto, nas duas câmeras e em toda mira; duas armas convergem nele. Mirando pela alça o cano fica paralelo sob ela, e a arma em recarga (ou o arco sem puxar) sai da mira aos poucos. Antes a arma ficava paralela à mira fora da linha do olho (e pistola, submetralhadora curta e duas armas seguiam só metade da inclinação): o cano passava ao lado da mira (até 51° a −70°) e o traçante saía da boca em ângulo com ele.

  Os lugares das mãos são assentados na arma com o grupo da mão em repouso: a palma no meio de uma peça (o punho do arco) saía pela face que o giro da arma anterior escolhia, e o arco depois de uma arma girada ficava 7,6 cm fora da pegada dele.

- ed40222: Guardar a arma (tecla J, spec 025 A4): arma longa vai às costas pela bandoleira só com o acessório `sling` montado; sem ele, cai no chão. `weaponHandsOf(arsenal, id, fitted)` diz se a arma tem bandoleira (`WeaponHands.sling`), `HandWeapon.sling` leva isso ao plano das mãos e `planStow` pendura a arma com bandoleira às costas (`BACK_SLOT`), o peito só com as costas ocupadas. Em 1ª pessoa a mão leva a arma pela vista no caminho entre a mão e o corpo (`HOLSTER_VIEW`, opção `eye` de `createHolsteredWeapons`): antes ela sumia em poucos quadros, sem a mão aparecer. `HeldHands.clear` tira do corpo o que estava guardado ao limpar a sala, e o lugar fica livre para a próxima arma.
- f9b37c3: Os dedos e o polegar fecham na superfície da arma que a mão segura, pelo mesmo `createFingerWrap` dos itens: o polegar não some mais dentro da arma ao mirar. `HeldTool` (game-contracts) é a arma que cada mão segura como desenhada; o módulo a empresta junto com os alvos (`setHandTargets(source, seat, held)`) e a sala chama `grasp` dos braços da 1ª pessoa e do corpo da 3ª com ela. O módulo de armas responde pelo nó desenhado (`Viewmodel.heldObject`, `WeaponFx.held`). O fechamento (`createFingerWrap`) passa a tratar o dedo que toca a coisa em todos os giros (polegar sob o guarda-mão): escolhe o giro com menos dele dentro, medido por paridade de cruzamentos em cada malha.

### Patch Changes

- 45d59b7: Ferramentas e lâminas na mão: o oco do punho fecha sobre o eixo do cabo (`HAND_FIST`), medido pelo corte do cabo no ponto da pegada (`crossSectionCentre`), e não mais sobre o centro da caixa do item; machado, cutelo, pé de cabra, foice, martelo e pá deixam de ficar ao lado da mão. O taco recua com as mãos na altura do ombro para não passar pela cabeça, e a mão de apoio da pá desce 27 cm no cabo.
- 8f92f2f: Ferramentas de duas mãos em 3ª pessoa (picareta, machado, lança, katana, pá, marreta, tacos): seguras pelo cabo à frente do peito, de cabeça para cima e cruzadas para o ombro de apoio, nunca no ombro como arma. O repouso é função da pegada e do corpo: o cotovelo procura o giro a partir do lado padrão (não de onde estava); a mão pedida para onde o último alcance a deixou, medido no corpo, fica com aquele braço (o alcance não reproduzia a própria resposta e a ferramenta deslizava quadro a quadro); e o peito gira para a pegada de apoio do repouso (`HandTargets.chestToward`, novo no contrato), não para onde a mão de apoio foi parar. A mão de apoio fechada num cabo que atravessa o punho gira em volta dele para o pulso ficar na sua faixa.
- a755cef: Barra de armas: as ferramentas que a Galeria não desenhou (martelo, machado, cutelo, facão, taco, pé de cabra e as outras 30 desenhadas por um item do `game-items-three`) ganham a miniatura do modelo que a mão segura, não mais a caixa genérica do balcão. Causa: o gerador de miniaturas (`tools/weapon-thumbnails`) desenhava o prop de caixas para toda arma sem modelo da Galeria; agora usa o mesmo `buildWeaponModel` da mão (item, explosivo do arremessável, e só então o prop).
- 2dd8ffd: Recarga cartucho a cartucho (calibre 12 de bomba e semiautomática, alavanca, ferrolho, M32, M79, lança-granadas avulsos): a mão de apoio fica na telha, no guarda-mão ou no punho da frente enquanto a outra vai ao cinto buscar cada cartucho. O limite de alcance entre as mãos media a mão de apoio contra a mão que estava no cinto e a arrastava até 27 cm para fora da arma a cada cartucho; agora mede contra a pega da arma.
- 737964d: Armas longas com trilho: a massa de mira dianteira fica apoiada no que está embaixo dela (trilho do guarda-mão, bloco de gás ou o cano nu), e não mais a uma altura fixa sobre o eixo do cano. Na CBC Pump ela flutuava 11,2 mm acima do cano (Benelli M4, IMBEL IA2 e Colt M4A1 também). A massa entra em `parts.sights` (`front_sight`).
- ebeae52: Mira no botão direito em toda arma: o olho vai para a linha das miras da arma (`sightLineOf`): pelo vidro da luneta quando ela tem uma, senão por cima da massa de mira, subindo o que for preciso para passar sobre a alça e o que houver entre o rosto e a massa; a massa (ou o vidro) fica no meio da tela, na frente do plano próximo e à vista. As miras que ficam ao lado do tubo (AT4, Carl Gustaf, RPG-7) levam a arma de lado até o olho, como as reais. A linha é medida no quadro da própria arma, pelas matrizes locais, e dá a mesma em qualquer giro da arma no mundo (antes, medida pelas caixas do mundo, mudava com a câmera). A coronha do M32 desce da dobradiça para trás e fica abaixo da linha do colimador (estava 3,4 cm acima e enchia a vista ao mirar).
- bf9d453: Miras desenhadas como as reais, para o olho mirando em 1ª pessoa ver o alvo através delas: toda luneta, ponto vermelho e ocular é um tubo aberto em volta do vidro (`tubeX` do kit, sem tampa maciça) e toda alça de dioptro tem o furo (`peep`, `ModelParts.aperture`). A linha das miras de uma arma com dioptro passa pelo meio do furo até o topo da massa (`sightLineOf`). Vale para `scope` (todas as lunetas e ópticas acessório), o PGO-7 do RPG-7, a mira do Carl Gustaf, o colimador do M32, a óptica da alça do G36 e o ponto vermelho sobre ela (a perna da frente da alça vira um arco), o SUSAT do L85A2, a mira do Tavor, a janela da óptica do PS90, a alça rebatível da AT4 e as abas do M72 (dioptro atrás, retículo transparente na frente). O vidro das ópticas (`M.lens`) passa de opacidade 0,9 para 0,35: continua tingido, mas o alvo aparece através dele.
- 2dc3844: Mira em 1ª pessoa com o olho onde o atirador o põe: nas armas longas, o rosto no pente da coronha, o olho 12 cm à frente da soleira (antes ficava 4 cm atrás dela, e a soleira enchia o pé da vista da CBC Pump); nos lança-rojões, o olho a 6 cm atrás da ocular ou da alça. A linha das miras passa a ser medida só do olho para a frente (`EyeRule` em `sightLineOf`). Arma sem pente onde o rosto deitaria (o lança-granadas de baixo do cano sozinho, um carregador por cima como o do P90) segue com o olho atrás dela.
- Updated dependencies [87cf302]
- Updated dependencies [b695b6f]
- Updated dependencies [b48e019]
- Updated dependencies [62e8b6a]
- Updated dependencies [6299565]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [ed40222]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [49cd170]
- Updated dependencies [35babfc]
- Updated dependencies [aca8447]
- Updated dependencies [f9b37c3]
- Updated dependencies [c6f8819]
- Updated dependencies [b3c24d3]
- Updated dependencies [a485465]
- Updated dependencies [5964d4d]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-weapons@0.18.0
  - @adatechnology/game-vfx@0.25.0
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-floorplan-three@14.0.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-vfx-three@0.11.18
  - @adatechnology/game-items-three@0.14.9

## 0.32.5

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0
  - @adatechnology/game-floorplan-three@13.5.1
  - @adatechnology/game-vfx-three@0.11.17

## 0.32.4

### Patch Changes

- Updated dependencies [f76943c]
- Updated dependencies [be385b3]
  - @adatechnology/game-floorplan-three@13.5.0
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-items-three@0.14.8
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-render-three@0.5.14
  - @adatechnology/game-vfx-three@0.11.16
  - @adatechnology/game-weapons@0.17.3

## 0.32.3

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-vfx@0.24.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-floorplan-three@13.4.3
  - @adatechnology/game-items-three@0.14.7
  - @adatechnology/game-render-three@0.5.13
  - @adatechnology/game-vfx-three@0.11.15
  - @adatechnology/game-weapons@0.17.2

## 0.32.2

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-floorplan-three@13.4.2
  - @adatechnology/game-items-three@0.14.6
  - @adatechnology/game-render-three@0.5.12
  - @adatechnology/game-vfx-three@0.11.14
  - @adatechnology/game-weapons@0.17.1

## 0.32.1

### Patch Changes

- Updated dependencies [ffb9128]
  - @adatechnology/game-vfx@0.23.0
  - @adatechnology/game-vfx-three@0.11.13

## 0.32.0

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
  - @adatechnology/game-weapons@0.17.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-floorplan-three@13.4.1
  - @adatechnology/game-items-three@0.14.5
  - @adatechnology/game-render-three@0.5.11
  - @adatechnology/game-vfx-three@0.11.12

## 0.31.1

### Patch Changes

- Updated dependencies [c2ccf16]
- Updated dependencies
- Updated dependencies [ed9920b]
  - @adatechnology/game-vfx@0.22.0
  - @adatechnology/game-floorplan-three@13.3.0
  - @adatechnology/game-vfx-three@0.11.11

## 0.31.0

### Minor Changes

- 1b25a3d: Pegada própria das armas que não tinham modelo ou eram seguradas errado: M203, GP-25 e AG36 como armas avulsas (tubo articulado, empunhadeira, recarga de uma granada), pistola .22 com modelo de pistola (duas mãos), arco composto, arco recurvo e besta com limbos, corda, flecha/virote e puxada (mão esquerda no riser, direita na corda; besta no ombro), Browning M2 sobre o tripé com as duas mãos nas empunhaduras, M134 com a empunhadura trazida para dentro da vista. Teste de catálogo: toda arma tem modelo ou motivo documentado, no tamanho real da tabela.
- bca9f27: Unaimed, first person sees the gun where the body holds it in third person (`heldOnBody`, the same `placeOnBody` pose seen from the eye) and eases it to the sights when aimed. The view's own hip holds and the lift that raised a gun until both hands were in view are gone.
- ca0b94c: First person draws the gun and the arms at their real size: the first-person layer is seen through the world's own lens (it keeps its cleared depth, so the gun never goes into a wall), a long gun held by both hands is shouldered as the body holds it, and a gun rises until the grips of both hands are in the view. `VIEW_HOLD` no longer has a `fov`; `isShoulderedInView` tells which guns are shouldered.
- 383663d: A reload takes what it loads from a real place of the body (the vest's magazine row, the belt pouch, the dump bag: new body sockets `pouchChest`, `pouchBelt`, `pouchBag` and `ModuleHost.bodySlot`), carries it to the gun in the hand and the old magazine falls as a physics body. A hand that goes to a part of the gun (charging handle, slide, bolt handle, safety) now stays outside the gun's solids and a hand on a part that turns turns with it.

### Patch Changes

- 5ed3b05: The handle of a bolt action closes at the rear of the receiver, over the trigger a few centimetres ahead of the grip, instead of at the front of the receiver (13 to 31 cm ahead on the long actions): the arm on the body reaches it.
- 9cdf9fe: A bow is reloaded from a hip quiver: the body has a `quiver` place (on the drawing hand's side, behind the holster), and the drawing hand takes a new arrow there and nocks it (`reload-feed.json` family `bow`, item `arrow`).
- 389bb5a: A weapon drawn by the generic prop throws its spent cases as its action does, read from the rule's fire modes and category: a revolver or a break action drops them when the reload opens it (back since #705), the rest on every shot; the cycle sound follows a pump, bolt or lever action. No weapon id is named.
- 2efde4b: The weapon hand stays on its grip under sustained fire. A gun's muzzle climbing under a burst brought its grip to within 5 cm of the plane of the eye, and the first-person arms counted
  that hand as gone behind the eye (7 weapons: the arm hung at rest, 17 to 38 cm off the gun); a hand now leaves the view only 10 cm behind that plane. In third person the M2 on its tripod
  and the bows are held at a grip within the arm's reach (the palm was 11 to 21 cm short of it). `hand-on-grip-first/third.test.ts` fire every weapon in each trigger style it has (single,
  burst, held) in each camera and keep the weapon hand's palm within 2 cm of its grip.
- 4709d8a: Hand targets are rotations again: the turn of a body socket (`ModuleHost.bodySlot`) and of a part of a gun is read from world matrices that the unevenly scaled body and gun shear, and was not a unit quaternion (|q| down to 0.9988 on the way to the belt pouch). The room squares the socket's axes before reading its turn (front kept, up squared to it), and the weapons module normalises the turn it reads from a part. The third-person wrist no longer passes its range on that trip (23 handguns and the M79 failed the arm-joint catalogue).
- fd469a5: The Browning M2 is held by its two spade grips (`ModelParts.spadeGrips`, points of the model, no new node) and carried mounted: the support hand no longer reaches for a handguard it does not have and is pulled into the head of the tripod.
- d99de35: A blade, club or tool in third person rests where the arm brought the hand (its pose kept against the body's placement), so the arms reach once a frame and the wrist stays in its range at rest; a blow eases from that rest into its clip and back. The one-hand chop and the bat's wind-up turn about the grip with the hand's path inside the first-person view; a sledgehammer is held with the right hand by the left at the knob.
- Updated dependencies [1b25a3d]
- Updated dependencies [383663d]
  - @adatechnology/game-weapons@0.16.0
  - @adatechnology/game-contracts@0.54.1

## 0.30.6

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-floorplan-three@13.2.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-items-three@0.14.4
  - @adatechnology/game-render-three@0.5.10
  - @adatechnology/game-vfx-three@0.11.10
  - @adatechnology/game-weapons@0.15.10

## 0.30.5

### Patch Changes

- 2ef7deb: In third person a gun is held where this body's hand gets to, not at a grown body's metres. `ModuleHost.holdFrame` answers a `HoldFrame` (a `HandPose` with `reach`, the arm's length from the shoulder joint to the middle of the palm); the player avatar measures it from its own bones (`PlayerAvatar.armLength`, `RoomAvatar.armLength`, `ArmReach.length`) and the test room lends it. `BODY_HOLD` keeps the grips of a grown body (`BODY_HOLD.reach` 0.593 m) and a body that reaches less far or farther holds every grip in proportion (hip, handgun, one-hand tool, a gun in each hand, the shouldered grip and a tool put away). A 1.60 m body with arms at 92 % had the weapon hand's palm 2 to 9.6 cm short of its grip with 30 guns of the catalogue (M134, MP5K, MP9, MAC-10, M249, FAL, AWM, RPG-7…); now under 2 cm with all of them.
- 4539aa9: In third person a blade or a tool held in one hand rests with its guard ahead of the body and out of the right hip (`BODY_HOLD.toolGrip` [0.06, -0.26, -0.38], scaled by the body's arm reach like the other grips), not low in the middle of the body where a machete's handle went into the hip; the reach of a blow (`TOOL_REACH`) is scaled by the arm's reach too. A new test holds every one-hand tool out of the trunk and the legs (no vertex over 5 mm into their meshes, held and through two blows) with a grown body and with a 1.60 m body with shorter arms.
- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-floorplan-three@13.0.2
  - @adatechnology/game-items-three@0.14.3
  - @adatechnology/game-render-three@0.5.9
  - @adatechnology/game-vfx-three@0.11.9
  - @adatechnology/game-weapons@0.15.9

## 0.30.4

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-vfx@0.21.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-vfx-three@0.11.8
  - @adatechnology/game-floorplan-three@13.0.1
  - @adatechnology/game-items-three@0.14.2
  - @adatechnology/game-render-three@0.5.8
  - @adatechnology/game-weapons@0.15.8

## 0.30.3

### Patch Changes

- Updated dependencies [ba73da5]
- Updated dependencies [ba73da5]
  - @adatechnology/game-floorplan-three@13.0.0
  - @adatechnology/game-items-three@0.14.1

## 0.30.2

### Patch Changes

- Updated dependencies [cffadf9]
- Updated dependencies [6b6498c]
  - @adatechnology/game-floorplan-three@12.0.0
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-items-three@0.14.0
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-render-three@0.5.7
  - @adatechnology/game-vfx-three@0.11.6
  - @adatechnology/game-weapons@0.15.7

## 0.30.1

### Patch Changes

- Updated dependencies [eda6584]
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-floorplan-three@11.0.0
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-items-three@0.13.0
  - @adatechnology/game-shapes-three@0.5.1
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-render-three@0.5.6
  - @adatechnology/game-vfx-three@0.11.5
  - @adatechnology/game-weapons@0.15.6

## 0.30.0

### Minor Changes

- dfd7dd2: Lança-chamas M2: os tanques de combustível são do corpo, não da mão. O modelo na mão é só a lança (`ModelParts.worn`, `buildWeaponModelById(id, { worn: 'separate' })`); em terceira pessoa o corpo carrega os tanques no slot `back` com a mangueira ligada à lança, e em primeira pessoa o jogador não os vê (antes ficavam 2 a 22 cm à frente do olho e a tela inteira ficava verde: 52% dos pixels). A moldura da visão (`viewKindOf`) passa a ter teste de cobertura da tela para todo o catálogo.

  Barra de armas: cada slot mostra o ícone da arma. O módulo diz o ícone de cada ferramenta do arsenal (`TestableModule.toolThumbnails`, contrato novo e opcional), inclusive das que nenhum item representa (armas genéricas, mão, chute, empurrão, punhos); os quatro que faltavam são gerados pelo gerador de miniaturas (`buildBodyActionModel`).

### Patch Changes

- a476260: `HandSeat` answers whether it moved the tool: the room reads the targets again and the arms reach again only then, so a gun is reached for once a frame (it was twice in third person).
- a476260: `createHangingCord`: a cord between two moving ends, hung again in place every frame on one geometry. The hose of the M2's tanks uses it instead of building and freeing a tube every frame.
- dfd7dd2: Pistol and revolver sights stand on the measured surface under them (they floated up to 12 mm), and every weapon's ejection port is a datum of its model (`parts.ejectSide`, the mark on the receiver): the case leaves the port along the side it faces in first and third person, not always to the right.
- 3ff15c5: Sights measure the surface under them once per shared geometry: building a pistol or revolver again no longer casts rays through every triangle nor recomputes bounds (shapes-bench back within budget).
- 2dd22cc: In third person the weapon hand's palm stays on its grip with every weapon held and fired. A gun carried at the hip (the M134) has its rear grip at 0.48 m from the shoulder, the elbow bent, instead of at the full length of the arm (0.56 m: the palm stayed 11.8 cm short), and a handgun or short two-hand gun is held a little nearer and lower (`BODY_HOLD.handgunGrip` [-0.13, -0.05, -0.40]: the MP5K's palm stayed 3.7 cm short). The arm-joints catalogue now holds the palm under 2 cm from its grip in the frames the hand holds it (a hand that leaves the grip to work a bolt is the bolt's own test).
- dfd7dd2: A blade, a club or a tool now stays closed in the fist through the whole blow, in both cameras. The arm stops where a person's does (the wrist turns only so far), and the
  tool used to keep the turn the arm could not follow, so it spun loose in the hand (30 to 96 degrees in third person) and the brass knuckles stayed behind the punch (25 to 48 cm).
  `HandSeat` (game-contracts, the second argument of `ModuleHost.setHandTargets`) tells the module where the hands really ended; the room reads it from the body
  (`RoomAvatar.reached`, from `createPlayerAvatar`'s new `reached`) in third person and from the first-person arms (`RoomFirstPersonArms.handPose`) in first person,
  the weapons module moves a tool rigid in the hand (`melee`, `tool`) with it, and the body reaches again for the other hand. Aimed weapons keep their aim.
  The axe, the pickaxe and the spear are held with both hands; the bat's windup goes back over the right shoulder instead of through the face, and the shovel's swing
  stays within the left arm's reach. `game-test-room` takes the first-person layer pass out of `room.ts` (`first-person-layer.ts`).
- Updated dependencies [3ff15c5]
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [cde4203]
- Updated dependencies [dfd7dd2]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
  - @adatechnology/game-floorplan-three@10.0.0
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-physics@0.11.2
  - @adatechnology/game-items-three@0.12.0
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-render-three@0.5.5
  - @adatechnology/game-vfx-three@0.11.4
  - @adatechnology/game-weapons@0.15.5

## 0.29.10

### Patch Changes

- dcdac05: In third person the weapon hand keeps the turn of its grip. The gun a body holds stays at the pocket of its shoulder: the first person's rule that raises a gun until its grips are in the eye's view no longer applies with a body holding it (it raised the gun 13 to 19 cm over the shoulder). The body's arm turns its elbow round the line from the shoulder to the wrist to where the forearm's turn and the wrist's bend keep the hand on its grip, instead of giving up the turn: a few steps from where the elbow was the frame before, nothing made per frame. The weapon hand's turn off its grip, held and fired, over the 137 weapons: median 70° to 0°, at most 14°.
- Updated dependencies [991b2e8]
  - @adatechnology/game-vfx@0.20.0
  - @adatechnology/game-vfx-three@0.11.3

## 0.29.9

### Patch Changes

- Updated dependencies [3421cd0]
  - @adatechnology/game-vfx@0.19.0
  - @adatechnology/game-vfx-three@0.11.2

## 0.29.8

### Patch Changes

- 64da83a: Arms bend only as far as a human arm does, in both cameras: `ARM_JOINT_LIMITS` (wrist flexion 80°, extension 70°, radial 20°, ulnar 30°, elbow 150°) with
  `wristAnglesOf`, `wristAllowedForearm`, `limitHandToForearm` and `elbowFlexionOf`. The first-person forearm now comes to a held hand from where the wrist
  lets it (the elbow a forearm behind the wrist, the shoulder following), instead of from an elbow pinned in the view that bent the wrist at a right angle;
  the avatar's reach keeps the same anatomical wrist range (it allowed 74° of sideways bend). The first-person hand's wrist ends at the joint with a ball on
  it, so nothing of the hand crosses into the sleeve when the wrist bends. A catalogue test measures every weapon held, fired and reloaded in both cameras.
- Updated dependencies [872bbaa]
- Updated dependencies [1a70d56]
  - @adatechnology/game-vfx@0.18.0
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-vfx-three@0.11.1
  - @adatechnology/game-items-three@0.11.8
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-floorplan-three@9.0.0
  - @adatechnology/game-render-three@0.5.4
  - @adatechnology/game-weapons@0.15.4

## 0.29.7

### Patch Changes

- Updated dependencies [af6b0b0]
- Updated dependencies [ba6dbbc]
  - @adatechnology/game-vfx-three@0.11.0
  - @adatechnology/game-vfx@0.17.0
  - @adatechnology/game-floorplan-three@8.1.1

## 0.29.6

### Patch Changes

- @adatechnology/game-floorplan-three@8.0.0
- @adatechnology/game-items-three@0.11.6

## 0.29.5

### Patch Changes

- Updated dependencies [a2bf6b3]
  - @adatechnology/game-floorplan-three@7.0.0
  - @adatechnology/game-items-three@0.11.5

## 0.29.4

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-floorplan-three@6.0.0
  - @adatechnology/game-items-three@0.11.4
  - @adatechnology/game-render-three@0.5.3
  - @adatechnology/game-vfx-three@0.10.15
  - @adatechnology/game-weapons@0.15.3

## 0.29.3

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-floorplan-three@5.0.0
  - @adatechnology/game-items-three@0.11.3
  - @adatechnology/game-render-three@0.5.2
  - @adatechnology/game-vfx-three@0.10.14
  - @adatechnology/game-weapons@0.15.2

## 0.29.2

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-floorplan-three@4.2.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-items-three@0.11.2
  - @adatechnology/game-render-three@0.5.1
  - @adatechnology/game-vfx-three@0.10.13
  - @adatechnology/game-weapons@0.15.1

## 0.29.1

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0

## 0.29.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-weapons@0.15.0
  - @adatechnology/game-items-three@0.11.1

## 0.28.0

### Minor Changes

- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

### Patch Changes

- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-items-three@0.11.0
  - @adatechnology/game-weapons@0.14.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-floorplan-three@4.1.4
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-vfx-three@0.10.12

## 0.27.6

### Patch Changes

- f92666d: Bancada de acessórios: U, K e L só ficam com a arma quando ela tem lança-granada, laser ou lanterna; sem a peça, a tecla segue para a sala (U abre as ações da peça na mira) em vez de avisar "sem lança-granada".

## 0.27.5

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0

## 0.27.4

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0

## 0.27.3

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0

## 0.27.2

### Patch Changes

- 2b28af5: A régua da granada desenhada passa a ser a do motor sem teto de giro nem amortecimento: 95% de 100 arremessos semeados em até 7 s e 8 m, nenhum acima de 8 s nem de 10,5 m.
- Updated dependencies [717951a]
  - @adatechnology/game-physics@0.7.1

## 0.27.1

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0

## 0.27.0

### Minor Changes

- bb1a998: A granada de mão e as cápsulas da sala são corpos do motor (TS.5): `ProjectileModel.body` (o colisor do modelo desenhado) faz a sala lançar a granada no mundo físico, varrida e girando, e só contar o estopim; sem laço físico a sala voa a granada como antes. `WeaponFx.clearLoose()` tira cápsulas, carregadores e fumaça do mundo e da cena, e a área de armas o chama no `onClear` da sala.

## 0.26.4

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0

## 0.26.3

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-floorplan-three@4.1.2
  - @adatechnology/game-items-three@0.10.7
  - @adatechnology/game-render-three@0.4.7
  - @adatechnology/game-vfx-three@0.10.11
  - @adatechnology/game-weapons@0.13.6

## 0.26.2

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-floorplan-three@4.1.1
  - @adatechnology/game-items-three@0.10.6
  - @adatechnology/game-render-three@0.4.6
  - @adatechnology/game-vfx-three@0.10.10
  - @adatechnology/game-weapons@0.13.5

## 0.26.1

### Patch Changes

- Updated dependencies [d7fa717]
- Updated dependencies [9f0a371]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-floorplan-three@4.1.0
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-items-three@0.10.5
  - @adatechnology/game-render-three@0.4.5
  - @adatechnology/game-vfx-three@0.10.9
  - @adatechnology/game-weapons@0.13.4

## 0.26.0

### Minor Changes

- ddffb9d: Granada M67 como desenhada no motor físico (spec 008, T4.3 reaberta). `game-weapons-three` ganha `explosiveCollider` (corpo, espoleta e alavanca, lidos das medidas do desenho em `M67_PARTS`), com C_rr 0,015 e sem amortecimento artificial: repouso em até 6,5 s e 8 m do pouso (limite do dono, 2026-11-26).

## 0.25.0

### Minor Changes

- ff790ea: Granada M67 como desenhada e cápsulas no motor físico (spec 008, T4.3). `game-weapons-three` ganha `explosiveCollider` (corpo, espoleta e alavanca, lidos das mesmas medidas do desenho em `M67_PARTS`), `casingCollider`, `spawnLoose`, `syncLoose`, `dropLoose` e a opção `physics` em `createWeaponFx`: com um mundo do `game-physics`, as cápsulas ejetadas pelos modelos da galeria viram corpos dele (C_rr 0,015, varridos, dormem sozinhos). Sem a opção, o salto próprio da galeria continua.

### Patch Changes

- Updated dependencies [7e40a5b]
  - @adatechnology/game-physics@0.3.0
  - @adatechnology/game-floorplan-three@4.0.0
  - @adatechnology/game-items-three@0.10.4

## 0.24.4

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-floorplan-three@3.1.1
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-items-three@0.10.3
  - @adatechnology/game-render-three@0.4.4
  - @adatechnology/game-vfx-three@0.10.8
  - @adatechnology/game-weapons@0.13.3

## 0.24.3

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-floorplan-three@3.1.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-items-three@0.10.2
  - @adatechnology/game-render-three@0.4.3
  - @adatechnology/game-vfx-three@0.10.7
  - @adatechnology/game-weapons@0.13.2

## 0.24.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-floorplan-three@3.0.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-items-three@0.10.1
  - @adatechnology/game-render-three@0.4.2
  - @adatechnology/game-vfx-three@0.10.6
  - @adatechnology/game-weapons@0.13.1

## 0.24.1

### Patch Changes

- Updated dependencies [32547af]
  - @adatechnology/game-floorplan-three@2.0.0
  - @adatechnology/game-items-three@0.10.0

## 0.24.0

### Minor Changes

- 81e70aa: A weapon put away is drawn on the body: `HostEvent` `holster` and `ModuleHost.bodySlot` (game-contracts), `PlayerAvatar.slot('hip' | 'back')` (game-characters-three), `createHolsteredWeapons`/`holsteredModel` (game-weapons-three: pistol on the hip, long gun across the back); the test room sends the events and lends the slots.

### Patch Changes

- Updated dependencies [9a2dcfb]
- Updated dependencies [81e70aa]
- Updated dependencies [81e70aa]
  - @adatechnology/game-floorplan-three@1.2.0
  - @adatechnology/game-weapons@0.13.0
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-items-three@0.9.1
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-render-three@0.4.1
  - @adatechnology/game-vfx-three@0.10.5

## 0.23.0

### Minor Changes

- 0b25285: The KA-BAR (uncommon), the katana (rare) and the brass knuckles (rare) are items of the goods catalog and turn up in the house loot: the KA-BAR in dressers, nightstands, the workbench and the tool shelf (drawers and garage), the katana in the wardrobe, the brass knuckles in dressers, nightstands and the wardrobe. Each is the same object as its weapon (`weapon` and `model` of the same id) and `game-weapons-three` draws the weapon with the item model of `game-items-three`, so the model exists once. The pool weight of an entry is small (0.06 uncommon, 0.03 rare, against 2 for a common entry) and only pools of six entries or more carry one, so each turns up in a few containers in a hundred; the reason in `tools/items-catalog/decisions.json` (`housePoolExtras`).

### Patch Changes

- 70c2677: Cápsulas e carregadores jogados pela arma na mão batem nas paredes, tetos e tudo o que a cena desenha, em vez de atravessar o concreto e só parar no chão: cada passo da peça em voo é sondado por `createSurfaceRaycast` (novo, sem o limite de 30 Hz do laser) e ela volta da superfície com a restituição dela. O raio ignora o que a própria arma joga (`userData.fxParticle`).
- b0ed45a: Cenários de empurrão da M67 e do P13: o mínimo que um corpo na metade de fora do alcance precisa andar cai de 3 cm para 1 cm. Desde que o empurrão passou a ser o impulso refletido de Kinney-Graham sobre a área que o corpo mostra, uma lata cheia a 5 m da M67 sai a ~0,55 m/s e desliza 2 a 3 cm, que é o que a física dá; o cenário reprovava esse movimento real.
- 6b82413: The body seen from outside closes its fingers around any tool that asks for a hand (`HandTargets.grip`, `gripL`): a knife, a sword held with both hands or a crowbar no longer sit in an open palm (only a firearm closed the fingers before). The second hand of a two-hand handle (the katana) closes as the first one does, and the brass knuckles are gripped with the rings ahead of the palm (`handle` option of the weapon item registry).
- Updated dependencies [cd5113c]
- Updated dependencies [ea549a5]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [f17aebb]
- Updated dependencies [0b25285]
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [8ebd34c]
- Updated dependencies [b37d94f]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [1fede95]
- Updated dependencies [334489c]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-floorplan-three@1.0.0
  - @adatechnology/game-items-three@0.9.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-vfx@0.16.0
  - @adatechnology/game-vfx-three@0.10.4
  - @adatechnology/game-weapons@0.12.2
  - @adatechnology/game-shapes-three@0.4.1

## 0.22.1

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0
  - @adatechnology/game-floorplan-three@0.14.2
  - @adatechnology/game-items-three@0.8.5

## 0.22.0

### Minor Changes

- d51063e: A casca do P13 que voa na explosão é montada uma vez: `createWorldExplosiveShells(THREE, defId, items)` devolve cópias que dividem as geometrias e os materiais do modelo gasto (marcados como compartilhados; `discardObject3D` de uma cópia não libera nenhum deles, `dispose()` libera). A bancada de explosivos monta o modelo ao receber a sala e voa uma cópia em cada explosão, em vez de montar o modelo e materiais novos a cada uma.

### Patch Changes

- 5df2bca: A mesa da área de explosivos fica no chão livre, à vista do P13, fora da calçada junto à parede. Desde o #281 as placas além do trecho que a explosão quebra ficam presas; em cima delas, a mesa só andava porque a calçada inteira se soltava.
- 2344fd6: O cenário de empurrão do P13 mede a mesa rasgada pelo centro de massa de todas as suas peças (onde cada parte está desenhada, pelo peso dela), não pela peça que ficou com o id do objeto. O mínimo continua 0,15 m.
- Updated dependencies [f4cf94f]
- Updated dependencies [0e0d121]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
- Updated dependencies [d5850bb]
  - @adatechnology/game-render-three@0.3.0
  - @adatechnology/game-vfx@0.15.0
  - @adatechnology/game-audio@0.14.0
  - @adatechnology/game-floorplan-three@0.14.1
  - @adatechnology/game-vfx-three@0.10.3

## 0.21.7

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-floorplan-three@0.14.0
  - @adatechnology/game-audio@0.13.6
  - @adatechnology/game-items-three@0.8.4
  - @adatechnology/game-vfx-three@0.10.2
  - @adatechnology/game-weapons@0.12.1

## 0.21.6

### Patch Changes

- Updated dependencies [9dc3676]
  - @adatechnology/game-vfx@0.14.0
  - @adatechnology/game-floorplan-three@0.13.3
  - @adatechnology/game-vfx-three@0.10.1

## 0.21.5

### Patch Changes

- Updated dependencies [f99694c]
- Updated dependencies [91bbed8]
  - @adatechnology/game-floorplan-three@0.13.2
  - @adatechnology/game-vfx@0.13.0
  - @adatechnology/game-vfx-three@0.10.0
  - @adatechnology/game-weapons@0.12.0

## 0.21.4

### Patch Changes

- Updated dependencies [21b2d48]
- Updated dependencies [f3c98a9]
- Updated dependencies [5984ae4]
- Updated dependencies [779f9f4]
  - @adatechnology/game-floorplan-three@0.13.0
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-items-three@0.8.3
  - @adatechnology/game-audio@0.13.5
  - @adatechnology/game-vfx-three@0.9.1
  - @adatechnology/game-weapons@0.11.2

## 0.21.3

### Patch Changes

- 08b9519: The muzzle flash stays on the muzzle while it burns. It was played into the world at the muzzle and stayed there, while the gun follows the view: turning the view at 2 rad/s, in the three frames the flash lives it slid 50 to 95 px back over the gun (onto the receiver and the trigger of a rifle, off the side of a pistol), more with a faster turn or the kick of a heavy round.

  - `EffectRequest.track` (`game-contracts`, with `EffectPose`): the live pose of the thing an effect belongs to, asked every frame while the effect lives.
  - `game-vfx`: an effect played with `track` rides on it. Its grouped pieces (the flash's cones and core) and its light keep their place on the thing; the smoke it throws leaves from the thing and stays in the air. `VfxWorld.follow()` moves them to where the thing is now, and `PlayOptions.track` carries the pose.
  - `game-vfx-three`: `VfxRenderer.present()` puts what rides on a thing where it is after the frame moved it, before drawing; a host that does not call it draws those effects one frame late.
  - `game-weapons-three`: the flash of the gun in the hands (and of its grenade launcher) tracks the muzzle mark, seen through the first-person lens.
  - `game-test-room`: calls `vfx.present()` once the modules have posed the gun.

  `muzzle-mark.test.ts` checks that every firearm with a model has its `muzzle` mark at the front of its barrel. `muzzle-screen.test.ts` now also measures the smoke and a shot while the view sweeps, in both views, and fails when a firearm has no muzzle mark.

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-vfx@0.12.0
  - @adatechnology/game-vfx-three@0.9.0
  - @adatechnology/game-audio@0.13.4
  - @adatechnology/game-floorplan-three@0.12.5
  - @adatechnology/game-items-three@0.8.2
  - @adatechnology/game-weapons@0.11.1

## 0.21.2

### Patch Changes

- Updated dependencies [6686e67]
- Updated dependencies [5f12ff1]
  - @adatechnology/game-weapons@0.11.0
  - @adatechnology/game-floorplan-three@0.12.4

## 0.21.1

### Patch Changes

- Updated dependencies [8585829]
- Updated dependencies [52b5701]
- Updated dependencies [472516c]
- Updated dependencies [4e2d44b]
- Updated dependencies [e66c9ca]
  - @adatechnology/game-floorplan-three@0.12.2
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-audio@0.13.3
  - @adatechnology/game-items-three@0.8.1
  - @adatechnology/game-vfx-three@0.8.1
  - @adatechnology/game-weapons@0.10.2

## 0.21.0

### Minor Changes

- e35ae17: The launchers under the barrel are drawn from their photos instead of one generic tube: the M203 with its ribbed barrel sleeve, receiver and loop trigger guard; the GP-25 with its short muzzle-loaded barrel, body, quadrant sight and its own raked pistol grip; the AG36 with its long housing over the barrel, ladder sight, pistol grip and loop guard. Each clamps up to the handguard of its host, and the tube still hangs from the sliding pivot the reload clip moves. The AG36 reference photo is now one of the launcher on a G36.

### Patch Changes

- 722990b: A cápsula e o carregador caindo deixam de tocar no nível do tiro: o banco do kit não dava ganho aos arquivos `casing_drop_*` e `mag_drop_*` (ficavam a 0 dB do tiro, os dois normalizados a -1 dBFS). Agora o nível vem de `data/sample-levels.json` (cápsula 32 dB abaixo do tiro, carregador 24 dB), com no máximo 3 cápsulas e 2 carregadores soando ao mesmo tempo por chão, e `SampleDefaults` aceita `choke`.
- 255af48: The Kalashnikovs' banana magazine and the Desert Eagle's guard and barrel nose are built once per model kit and shared (`sharedGeometry`), like the smooth stocks: triangulating their outlines on every build put the AKs 9 to 20 times over their shapes-bench baseline. The geometry is unchanged: no golden moves.
- Updated dependencies [722990b]
- Updated dependencies [82f44ab]
- Updated dependencies [c8a78e0]
- Updated dependencies [99183cb]
- Updated dependencies [1dea1ac]
- Updated dependencies [65147e9]
  - @adatechnology/game-audio@0.13.2
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-items-three@0.8.0
  - @adatechnology/game-vfx@0.11.0
  - @adatechnology/game-vfx-three@0.8.0
  - @adatechnology/game-floorplan-three@0.12.1
  - @adatechnology/game-weapons@0.10.1

## 0.20.1

### Patch Changes

- Updated dependencies [304dcc8]
  - @adatechnology/game-audio@0.13.0

## 0.20.0

### Minor Changes

- 4e8b8b8: Recorded sounds for the grenade launcher and the rocket: 33 CC0 takes from Freesound, credited in `assets/sfx/CREDITOS.md`. `launcher_40mm` (the 40 mm thunk of the M79, M32 and M203) and `rocket_launch` (an RPG-7 firing, three shots cut from one field recording, and more) are played by `WeaponAudio.launch`; the break-open reload (`barrels_open` and `barrels_close`, the hinged barrels of the M79 and of the break-action shotguns, which share the cue; `breech_open`, `grenade_load` and `breech_close`, the breech of a rocket launcher) and the rocket loading (`rocket_load`, `rocket_seat`) are the cues of the reload clips, whose hits are measured in `reload-sample-hits.json`; `explosion_rocket` is the blast of the rocket family; `rocket_motor_loop` is the motor of a rocket in flight, which the test room plays as one loop that follows the rockets in the air (`ROCKET_MOTOR`) and stops when the last one has burst. The recipes of the same ids stay as the fallback while a file decodes (the motor has a new one, `ROCKET_MOTOR_LOOP`).

### Patch Changes

- Updated dependencies [4e8b8b8]
- Updated dependencies [3f638d6]
  - @adatechnology/game-audio@0.12.0
  - @adatechnology/game-floorplan-three@0.12.0
  - @adatechnology/game-items-three@0.7.9

## 0.19.2

### Patch Changes

- Updated dependencies [89f1d9d]
  - @adatechnology/game-audio@0.11.0

## 0.19.1

### Patch Changes

- Updated dependencies [baaa7d4]
- Updated dependencies [694cad8]
  - @adatechnology/game-audio@0.10.0
  - @adatechnology/game-weapons@0.10.0

## 0.19.0

### Minor Changes

- c4b8218: The photo of the real weapon is now a small thumbnail in the bottom-left corner of the weapons room, opening large (with author, licence and the Wikimedia link) on a click, instead of a big card on the bench panel. `ModuleHost.cornerImage` (contracts) and the room's corner image with lightbox (test-room) are generic; the weapons module shows the photo only with the new `referencePhotos` option (default off, so the general test room shows none). The showcase no longer sends a bench sheet.
- ad5b433: The model kit gets a polished steel material (`chrome`): bright and glossy under plain lights, as the rooms have no environment map for a fully metallic surface to mirror. The Desert Eagle Mark XIX wears it (`chrome` option), as its reference photo shows.

  The Kalashnikovs (AK-47, AKM, RPK, AK-74, AKS-74U) get the stamped receiver of their photos (`kalashnikov`: low and long, the dust cover rising to the rear sight block, the long selector lever and the trunnion rivets) and the banana magazine as one smooth curved solid with its pressed side ribs, the RPK's the longer 40-round one. The anchors (`mag`, `bolt`, `grip`) and the reload stay as they were.

- bb5bf2e: Weapon models redrawn from the photo of the real weapon. The Desert Eagle Mark XIX gets a model of its own (`pistol-deagle.ts`) instead of the generic pistol: one flat-topped upper from the rear to the muzzle (the slide and the fixed barrel block in the same steel, the barrel's triangular nose on the front face, the rail on top), the large squared trigger guard as one piece of the frame, the ring hammer and the thick grip raked back 18°. The anchors (`slide`, `grip`, `mag`, `trigger`, `hammer`, `muzzle`, `eject`) are the pistol's, so the hands, the reload and the shot follow the new shape.

  The SVD Dragunov gets its thumbhole stock (`stock: 'svd'`: the comb with the cheek rest, the butt behind the hole and the bottom bar closing it at the foot of the pistol grip) and its chunky slotted wooden handguard with the gas block (`svd`), in `rifle-svd.ts`; no other rifle uses either option.

  The bolt-action rifles (Remington 700 and its .300 Win Mag and .30-06 hunting versions, M24 SWS, Steyr SSG 69) get the sporter stock of their photos (`stock: 'sporter'`, `rifle-sporter.ts`): the butt dropping from the comb to the toe, the wrist into the pistol-grip swell, the bedding under the receiver and the forend tapering under the barrel, instead of the straight bar on a tall block.

  The AK-47, AKM and RPK get the wedge-shaped wooden stock of their photos (`stock: 'ak'`): the comb falling a little and the belly falling a lot from the receiver to the steel buttplate. The generic 7.62×39 rifle wears the AK-47 model, so it changes with it.

### Patch Changes

- bae13c6: The Kalashnikovs' banana magazine and the Desert Eagle's guard and barrel nose are built once per model kit and shared (`sharedGeometry`), like the smooth stocks: triangulating their outlines on every build put the AKs 9 to 20 times over their shapes-bench baseline. The geometry is unchanged: no golden moves.
- 5cbfe7c: The smooth stocks (`profileSolid`) are triangulated once per kit and shared by every weapon that wears them, instead of on every build.
- Updated dependencies [c4b8218]
- Updated dependencies [5ce9f7b]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-audio@0.9.4
  - @adatechnology/game-floorplan-three@0.11.1
  - @adatechnology/game-items-three@0.7.8
  - @adatechnology/game-vfx-three@0.7.6
  - @adatechnology/game-weapons@0.9.2

## 0.18.1

### Patch Changes

- Updated dependencies [41760ac]
- Updated dependencies [e8cae79]
- Updated dependencies [3894641]
- Updated dependencies [8976efa]
- Updated dependencies [8888b33]
- Updated dependencies [b1f747f]
  - @adatechnology/game-floorplan-three@0.11.0
  - @adatechnology/game-vfx-three@0.7.5
  - @adatechnology/game-vfx@0.10.1
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-items-three@0.7.7
  - @adatechnology/game-audio@0.9.3
  - @adatechnology/game-weapons@0.9.1

## 0.18.0

### Minor Changes

- 20a6526: Four new weapons with models drawn from reference photos: FAMAS (carry handle over the whole top, grooved spigot, folding bipod legs), IWI Tavor (one olive polymer body, full-hand trigger guard, reflex sight on a short rail), L85A2 (steel body with SUSAT optic, tan quad-rail handguard) and Winchester 1887 (lever-action shotgun with tall receiver, big lever loop, wood stock and forend). New `look` option of the bullpup builder and `m1887` option of the rifle builder; the Steyr AUG and the other models are unchanged.
- 624ee79: A weapon in each hand, finished. The magazine change frees a hand as a person does: the other weapon is tucked in the belt (`rules.dualWield.stowSeconds`, 0.45 s), the free hand goes to the magazine well of the weapon being reloaded and back, the weapon is drawn again, then the same the other way round; neither weapon fires meanwhile. The contracts gain `HostTool.stowed`, the `stow` host event and `HandTargets.fingersL` (the left hand's index finger, as `fingers` is the right's); the first-person arms and the player's body curl each index finger by it (the body's right index now follows `fingers` too). Q (fire mode) and B (safety) act on the weapon of the hand that fired last, and X clears the stuck weapon (the last-fired one first).
- b6677b5: A weapon in each hand. `rules.dualWield` of the arsenal says which weapons go one in each hand (the pistols and revolvers by category, the Mini Uzi, Uzi, MAC-10, vz. 61, MP7 and the knives, machete and hatchet by id; a game changes the lists) and how much worse each one shoots then (`spread` 1.8x, `recoil` 1.35x); `canDualWield(arsenal, id)` answers it, and `setStance({ dualWield: true })` applies it and keeps the weapon from aiming. The contracts gain `ToolHand`, `HostTool.offHand` (the left hand's tool, with its own rounds and reload), `hand` on the tool events, a `MuzzleSource` and a `holdFrame` asked by hand. The weapon module draws the left hand's weapon out to the left, the left hand on the mirror of its grip, in both views (`VIEW_HOLD.dual`, `BODY_HOLD.dualGrip`, `oneHandHold`; a stock is folded while held in one hand), and lends each hand's muzzle, so each shot's flash and tracer leave its own gun. The test room: Shift+click in the weapon picker puts two of an eligible weapon in the hands (a second Shift+click changes the left one, a plain click goes back to one); the left mouse button fires the right hand, the right button the left hand (no aiming with two); R reloads the right one, then the left one; `room.setOffTool`, `room.offTool`, `room.useOff` and `room.reload`.
- 970f192: The Heckler & Koch G36, G36K and G36C as the real ones (compared with the photos in `assets/weapon-references.json`): the tall polymer receiver with the stock hinge and the trigger group housing, the skeletal side-folding stock, the grip leaning back, the translucent magazine with the rounds seen through it, and on top the carry handle with its optic and red dot (G36, G36K) or the long rail on two risers ending in the front sight (G36C, with a rail under its short handguard). New `g36` model option and `stock: 'g36'`, `magMat: 'smoke'`; the options are decisions of the catalogue (`weaponModels` in `tools/weapons-catalog/decisions.json`). The goldens of the three models and their silhouettes are regenerated.
- d3f6983: `assets/weapon-references.json`: a photo of the real weapon for each weapon of the arsenal, to compare each model with (123 of 141). Each one is a free Wikimedia Commons file (the image stays on the Commons servers) with its author, licence and page. A file a person checked is pinned (`pinned`, the G36C is not the G36); a weapon with no free photo of its exact model is listed in `missing` instead of borrowing another's. The weapon-thumbnails tool writes it (`node dist/cli.js references`).

  The weapons area gets a showcase: the `showcase_weapon` control puts any weapon with a model on a pedestal (the buffet of the furniture catalogue) behind the counters, turning slowly (`showcase_spin`), takes the camera close to it (`showcase_look`) and shows the photo of the real one with its author and licence, so the model can be compared with it.

  `BenchSheet.image` (game-contracts): a picture of the real thing a sheet is about, with its credit and page; the test room shows it over the scene, top centre, linked to its page.

- 5e7d154: Six more real weapons in the arsenal, each with its model, reload and real numbers (the source of each in `tools/weapons-catalog/decisions.json`, `creations`): AKS-74U, FN SCAR-L, M1 Garand, Accuracy L96A1, Mossberg 590 and FN M240B. A generic weapon now wears the model of a weapon of its own before a variant of another (`variantOf`), so a weapon added later never changes what the generic looks like.
- 0ce0b71: Three more real weapons in the arsenal, each with a model drawn after its photo and not borrowed from another weapon: MP40 (tubular receiver, magazine well, Bakelite housing and grip, ribbed barrel with the rest bar, stock that folds under), B&T MP9 (compact polymer block, magazine in the grip, vertical foregrip, top rail, stock that folds to the right) and FN PS90 (thumbhole stock with the trigger guard cut through the body, translucent magazine on top, integrated optic housing and the 407 mm barrel). Real numbers and sources in `tools/weapons-catalog/decisions.json` (`creations`); the models are `weaponModels` decisions with the new `mp40`, `mp9` and `ps90` builders. The FN P90 keeps its model.
- 0e47730: Four more real weapons in the arsenal, each with a model drawn after its photo and not borrowed from another weapon: PPSh-41 (one-piece wooden stock and body, perforated barrel jacket with the slanted muzzle brake, 71-round drum or curved box, tangent sight), Mauser Kar98k (long bolt action with the turned-down bolt handle, full wooden stock, one barrel band, nose cap with bayonet lug, internal five-round magazine), MG42 (perforated barrel shroud with the barrel-change opening, conical muzzle booster, front bipod, belt feed on the left, butt and pistol grip) and VSS Vintorez (integral suppressor over the whole barrel, AK-like receiver, skeletal wooden stock, 10-round box magazine). Three new calibres (7.62x25 Tokarev, 7.92x57 Mauser, 9x39) with their numbers, cartridge sizes and ammunition loads; the VSS carries the integral suppressor and its subsonic noise. Real numbers and sources in `tools/weapons-catalog/decisions.json` (`creations`, `calibers`, `archetypes`); the models are `weaponModels` decisions with the new `ppsh`, `kar98`, `mg42` and `vss` builders, and the new `beech` material. The three new calibres reuse existing gunshot profiles. No existing weapon changes.
- 5170e39: First lot, part C: the M32 multiple grenade launcher (Milkor MGL), the M18 smoke grenade, the Semtex charge, the KA-BAR, the katana and brass knuckles.

  - game-weapons: the `m32_mgl` launcher (six 40x46 mm grenades, 778 mm with the stock out and 565 mm folded, 5.3 kg, 75 m/s; launcher family `revolver`); the `smoke_grenade` explosive (`kind: 'smoke'`, no blast, fuse 1.0 to 2.3 s, coloured smoke for 50 to 90 s, new `ExplosiveDef.smoke` carried by the `Detonation`); the `semtex` explosive (500 g, 0.83 kg TNT, remote or about 30 s fuse); the melee weapons `kabar`, `katana` (two-hand) and `brass_knuckles` (harder punch over a smaller contact area than `fists`). Generated data comes from `tools/weapons-catalog` (`multiLaunchers`, `radii`).
  - game-weapons-three: a model of its own for each (`mgl` builder with the swing-out cylinder, front grip, collimator sight and folding stock; new `cylinder` model family that reloads and cycles like a revolver and is held as a long gun, with the support hand on `parts.foreGrip`; `buildHandheldModel` for the melee weapons, with a `support` mark for the second hand; the M18 and Semtex builders next to the other explosives).
  - game-test-room: a burning smoke canister lets out puffs of its colour through the effects world until its filling is spent and tells the host of no explosion; brass knuckles punch with the fists clip and the one-hand punch rule.
  - game-vfx: `semtex` blasts like the C4 (alias).

- 2321c3f: Four weapons of the first lot, part A2, drawn as their photos instead of inheriting another weapon's model: the SIG Sauer P320, HK USP and Walther P99 (new `design` option of the pistol builder: modular or polymer frame with a grip of its own, serrated slides, rails, squared or hooked trigger guard, the USP's external hammer, the P99's strap ridges and dimples) and the Colt Python (new `python` option of the revolver builder: ventilated rib, full-length underlug, walnut checkered grip with medallion, round trigger guard). Existing pistols and revolvers are unchanged; the four are added to the catalogue (creations and model decisions), with goldens, thumbnails and docs.

### Patch Changes

- Updated dependencies [20a6526]
- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [970f192]
- Updated dependencies [d3f6983]
- Updated dependencies [5e7d154]
- Updated dependencies [0ce0b71]
- Updated dependencies [0e47730]
- Updated dependencies [5170e39]
- Updated dependencies [2321c3f]
  - @adatechnology/game-weapons@0.9.0
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-vfx@0.10.0
  - @adatechnology/game-audio@0.9.2
  - @adatechnology/game-floorplan-three@0.10.3
  - @adatechnology/game-items-three@0.7.6
  - @adatechnology/game-vfx-three@0.7.4

## 0.17.1

### Patch Changes

- Updated dependencies [45fd34d]
  - @adatechnology/game-vfx@0.9.0
  - @adatechnology/game-vfx-three@0.7.3

## 0.17.0

### Minor Changes

- 6c569dd: Barrel heat is physical. `WeaponState.heat` is now the barrel temperature above ambient in °C: each round adds `share × muzzle energy / (barrel mass × 490 J/(kg·K))` (the whole shell for a shotgun), the barrel mass is its length times kg per metre of the category divided over the barrels a rotary gun has (`dimensions.barrels`, the M134 has 6; `dimensions.barrelMass` overrides it for a heavy or quick-change barrel), and it cools by Newton's law with `τ = 30 s + 250 s/kg × mass`, integrated exactly. An M4 reaches the warning after about 130 rounds of rapid fire instead of one magazine; a pistol or a bolt rifle at a bolt pace never does. `rules.heat` is now data in °C (`cap` 900, `displayMax` 750, `faultFrom` 350, `faultSpan` 200, `specificHeat`, `barrelShare`, `barrelKilogramsPerMetre`, `barrelFallback`, `cooling`, `visual.smokeFrom` 250 / `smokeSpan` 300 / `glowFrom` 450 / `glowSpan` 300); `perShot`, `decayBase` and `decayPerPoint` left the main rules and live in `rules.heat.gallery`, which `GALLERY_HEAT` sets so the recorded Galeria runs stay reproducible. New exports: `roundsToWarningOf`, `roundsToWarning`, `barrelMassOf`, `coolingTimeConstant`, `decayHeat`. `decayHeat` and `heatPerRound` take the barrel mass. In `game-weapons-three` the viewmodel smoke reads `visual.smokeSpan`, and the test area bench shows the barrel temperature in °C plus the new `rounds_to_warning` metric (rounds to the warning at the weapon's own rate of fire, from cold).
- f876baa: The minigun is carried at the hip, by its handles: a model can name where its hands go (`holdRight`, `holdLeft`) and how the body carries it (`carry: 'hip'`). The M134 names its right spade grip and the carry handle on top; in first person it is held low and to the right (`VIEW_HOLD.hip`, no sights to bring to the eye), in third person at the right hip, outside the body (`BODY_HOLD.hipGrip`). Every other weapon is held as before.
- 49b8d77: The first-person viewmodel, as shooters draw the weapon in the hands. `FIRST_PERSON_LAYER` and `ModuleHost.setViewmodelFov` (game-contracts) give a host a layer it draws over the world with the depth cleared and the lens of the tool. The test room draws it (its world camera leaves the layer out), takes first-person arms of its own (`firstPersonArms`: `createFirstPersonArms` of game-characters-three fits it) whose hands go to the tool's grips, and hides the body's arms from the eye (`setView(mode, camera, { arms: true })`). The weapons module puts the gun in the hands on the layer: held at the hip by kind (`VIEW_HOLD`: long gun, handgun, launcher, a tool in one hand carried point up), drawn through a lens per kind, brought to the eye by the right button (the sights on the line of the eye), with the sway behind the turn of the view and the bob of the step (`VIEW_MOTION`); the flash, the smoke, the casings and the tracer leave the muzzle as drawn (`toWorldLens`). The kick of a shot now comes back: 70 % of each kick returns within about a quarter of a second (`recoilReturn` of the room's player). Third person is unchanged: the body shoulders the gun.

### Patch Changes

- a92327a: The muzzle flash and the tracer leave the tip of the barrel as the screen shows it, in both views, at the hip and aimed, a shot or a burst. The flash was played on the clip's event, before the frame posed the gun with its kick, and the tracer stayed where the round left while the kick moved the gun away (13 to 70 px on screen, more in a burst). The flash is now played once the clips have posed the gun (`FxWorld.afterPose`), and a tracer from a muzzle a module draws keeps its start on that muzzle while it lives. `muzzle-screen.test.ts` measures every firearm with a model and fails past 6 px.
- Updated dependencies [6c569dd]
- Updated dependencies [49b8d77]
  - @adatechnology/game-weapons@0.8.0
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-items-three@0.7.5
  - @adatechnology/game-audio@0.9.1
  - @adatechnology/game-floorplan-three@0.10.2
  - @adatechnology/game-vfx-three@0.7.2

## 0.16.0

### Minor Changes

- 9a44330: Synthesized sounds measured from the recordings. `@adatechnology/game-audio/fitted` holds the fitted copy of every recorded sound but the vehicles (band gain curves and ringing partials per take, measured by `tools/sfx-sources/fit.mjs`), and `registerFittedSounds(engine)` puts them in place of the older hand-made recipes of the same ids, so a door, a shot or a footstep stays close to its recording where the files are missing or still loading. The test room registers them; the weapons play the fitted shot, reload step and case under the recorded id (`played.kind === 'fitted'`) instead of the synthesized layers until the files load.

  The kit ships its default recorded sounds again: the 1050 CC0 and CC-BY takes in `@adatechnology/game-audio/assets/sfx/<categoria>/` (credits in `CREDITOS.md`), and `pointSamples(engine, files, { baseUrl })` lets a game play its own files for any id (the id keeps the kit's numbers) without touching the kit. Git takes only the manifest's CC0 and CC-BY files there.

### Patch Changes

- Updated dependencies [9a44330]
- Updated dependencies [c8b0e40]
  - @adatechnology/game-audio@0.9.0
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-floorplan-three@0.10.1
  - @adatechnology/game-items-three@0.7.4
  - @adatechnology/game-vfx-three@0.7.1
  - @adatechnology/game-weapons@0.7.1

## 0.15.0

### Minor Changes

- d9f3302: The shot leaves the muzzle of the weapon drawn in the hands. `ModuleHost.setMuzzleSource` (with `MuzzlePose` and `MuzzleSource`) lends the host the muzzle of the tool the module draws: the weapons module gives the `muzzle` mark of the gallery model (or the front end of the generic prop, where a flame or an extinguisher's foam also leaves), and the test room starts the tracers there and, when the module draws its own muzzle flash, draws none of its own. Before, the room flashed and drew its tracers from a fixed point ahead of the eye, away from the weapon, while the module flashed at the real muzzle.
- 0e1bb14: Every gun closes the view in when it aims, not only one with a scope. `rules.aim.ironSightZoom` gives the iron-sight zoom of each weapon category (1.1x for a handgun up to 1.4x for a marksman or sniper rifle with no optic) and `aimZoomOf(arsenal, weapon, attachments)` answers the zoom of a weapon: the optic fitted (the AUG's integral 1.5x, an ACOG 4x), else the iron sights of its category. The right mouse button of the weapons area aims every firearm and launcher by it.
- 9e84e19: The gun in the first-person view is held at the hip instead of shouldered beside the eye. The view's own pose (`VIEW_HOLD`, used when the host says the view is the player's eye: `firstPerson`, which the weapons area reads from `ModuleHost.player().cameraMode`) puts the grip low and right where the right hand reaches, a handgun's higher and nearer the middle and a rocket launcher's on the shoulder, with the barrel parallel to the aim, so the sights stay below the crosshair and the muzzle points at it. The body still shoulders the gun in third person. The test room reports its real camera mode to the modules (it always said `first`).
- e507329: The weapon picker. `weaponMenu(arsenal)` lists the whole arsenal by group (firearms, melee weapons, explosives, tools) and category, sorted by name and with each brand weapon's maker; `genericWeapons` and `realLoadout` name the generic guns (the `9 mm service pistol`) and the real weapon that stands for each. The test room opens the picker with the key left of 1 (or its Armas button): a click equips the weapon and adds it to the hotbar, a search finds a weapon by name or maker in every group, and the default hotbar holds the real weapons instead of the generic guns.

  The explosives of the weapons gallery are ported (`buildExplosiveModel`: the M67, the molotov, the pipe bomb, the dynamite, the C4, the Claymore and the flashbang), so the throwables are drawn with their own model in the hands, on the counters and in flight (`projectileModel`) instead of the box of the generic prop. The M79 gets the gallery's model with a break action that folds down to load one grenade, a grenade launcher no longer fires a rocket's backblast, the claw hammer takes the item model of the hammer, and the pt-BR names of the weapons that showed in English are translated.

### Patch Changes

- 61a4a79: Cover counts in a blast's push as it stood when the blast went off, and for light things too. `blastShove` takes the cover's share off the speed after the cap (`sqrt(reach) * min(maxSpeed, ...)`): a bottle behind a kitchen cupboard was thrown at the cap like one in the open, since a P13 gives a 0.5 kg body far more than the cap; in the open nothing changes. The destruction renderer reads the cover of each piece and shoveable body when a part of the world goes off, before the blast tears the cupboard apart or throws the stove into the line. The P13 push scenario reads the cover at the same moment and at the middle of what is drawn of each body, and bounds what a sheltered body may move by its share of what one of its kind went in the open nearer the blast.
- be1b538: The recorded shots and reload steps load as a weapon comes to the hands, so the first shot after the page opens already plays its recording instead of the synthesized sound.
- Updated dependencies [8c11843]
- Updated dependencies [fb985db]
- Updated dependencies [6c3877d]
- Updated dependencies [d9f3302]
- Updated dependencies [e0aaf22]
- Updated dependencies [61a4a79]
- Updated dependencies [f362db3]
- Updated dependencies [54a1bcb]
- Updated dependencies [63adb4c]
- Updated dependencies [0e1bb14]
- Updated dependencies [bf407ec]
- Updated dependencies [1a5d6fc]
- Updated dependencies [e507329]
- Updated dependencies [78e76b0]
- Updated dependencies [33c09f1]
  - @adatechnology/game-floorplan-three@0.10.0
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-vfx@0.8.0
  - @adatechnology/game-vfx-three@0.7.0
  - @adatechnology/game-weapons@0.7.0
  - @adatechnology/game-audio@0.8.0
  - @adatechnology/game-items-three@0.7.3

## 0.14.2

### Patch Changes

- Updated dependencies [2aae2ac]
  - @adatechnology/game-audio@0.7.0

## 0.14.1

### Patch Changes

- Updated dependencies [157b90d]
  - @adatechnology/game-render-three@0.2.0
  - @adatechnology/game-vfx-three@0.6.0
  - @adatechnology/game-floorplan-three@0.9.3

## 0.14.0

### Minor Changes

- 8f07024: A blast pushes a body by its blast wave, not by a game coupling. `blast-impulse` reads the impulse of the wave (Kinney and Graham's side-on impulse, reflected on the body) from the charge in kg of TNT and the distance. `knockOf` takes the body's area and mass, so a hand grenade at 3 m moves a person a few tenths of a metre per second and a big charge close throws them. A body inside the lethal radius that the blast reaches falls where it stands, wounded, and lies longer. Cover that stops half the blast stops the fragments too. A body in reach is stunned, and the player's view sways while stunned.

  Each explosive of the arsenal gives its charge (`ExplosiveDef.tnt`: M67 0.24 kg, C4 0.76 kg, P13 1.5 kg, and so on). The charge travels on the detonation, the `explodes` spec, the destruction `explode` event and the host `explosion` event (`tnt`, `lethalRadius`). A blast without a charge takes one from its energy at the arsenal's scale. The horde keeps its own shove.

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-weapons@0.6.0
  - @adatechnology/game-audio@0.6.1
  - @adatechnology/game-floorplan-three@0.9.2
  - @adatechnology/game-items-three@0.7.2
  - @adatechnology/game-vfx-three@0.5.2

## 0.13.1

### Patch Changes

- 6b44b4e: Sons do dono fora do git: `loadUserSamples` registra os arquivos convertidos por `sfx:user` (em `.sfx-local/`, a partir de `user-sounds/picks.json`). Onde o SDK não tem gravação toca o do dono; onde tem, o SDK toca primeiro e o do dono fica de reserva (e em `user:<id>`). O painel de som mostra a fonte do que tocou (SDK, seu som, sintetizado) e ganha "Tocar o seu"; o catálogo ganha os usos novos (rajada .45, sacar, supressor, granada quicando, C4, passos em azulejo/grade/água/duto, escada, nadar, zumbis, helicóptero).
- Updated dependencies [6b44b4e]
  - @adatechnology/game-audio@0.6.0

## 0.13.0

### Minor Changes

- 672f918: Recorded firearm sounds: 231 takes cut from The Free Firearm Sound Library (CC0), the Restrained Firearms Soundpack and the Oculus Audio Pack 1 (CC BY 4.0) by `tools/sfx-sources/cut.mjs`. A shot plays the near and mid-distance takes of its calibre profile with a crossover by distance; each reload step plays its recording in the tier of the weapon's weight; a case's first bounce plays the recorded floor. Without the files the synthesized sounds play. `AnimationEventSpec.lead` fires a sound event early by real seconds, so the measured hit of each recording (`reload-sample-hits.json`) lands on the frame the part reaches its stop.

### Patch Changes

- Updated dependencies [4dce01e]
- Updated dependencies [fb6d690]
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [784a6b0]
- Updated dependencies [5d614c6]
- Updated dependencies [29782fc]
- Updated dependencies [106c0f5]
- Updated dependencies [9a151ad]
- Updated dependencies [4145cc9]
  - @adatechnology/game-audio@0.5.0
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-shapes-three@0.3.1
  - @adatechnology/game-floorplan-three@0.9.1
  - @adatechnology/game-items-three@0.7.1
  - @adatechnology/game-vfx-three@0.5.1
  - @adatechnology/game-weapons@0.5.9

## 0.12.0

### Minor Changes

- d97cf9f: Firearm sounds: a layered gunshot per calibre family (crack, blast, body, action, room or field tail, far boom) with 4 takes that never repeat back to back, ±4 % pitch, stereo side from the shooter, the arrival delay of sound (d / 343 s), a close-to-far crossfade at 25–80 m (a rifle still carries at 800 m), occlusion, indoor vs outdoor tails and a suppressor that keeps a supersonic crack. Cases landing sound by floor (concrete, wood, metal, dirt) and case type (pistol, rifle, shotgun hull); a bullet passing by cracks (supersonic) or whizzes (subsonic). The game's single burst stays as `shotModel: 'game'`. `ModuleHost.surfaceAt` gives the floor material; the room fills it from the terrain. The weapons area logs each shot sound and each case, and has a "shot indoors" control.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 455522d: New `./testing` subpath on each package that ships a test area or bench (spec 005, D6): `import { createXTestModule } from '@adatechnology/game-<pkg>/testing'`. The test areas, benches and their texts moved behind it so the runtime entry does not carry them. Nothing is removed: every export that used to be on the package root is still there, `@deprecated`, and will be removed in the next major. The ESM build splits chunks (`splitting: true`), so the root and `./testing` share one copy of the module-level registries.
- 455522d: `game-weapons-three` takes the item models by option (spec 005, D1 and D2): `items` on `createWeaponFx`, `createWeaponsTestModule`, `createExplosivesTestModule`, `buildWeaponModel`, `buildItemWeaponModel`, `itemModelOfWeapon` and `worldExplosiveItem`. Without `items` the weapons still draw with `itemModels` of `game-items-three`, as before; that default is deprecated and will be removed in the next major, and `game-items-three` stays a dependency until then. `game-items-three` exports `itemModels`, the value to pass.
- e0cddcd: `ViewmodelOptions.particleLimit` (spec 005, A9): the host's cap on casings and magazines alive at once, read at each spawn. Without it the 900 cap stands.
- be7bae5: Weapon props by instance (spec 005, D5): `createWeaponProps({ packs, patch, remove })` returns a set (`register`, `get`, `itemModelOf`, `buildItemModel`, `buildModel`) with the item model overrides of the weapons, shared with no other set. `defaultWeaponProps()` is the set behind `registerWeaponItemModel`, `itemModelOfWeapon`, `buildItemWeaponModel` and `buildWeaponModel`, which stay exported and `@deprecated` with the same results. The test area and `buildModeledProp` still read the default set.

### Patch Changes

- fab813c: Silent fallbacks now say so (spec 005, review item 12). `warnOnce(key, message)` in `game-contracts` warns once per key on the console, outside production. `createDestructionRenderer` and `createFluidRenderer` without `vfx`, `createViewmodel` (and `createWeaponFx`) without `effects` and `createWeaponAudio` without `engine` keep working with a world or engine of their own and warn once. The weapons test module makes its own audio only when it is first needed, so a room that lends the engine never triggers the warning.
- Updated dependencies [ce94d04]
- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [455522d]
- Updated dependencies [7b77aa7]
- Updated dependencies [41b9dd4]
- Updated dependencies [cbb20a2]
- Updated dependencies [d97cf9f]
- Updated dependencies [05fbba9]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [57c5a6f]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
- Updated dependencies [455522d]
- Updated dependencies [65ccb0c]
- Updated dependencies [455522d]
  - @adatechnology/game-floorplan-three@0.9.0
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-audio@0.4.0
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-render-three@0.1.0
  - @adatechnology/game-items-three@0.7.0
  - @adatechnology/game-vfx-three@0.5.0
  - @adatechnology/game-vfx@0.7.0
  - @adatechnology/game-weapons@0.5.8

## 0.11.3

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-vfx@0.6.0
  - @adatechnology/game-vfx-three@0.4.0
  - @adatechnology/game-items-three@0.6.2
  - @adatechnology/game-audio@0.3.6
  - @adatechnology/game-floorplan-three@0.8.3
  - @adatechnology/game-interactables-three@0.1.15
  - @adatechnology/game-weapons@0.5.7

## 0.11.2

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0
  - @adatechnology/game-items-three@0.6.1
  - @adatechnology/game-floorplan-three@0.8.2

## 0.11.1

### Patch Changes

- d28e38f: The hands always take the tool's scale (they shrank only to `scale ** 0.55`, so a weapon drawn smaller looked like a toy in them), and the wall pull reaches the weapon's own length when it is longer than `WALL_PULL.max`. A test fails when the hands and the weapon in first person are drawn at different scales.

## 0.11.0

### Minor Changes

- f8c2b21: Third person draws the weapon on the body at its real size: new optional `ModuleHost.holdFrame()` (the pocket of the right shoulder turned to the aim; null in first person), which the test room lends from the avatar's new `shoulder(side)`. The weapons viewmodel puts a long gun's stock in the pocket (a launcher slides back until its grip is in reach), a handgun or a one-hand tool at a ready grip, and caps the support hand's span at 0.5 m. Looking up or down no longer drives the arms into the body.
- 3642202: The weapon in the hands is the body's own, at its real size, in first and third person: no first-person scale-down and no offset in front of the camera. `holdFrame` (the pocket of the right shoulder) now answers in both views, and a host with no body gets the same pocket under the camera's eye. A gun with no stock slides forward so its grip is never behind the eye, a short two-hand gun is held at mid-chest, the grips of both hands stay above the bottom of the view (`HAND_IN_VIEW`, up to 0.3 m) and the weapon comes back from a wall (`WALL_PULL`, up to 1.2 m). The generic props ride the body too. The player's body no longer stops the weapon's contact and laser rays. The support arm's elbow tucks under the gun, so the forearm meets the handguard at 47 to 51 degrees off the aim.

### Patch Changes

- 3c97ac5: The explosives push scenario logs a person's row as plain numbers (kind, distance, outward) instead of the whole placed body, whose three.js objects made the room's behaviour log fail to serialise.
- 7d12878: The push scenarios leave a heavy piece of furniture the blast tore apart out of "every body moved outward" (its root can meet its own pieces in the air) while still checking that it moved, and the grenade's zombie lies off the line of every loose thing.
- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [9e0aa58]
- Updated dependencies [7051d83]
- Updated dependencies [a1ce099]
- Updated dependencies [53babb5]
- Updated dependencies [b8d2a17]
- Updated dependencies [4eb330f]
- Updated dependencies [711af5d]
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0
  - @adatechnology/game-items-three@0.6.0
  - @adatechnology/game-floorplan-three@0.8.0
  - @adatechnology/game-audio@0.3.5
  - @adatechnology/game-interactables-three@0.1.14
  - @adatechnology/game-vfx-three@0.3.6
  - @adatechnology/game-weapons@0.5.6

## 0.10.4

### Patch Changes

- Updated dependencies [3df0096]
  - @adatechnology/game-items-three@0.5.0

## 0.10.3

### Patch Changes

- Updated dependencies [73f3cf2]
- Updated dependencies [2a1bb17]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-floorplan-three@0.7.0
  - @adatechnology/game-vfx@0.5.0
  - @adatechnology/game-audio@0.3.4
  - @adatechnology/game-interactables-three@0.1.13
  - @adatechnology/game-items-three@0.4.1
  - @adatechnology/game-vfx-three@0.3.5
  - @adatechnology/game-weapons@0.5.5

## 0.10.2

### Patch Changes

- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- Updated dependencies [f68acce]
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [31fc87d]
- Updated dependencies [3aec7f3]
- Updated dependencies [31fc87d]
  - @adatechnology/game-items-three@0.4.0
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-floorplan-three@0.6.0
  - @adatechnology/game-audio@0.3.3
  - @adatechnology/game-vfx-three@0.3.4
  - @adatechnology/game-interactables-three@0.1.12
  - @adatechnology/game-vfx@0.4.4
  - @adatechnology/game-weapons@0.5.4

## 0.10.1

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-floorplan-three@0.5.0
  - @adatechnology/game-audio@0.3.2
  - @adatechnology/game-interactables-three@0.1.11
  - @adatechnology/game-items-three@0.3.2
  - @adatechnology/game-vfx@0.4.3
  - @adatechnology/game-vfx-three@0.3.3
  - @adatechnology/game-weapons@0.5.3

## 0.10.0

### Minor Changes

- 04d7e14: Safety animation (destravar): every weapon model now plays `safety_on` / `safety_off` with the weapon canting toward the eye, the shooting hand's thumb going to the lever (the support hand on the right-side lever of AK-style rifles) and the lever flicking, instead of a 0.12 s turn of the lever on the few models that drew one.

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-items-three@0.3.1
  - @adatechnology/game-audio@0.3.1
  - @adatechnology/game-floorplan-three@0.4.2
  - @adatechnology/game-interactables-three@0.1.10
  - @adatechnology/game-vfx@0.4.2
  - @adatechnology/game-vfx-three@0.3.2
  - @adatechnology/game-weapons@0.5.2

## 0.9.0

### Minor Changes

- df42f4b: The test areas use the pieces of the kit instead of boxes: the weapons counters are the buffet of the furniture catalogue, the shelves and the finds table of the items area are a workbench and a meeting table of the catalogue, the 1.80 m reference is a person the host gives (`person` of `createItemsTestModule`; `personSpecOf` of `game-characters-three` is exported for it), and the probe of the sound bench is what the host gives (`probe` of `createAudioTestModule`, a portable radio of the goods catalogue in the kit's room). Without `person` or `probe` the area draws none.
- df42f4b: Weapons the gallery did not model (bat, axe, machete, knife, hammer, crowbar, crossbow, wrench, extinguisher, blowtorch...) are drawn with the team's item model of `game-items-three` on the counters and in the hands, instead of boxes (`buildItemWeaponModel`, `itemModelOfWeapon`, `registerWeaponItemModel`).

### Patch Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.
- Updated dependencies [df42f4b]
- Updated dependencies [df42f4b]
  - @adatechnology/game-items-three@0.3.0
  - @adatechnology/game-audio@0.3.0
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-floorplan-three@0.4.1
  - @adatechnology/game-interactables-three@0.1.9
  - @adatechnology/game-vfx-three@0.3.1
  - @adatechnology/game-vfx@0.4.1
  - @adatechnology/game-weapons@0.5.1

## 0.8.0

### Minor Changes

- 8feb42f: An explosion shoves what is around it. `blastShove` (game-contracts) is the one rule, `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2`, with every number in `BlastShoveOptions` (the room's `blastShove` option, lent to modules as `ModuleHost.blastShove`). The destruction renderer uses it for its pieces and, with `shoveable`/`onLoosened`, makes a heavy object that is not fixed a piece when a blast reaches it. The test room marks heavy, free items that way, and wraps an item whose builder scales the root so that its spec, box and mass are in metres (a can of beans was 0.7 m and 460 kg). The characters test area pushes its people and knocks them down. The explosives area has scenarios that measure the push of a P13 shot and a thrown M67.
- b28f7ef: The weapons module brings its own scenarios against its real targets and weapons: the 9 mm dents the 10 mm steel plate and the .50 BMG of the Barrett goes through it, the 9 mm does not go through the concrete block, the pump shotgun drives pellets through the plywood, the hammer dents the steel plate and the cutting torch melts it (`target_steel_heavy_through_hole`, `target_concrete_stops_bullet`, `target_plywood_shotgun_holes`, `target_steel_hammer_dents`, `target_steel_torch_melts`). They replace the generic checks the test room used to ship over its demo items.
- 57078ff: The weapon in the hands lends its hand targets to the host (`host.setHandTargets`): the right hand on the grip, the left on the handguard or the pump, both on a handgun, the left to the magazine while it is changed. Models may name a `parts.grip` pivot.
- 6889db1: The hands work the parts a reload clip moves (`data/hand-work.json`: slide rack or thumb release on a pistol, charging handle on ARs and AKs after an empty reload, bolt handle, loading port, crane, belt cover), following the clip's own timeline; `ToolClipPlayer.running` exposes the clip time. The right index finger rests along the frame, goes to the trigger after a shot and pulls with the trigger part (`HandTargets.fingers.index`).
- d7b0b7b: `world_propane_p13` is the team's real model (`lpg_cylinder_13kg`, valve mesh `valve`) with a real mass and its gas, and the package gets the explosives test area (`createExplosivesTestModule`, id `explosives_area`, group Explosivos/Explosives): a kitchen corner with the cylinder, furniture, a zombie and a survivor, rings at the lethal and injury radii, bench actions to shoot, open the valve, light and throw it in a fire, a blast multiplier, narration in pt-BR and en, and four scenarios.
- f62305b: Reload sounds follow the animation: the reload clips carry `sound` cues (mag release/out/insert/seat, slide release, charging handle pull and release, bolt lift/pull/push/lock, a shell per round, pump, lever, cylinder, speed loader, barrels, belt cover, rocket, grenade, breech and tube) and the viewmodel plays each one at its second, scaled to the weapon's reload time. The recipes are data (`reload-sounds.json`), with a weight and material profile per weapon; `WeaponAudio.cue`, the `reloadCues` option and `createWeaponFx({ onSound })` are new. `ModuleHost.log` takes an optional entry `type` (the weapons area logs one `sound` entry per cue).
- f89a1aa: The reload log says which variant played: `WeaponFx.clips` gives the clips playing with their seconds, and the weapons area logs `kind`, the clip (`reload` or `reload_empty`) and its seconds at every reload start (pt-BR and en). Tests: an empty weapon plays `reload_empty`, one with a round chambered the tactical `reload`.
- 011e17a: Drive first-person muzzle smoke and flash scale from per-weapon data profiles (`smokeless`, `black_powder`, `suppressed`, `none`). Add `propellant` to `CaliberDef`, `.45-70 Government (black powder)` (`45_70_bp`), `MUZZLE_SMOKE` and `muzzleSmokeOf({ caliber, weapon, suppressed })` in `game-weapons`, parameterize `viewmodel_muzzle_flash` in `game-vfx` with smokeless defaults, pass the resolved profile through `createEffects().muzzleFlash` and `viewmodel-events.ts` in `game-weapons-three`, and refine the hot-barrel smoke wisp into a thin rising thread.

  Add a `gallery` smoke profile (never chosen by default) and optional `driftSpread`, `riseSpread`, `sideSpread` and `lifeSpread` values so the recipe can still reproduce the Arsenal gallery's original muzzle smoke exactly.

  Cool the barrel closer to real life: `rules.heat.perShot` is lower (a rifle magazine no longer glows), and the new `rules.heat.visual` (`smokeFrom`, `smokeSeconds`, `glowFrom`, `glowSpan`) sets when the player sees the hot-barrel thread of smoke (only above `smokeFrom` and for `smokeSeconds` after the last shot) and the red glow. `GALLERY_HEAT` keeps the numbers the Arsenal gallery recorded.

- 4c03a62: The weapon in the hands stays out of walls and its hand stays in view. `createWeaponFx({ contact })` (the test area gives it a raycast on the simulation clock) makes the weapon come back from a surface it would go through (`WALL_PULL`: a few centimetres of margin, at most 0.7 m, smoothed); the shooting hand raises the weapon when it would sit below the bottom of the view (`HAND_IN_VIEW`). A flamethrower pulls the trigger finger while the fuel burns.

### Patch Changes

- d111066: Complete the `en` accessory text: every attachment name is now in the English table (same text the catalog fallback gave).
- 9b27571: `ModuleHost.player()` returns a generic `PlayerState` (`position`, `yaw`, `pitch`, `crouching`, `speed`, `running`, `cameraMode`), and `HostEvent` gains `{ type: 'player' }` for when crouching or the camera mode changes. A host implementing `ModuleHost` must add `player()`. The test room answers from its player controller (not crouching, first-person camera for now).
- fcd0be6: The weapon models, the animals and the characters draw their geometry with game-shapes (`shapeGeometries(host)`), with the same bytes as before (exact goldens of 367, 27 and 281 cases). game-weapons-three no longer depends on game-props3d. The IIFE builds of game-props3d, game-interactables-three and game-weapons-three bundle game-shapes. `shapeGeometries` of a namespace it made gives it back.
- Updated dependencies [dba2c82]
- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [9d7e0c5]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [d796b0f]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [69ccd0b]
- Updated dependencies [642f290]
- Updated dependencies [285cf02]
- Updated dependencies [5679830]
- Updated dependencies [8842f5b]
- Updated dependencies [0604035]
- Updated dependencies [1b1d611]
- Updated dependencies [d610199]
- Updated dependencies [9b27571]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [024d0e8]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [fcd0be6]
- Updated dependencies [c21c718]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
- Updated dependencies [011e17a]
  - @adatechnology/game-items-three@0.2.0
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-vfx@0.4.0
  - @adatechnology/game-weapons@0.5.0
  - @adatechnology/game-interactables-three@0.1.8
  - @adatechnology/game-shapes-three@0.1.1
  - @adatechnology/game-vfx-three@0.3.0
  - @adatechnology/game-audio@0.2.1

## 0.7.2

### Patch Changes

- Updated dependencies [e29f38d]
  - @adatechnology/game-props3d@0.3.0
  - @adatechnology/game-interactables-three@0.1.7

## 0.7.1

### Patch Changes

- Updated dependencies [0aafb73]
  - @adatechnology/game-vfx@0.3.0
  - @adatechnology/game-vfx-three@0.2.1

## 0.7.0

### Minor Changes

- f49e466: The effects of the weapon in the hands move onto `game-vfx`, drawn as the Arsenal gallery draws them. `game-vfx` gets a solid-particle primitive (`MeshSpawn`, `MeshPool`, the `mesh` step: cone, open cone, sphere, icosahedron with their segments, additive or lit material, a place and a turn inside a group, a scale ramp, growth, drag, gravity, spin, fading opacity), the whole turn of a thing (`PlayOptions.orientation`, `Placement.orientation`: pitch and roll included), named numbers (`PlayOptions.values`, read with `variable(name)`), the expression `exp`, a flash light that holds its strength (`flash(..., steady)`), and four recipes in the weapon's own axes with the gallery's numbers and order of draws (`VIEWMODEL_EFFECTS`): `viewmodel_muzzle_flash` (an open cone, four small cones and a core for 55 ms growing from 0.6 by 0.9, a light of 4 k over 2 k metres, six spheres of smoke), `weapon_smoke_puff`, `launcher_backblast` (26 spheres and 14 icosahedra) and `flame_jet` (`floor(420 dt scale)` icosahedra a frame and, half the frames, a sphere of smoke). `game-contracts`: `EffectRequest.orientation` and `EffectRequest.values`. `game-vfx-three` draws the solid particles (`workshop-meshes`) and passes `orientation` and `values` on. `game-weapons-three`: `createWeaponFx({ effects })` and `createViewmodel({ effects })` play those recipes through the host's effect sink; without a sink the viewmodel makes a world of effects of its own (new dependencies on `game-vfx` and `game-vfx-three`). Casings, magazines, the flying rocket and the burning droplets stay as they were.

### Patch Changes

- Updated dependencies [a41fcb7]
- Updated dependencies [485acc7]
- Updated dependencies [d15e990]
- Updated dependencies [f49e466]
  - @adatechnology/game-audio@0.2.0
  - @adatechnology/game-vfx@0.2.0
  - @adatechnology/game-vfx-three@0.2.0
  - @adatechnology/game-contracts@0.13.0
  - @adatechnology/game-weapons@0.4.5
  - @adatechnology/game-interactables-three@0.1.6

## 0.6.2

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0
  - @adatechnology/game-audio@0.1.2
  - @adatechnology/game-weapons@0.4.4
  - @adatechnology/game-interactables-three@0.1.5

## 0.6.1

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0
  - @adatechnology/game-audio@0.1.1
  - @adatechnology/game-weapons@0.4.3
  - @adatechnology/game-interactables-three@0.1.4

## 0.6.0

### Minor Changes

- 0f9e616: `createWeaponAudio` now runs on `@adatechnology/game-audio`: the three primitives are recipes and the WebAudio trace is the one recorded before the change. New option `engine` to play on a shared engine (the weapons area uses the one the host lends in `host.audio`), with its own random stream. The reload, dry-fire and bolt sounds of the art scene replace the SDK's clicks as the default `MECHANICAL_SOUNDS` (steps `scene_tone` and `scene_noise`). `game-audio` is a dependency.

### Patch Changes

- Updated dependencies [7fd46fb]
- Updated dependencies [0f9e616]
- Updated dependencies [3a8cc95]
  - @adatechnology/game-contracts@0.10.0
  - @adatechnology/game-audio@0.1.0
  - @adatechnology/game-weapons@0.4.2
  - @adatechnology/game-interactables-three@0.1.3

## 0.5.0

### Minor Changes

- 6aa11f1: One sprite pool for the whole kit (T5.1f-g, spec 001). `game-vfx` gets `vfx.burst(kind, point, normal, count, speed?, options?)`, `vfx.spawn(...)`, `vfx.onLand(owner, fn)` and `vfx.sprites()` over 14 kinds (`data/sprite-kinds.json`, `patchSpriteKinds`; the numbers and the generator are the ones of the old `particles.ts`), with `floor` and `rise` spawn options; `game-vfx-three` draws them in two layers (`vfx-sprites-additive`, `vfx-sprites`). `game-destruction-three` and `game-fluids-three` delete their own `particles.ts` and use the pool (`ParticleKind` stays as an alias of `SpriteKind`; `FluidRendererOptions` gets `vfx` and `camera`; the destruction renderer plays the effects of the Phase 2 events through `eventEffects`, default `EVENT_EFFECTS_MAP`). `game-weapons-three` plays the muzzle flash and the casing of a shot seen from outside through `host.effects` (`muzzle_glock|ak|r870|barrett`, `casing_brass|shell|50`, by case type, in `data/world-effects.json`); the `shot` host event of `game-contracts` carries optional `origin` and `direction`, and the effect sink falls back from explosions to the Workshop recipes (`param` by index or id).

### Patch Changes

- 496b397: The test room shares one effects world (T5.1g). It creates a single `createVfxRenderer` (screen overlay in the container), passes its world to the destruction renderer, lends it to every module as `host.effects`, steps it once per frame, wraps its render in `applyCamera` (new `TestRoom.applyCamera()` for hosts that render themselves) and counts its pools in the `particles` metric. Grenades, rockets and charges play the profile of their explosive (`vfx.world.explosion(explosive, point, { direction })`; the destruction renderer keeps only the shove and the sound), and the `explosion` host event carries `explosive` (also for parts that blow up, from `explodes.effect`). New option `craters` replaces the floor with a deformable ground patch that big explosions dig into (default off). `game-weapons-three`: the explosives it puts in the world (fuel barrel, propane cylinder, car tank) name their effect in `explodes.effect`, so their blast is the explosive's profile.
- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
  - @adatechnology/game-weapons@0.4.1
  - @adatechnology/game-interactables-three@0.1.2

## 0.4.1

### Patch Changes

- 32a00c6: `mergeByMaterial` now comes from `@adatechnology/game-props3d` (new dependency); nothing changes for callers of the package. The thumbnails of the twelve melee weapons added for the goods catalog were generated (`weapon-svg/generated`, manifest and credits), and the weapons area test allows eight counters.
- Updated dependencies [76d15b6]
- Updated dependencies [50eee43]
- Updated dependencies [afffd1b]
- Updated dependencies [cc182c7]
- Updated dependencies [32a00c6]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0
  - @adatechnology/game-weapons@0.4.0
  - @adatechnology/game-props3d@0.2.0
  - @adatechnology/game-interactables-three@0.1.1

## 0.4.0

### Minor Changes

- 572f2fa: Item thumbnails. `game-contracts`: `TestableItem.thumbnail?` (an image URL or inline `<svg…>` markup), optional and additive. `game-test-room`: `TestRoomItem.thumbnail` and `InspectInfo.thumbnail`; the room draws the picture above the name in the catalogue buttons, in the search results and in the inspector of the aimed item, as a CSS mask over the text colour (a one-colour SVG follows the theme, tones go in opacity; an item without a thumbnail shows its name only).

  `game-weapons-three`: a thumbnail for every weapon of the arsenal and for the explosives that stand in the world. `assets/weapon-svg/generated/` holds a side-profile silhouette of the 3D model of each one (4:1, `currentColor`, deterministic, about 2 KB each), `commons/` the outline of a freely licensed Wikimedia Commons drawing where one was found (its own licence, see `LICENSE-NOTE.md`, `CREDITS.md` and `manifest.json`); `WEAPON_THUMBNAILS`, `weaponThumbnailUrl(id, base?)` and `DEFAULT_THUMBNAIL_BASE` resolve them (Commons first), and `createWeaponsTestModule({ thumbnailBase })` fills `TestableItem.thumbnail` (default `weapon-svg/`, `false` for none). The package now publishes `assets/`. The site build copies the folder to `site/dist/weapon-svg`.

### Patch Changes

- Updated dependencies [572f2fa]
  - @adatechnology/game-contracts@0.7.0
  - @adatechnology/game-weapons@0.3.1

## 0.3.0

### Minor Changes

- 86b68d7: 21 new weapons (data from `decisions.creations`, each number with its source and reason): `hk_mp5sd3` (integral suppressor), `fn_parafal`, `taurus_t4_civil`, `taurus_th380`, `mossberg_500_cruiser`, `hk_mp5k`, `hk_ump9`, `mini_uzi`, `hk_mp7a1`, `hk_g36`, `hk_g36k`, `hk_g36c` (integral 3x optic on the first two), `fn_m249`, `fn_minimi_para`, `fn_mag`, `rpk`, `sig_mpx`, `mg3`, `pp19_bizon`, `vz61` and `m134`, and the calibres `4_6x30` and `32acp`. The M134 has three modes (hand-held with a belt box, with the ammunition backpack, on a tripod), a rate range (`rpmRange`, 2000 to 6000, 3000 by default) and a barrel spin-up (`spin`). The GP-25 fits only AK weapons (not the SKS). A factory part that is subsonic with its parts on (the MP5SD3) has the subsonic effect in its base numbers. `game-weapons-three` draws them (two new builders: the M134 rotary barrels that turn with each shot, and the Bizon helical magazine), keeps the 77 gallery hashes and has its own golden for the new models; the weapons area has four columns of counters and the M134 on its tripod.
- bd41a66: Accessories in the hands (T1.7.6 and T1.7.7). `game-contracts`: `ModuleHost.command(ToolCommand)` asks the tool in hand to fit or remove an accessory, toggle a light or laser, fold the stock, switch to the launcher under the barrel or change the stance, and answers `{ ok, reason?, seconds? }`; `HostTool` gains `attachments`, `stock`, `suppressed`, `underbarrelActive`, `mass` and `aimSeconds`, and the `shot` event carries `suppressed`. All additive. `game-test-room` runs the command by the rule of `game-weapons` (the room is the bench: any accessory goes on) and reports what the tool carries.

  `game-weapons-three`: the model records where accessories go (`parts.frames`), what ships on the weapon (`parts.fittings`) and the stock meshes, without changing the default scene (the 77 gallery hashes stay). `rigStock` and `rigUnderbarrel` add the stock pivot (folds by `foldAxis` or slides in by `length - lengthCollapsed`) and the launcher pivot after the build. `fitAttachmentModels(model, fitted, kit, { catalogue, overrides, raycast })` draws the accessories on the wrapper: ports of the gallery (optics, rail, bipod, brakes, drum, belt box) and creations (suppressors, compensator, grip, light with a real `SpotLight`, laser with beam and dot, M203/GP-25/AG36, ammunition backpack, tripod, sling, magazines); `createWeaponsTestModule({ attachmentModels })` and `createWeaponFx({ attachmentModels })` replace or add builders. New clips (`stock_*`, `toggle`, `reload_ugl`, `shot_ugl`) and sounds (`stock_fold`, `light_click`, `attach`); suppressed shots use `computeShotSound({ suppressed })`. `FxLayers` gains `attachments` and `beams`. New dependency: `@adatechnology/game-interactables-three` (the cord of the sling and the belt).

  The weapons area has an accessory bench: one choice per mount of the weapon in hand (only what the rule accepts), the keys L (light), K (laser), V (stock; the room's kick where the weapon has no stock that moves) and U (launcher under the barrel), and the right mouse button aims through the optic where the weapon fires. The interactables test page also carries the weapons module.

### Patch Changes

- Updated dependencies [86b68d7]
- Updated dependencies [bd41a66]
- Updated dependencies [16c1453]
  - @adatechnology/game-weapons@0.3.0
  - @adatechnology/game-contracts@0.6.0

## 0.2.0

### Minor Changes

- a569662: BREAKING for exhaustive switches over `HostEvent`: a dud round is now its own `{ type: 'misfire', weapon }` event instead of a `shot` with `shots: 0`, so `shot` always carries one or more projectiles. `toolAnimationStep` maps `misfire` to the misfire clip, `toHostEvent` emits it, and the viewmodel, the box effects and the sounds no longer have to test for `shots === 0`.

  `ModuleHost.configureTool(settings)` takes `Readonly<Record<string, string>>` keyed by the id of the module's control (`condition`, `ammo_quality` for the weapons area; before it was `{ condition?, ammoQuality? }`). The test room applies the ids it knows and ignores the rest.

- 9666008: Cooking a grenade: a throwable with a timer fuse takes the pin out on the pull and is thrown on `release(origin?, direction?)`, which now returns the throw with the fuse that is left (`WeaponState.release` returns `TriggerResult | null`, and `WeaponState.cooking` says a pin is out); holding past the fuse sets it off in the hand (`Use` `throw` with `inHand`, and `cooked` for the seconds held). Impact, remote and wire throwables, and a long-fuse dynamite, still act on the pull. The rule emits `{ type: 'cook', phase: 'start' | 'throw' | 'burst', fuse }`.

  BREAKING for exhaustive switches over `HostEvent`: the test room reports the same `cook` event to modules, and `toolAnimationStep` maps it to the new `TOOL_CLIP.COOK` clip (started with the fuse as `duration`, finished on throw or burst). The room throws what is being cooked on release (and when the tool changes).

  Fuses: `ExplosiveDef` gains `fuseRange` (sampled per throw from a stream of its own, so the spread is not moved: the flashbang is the M84 delay of 1.0 to 2.3 s) and `fuseLength` with `burnRate` and `burnTolerance` (the dynamite is 0.03 m of safety fuse at 131 s/m ±10%). `WeaponState.setFuseLength(metres)` and the area's `fuse_length` control set a longer one; from `rules.explosives.placeFuseFrom` (10 s) the explosive is set down lit instead of thrown. `nominalFuse` and `sampleFuse` are exported, and `checkArsenal` reports a bad fuse number.

- 5314212: The weapons area draws each modeled weapon on a counter as one mesh per material (the model baked into its group and joined), instead of one mesh per part: about 12x fewer draw calls. The weapon in the hands keeps the model with its pivots. Archetypes that only borrow the model of a brand weapon (`ARCHETYPE_MODELS`) are no longer laid on the counters next to that brand; they stay in the catalogue and can still be held.
- f4da1a6: The weapons area finishes Phase 1. The weapon in the hands and the area play the shot sound from the calibre (energy and the distance from the listener, `computeShotSound`)
  and the mechanical sounds of the rule events through `mechanicalSoundOf` (reload stages, cycle, jam, clear, safety, dry fire, misfire); an `explosion` host event plays the
  game class by the distance from the camera. The bench of the module: layers `muzzle_flash`, `casings`, `magazines`; controls `condition` (rule and materials), `ammo_quality`
  and `sound_distance`; metrics `casings_live`, `magazines_live` and `heat` (max 100). Each generic archetype wears the model of the first brand weapon (lowest id) that points
  to it and fires the same way (`ARCHETYPE_MODELS`); melee, bow and throwables keep the simple prop. The area gets a fuel barrel, a propane cylinder and a car fuel tank in the
  east corner (`worldExplosiveItem`, with `explodes.chain` from the explosive data), so a bullet starts the chain reaction.
- 95a9b9b: The weapons are the ones the Galeria 3D do Arsenal drew. `game-weapons-three` replaces the boxes with a port of the gallery builders (pistol, revolver,
  rifle, bullpup, P90, break action, M2, rocket launchers, flamethrowers) for the 78 weapons in `data/models.json`, checked node by node against the page by
  `tools/golden` (the .50 BMG bullet is the only difference: 12,7 mm real against 13,0 in the page), with a cartridge and a case per calibre from its
  dimensions, worn-metal conditions (`new`, `used`, `worn`, `rusty`) and named parts. The weapon in the hands plays clips for the tool-animation
  contract of `game-contracts`: fire, burst, slide and bolt cycle, jam (stovepipe, double feed, failure to extract, misfire), clear, safety lever and the seven
  reloads (magazine swap, tube, top load, revolver, break action, belt, launcher and flamethrower), timed by the seconds the rule gives, with casings, spent
  cartridges, magazines, muzzle flash, heat glow and smoke from a seeded generator. The generic archetypes keep their low-poly prop. The test area lays all 117
  weapons and tools on up to six counters, asleep, each as one rigid body of its measures. `game-test-room` turns the jams of the weapon rule on again, calls
  `draw()` when a tool is picked up (the trigger answers `drawing` for the rule's draw time), and binds X to clear a jam and B to the safety.
- 462e8c6: Gunshot sound from the team game: `computeShotSound` (pure, no WebAudio) gives the sound class, gain, cutoff and duration from the calibre energy, the distance, a suppressor and indoors, using the game's class table and its distance muffling (`gain / (1 + d² × 0.004)`, `cutoff / (1 + d × 0.01)`, silent under 0.01). The game calibres sound exactly as in the game; the energy scales loudness, length and brightness around the class. Classes, curves, class picker and mechanical sounds are options of `createWeaponAudio(volume, options)`, and the noise is seeded (`seed`), so the same seed gives the same sound.

  New: `WeaponAudio.shotSound`, `mechanical(id)` (every `RELOAD_STAGES` id, `dry_fire`, `jam`, `safety_on`/`safety_off`, `clear_start`/`clear_end`...), `event(weaponEvent)`, `play(soundClass, volume, distance)`; `shot(energyJ, category, extras?)` takes the distance, suppressor and indoors. `game-weapons` exports `createRng`.

### Patch Changes

- 9666008: The revolver model draws as many chambers as the weapon holds (`options.chambers`, written by the catalog tool from the data): 7 on the S&W 686, 6 on the others and on the generic revolvers that borrow a brand model. This is an owner-decided deviation from the Galeria page, which draws 6 for every revolver.
- 85ac930: The tool clip player carries the remainder of a frame into a repeated round that leaves its delay in the middle of it (`time += dt - delay`), so the pose no longer depends on the frame step; `scaleClip` no longer yields NaN for a clip of no duration and `checkToolClips` reports one. Noise bursts of the weapon audio start where they can play whole in the 1.5 s buffer. The cone of a directional charge reaches an object by its bounding box instead of its origin.
- cd4aab5: `checkArsenal` (and so `createArsenal`) reports a `defaultCondition` or `defaultAmmoQuality` that the rules do not define, the rules patch ignores `__proto__`, `constructor` and `prototype` keys, and `weaponsLayout` throws when the weapons do not fit on the counters instead of stacking them on the last one.
- 478c444: Real models and handling rules. `game-weapons` ships 79 real weapons with brand and measures (launchers and flamethrowers included; plus the 42 generic archetypes, which the models point to
  through `archetype`), 28 calibres, 17 explosives, all generated by `tools/weapons-catalog` from the team deliveries, and `createArsenal`
  takes `explosives`, `patch`, `remove`, `include`, `rules` and `strings` and reports every inconsistency at once (`checkArsenal`). The runtime gains
  per-weapon speed and noise, `timings` (draw, reload, empty reload, per round, manual cycle, clear), `draw()`, reload by kind with its steps
  (`RELOAD_STAGES`), `volley` and burst `roundTimes`, jams on their own random stream (`seed ^ 0x6a09e667`, so the spread of a seed does not change) with
  `clearFault()`, a safety, barrel heat, weapon condition and ammunition quality, the noise of a burst, a minimal launcher, and `drain()` for the events.
  Breaking: jams are on by default (`rules: { faults: false }` turns them off), `TriggerResult` has new fields, the calibre noise replaces the weapon noise
  of the archetypes, and `WeaponsStrings` has new keys. `game-test-room` passes `faults: false` for its arsenal until the clear key arrives, maps the weapon
  events to host events and fills `HostTool` `fault`, `safety` and `heat`. `game-weapons-three` lays only the archetypes on the counters (three counters
  hold 39 weapons) until the new layout.
- Updated dependencies [d10c7f7]
- Updated dependencies [a569662]
- Updated dependencies [b3a5d99]
- Updated dependencies [9666008]
- Updated dependencies [9666008]
- Updated dependencies [f4da1a6]
- Updated dependencies [c0fcb62]
- Updated dependencies [85ac930]
- Updated dependencies [cd4aab5]
- Updated dependencies [478c444]
- Updated dependencies [462e8c6]
  - @adatechnology/game-contracts@0.5.0
  - @adatechnology/game-weapons@0.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [71fb367]
  - @adatechnology/game-contracts@0.4.0
  - @adatechnology/game-weapons@0.1.4

## 0.1.0

### Minor Changes

- 75ed299: New package: the three.js side of `@adatechnology/game-weapons`. Low-poly weapon models with the real weight of each weapon, the weapon in the
  hands with fire and reload motion, ejected casings (revolvers and break-actions dump theirs on reload), dropped magazines, sounds synthesized
  with WebAudio, and the weapons test area as a `TestableModule`: every weapon on counters, targets, and the presentation attached to the host.

### Patch Changes

- Updated dependencies [6022fe5]
  - @adatechnology/game-contracts@0.3.0
  - @adatechnology/game-weapons@0.1.3
