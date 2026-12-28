# @adatechnology/game-test-room

## 1.23.0

### Minor Changes

- e66699d: A ferida na mão ou no braço muda o que o corpo segura, no jogador e no boneco, com pistola e revólver. Mão gravemente ferida solta a arma na hora: ela cai da mão até o chão, como objeto, e aquela mão não pega nada até curar; curada, o E pega a arma de volta. Ferida no meio da recarga, a recarga para (`WeaponState.letGo`, comando `let_go` da sala): o que não foi concluído não é dado. Ferida leve na mão só enfraquece a pegada (`DisarmGrip.strength`: a arma agarrada ou golpeada sai mais fácil). Com o braço de apoio ferido a arma fica numa mão só e as teclas de recarregar avisam que faltam as duas mãos; uma recarga já começada vai até o fim. Braço ferido treme a arma em volta do punho, nunca a câmera, e os tiros do jogador abrem com o tremor (`WeaponStance.unsteadyDeg`, em graus). Quem tem escudo decide por mão: a direita solta a pistola, a esquerda o escudo, na hora, e curado pega de volta. O soco e o empurrão nunca saem de um braço que não pode: vai o outro braço, e sem nenhum, um chute (o lutador sem braços acha a distância do seu chute frontal); ferido no meio do golpe, o braço não acerta. O corpo são continua igual. A regra mora em `handsUseOf` (`mannequin-hands.ts`), que também diz numa leitura (`both`) se as duas mãos seguram e os dois braços levantam. O painel ganhou as feridas de mão e braço. Limites: a arma não troca de mão (falta a recarga com uma mão só), e a que caiu da segunda mão se escolhe de novo no painel (a mensagem diz); arma longa ainda não muda com a ferida.

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-weapons@0.21.0
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-destruction@0.47.2
  - @adatechnology/game-items@0.11.7
  - @adatechnology/game-audio@0.16.13
  - @adatechnology/game-destruction-three@1.13.2
  - @adatechnology/game-fluids@0.9.4
  - @adatechnology/game-fluids-three@0.7.4
  - @adatechnology/game-kit-defaults@1.11.4
  - @adatechnology/game-player@0.20.2
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-runtime@0.3.29
  - @adatechnology/game-terrain@0.9.31
  - @adatechnology/game-terrain-three@0.7.13

## 1.22.0

### Minor Changes

- 0446abb: O golpe sai na mira do olho no momento do impacto. Em primeira pessoa o corpo leva o olho durante o golpe e a sala acerta de onde ele está no impacto, mas a arma era desenhada na linha do clique, 22 a 27 cm ao lado do que acertava. Uma vista pedida por roteiro (`room.look`) acompanha os olhos do corpo durante o golpe em primeira pessoa e volta depois (`RoomAvatar.striking`, opcional: sem ele a vista fica parada como antes). O olho previsto olhando para baixo já não sai 4 cm alto, e a subida da arma não dobra mais o cotovelo além de 125 graus.
- d732b1b: O golpe de duas mãos mantém as duas no cabo e a ferramenta fora do corpo ao mesmo tempo: a subida e a volta são varridas junta a junta, sem trocar o ramo do braço, pelo caminho mais barato entre corpo, mão de apoio e vista (`sweepOver`). A mão de apoio escorrega na linha do cabo (`HandPathSlide.haft` e `aside`), não na linha da pegada ao fio, e não entra na dobra do cotovelo. Em 1ª pessoa o braço alcança com a escápula do corpo, a mão de apoio gira em volta do cabo redondo como a do corpo, e a mão que bate fica na vista, com o olho do momento (`ReachTrial.eye`). Também `armSwivelBetween` e `segmentsApart`.
- 1d37748: O jogador que se levanta (ou está no chão) leva golpe e empurrão, pelas mesmas regras de quem se levanta entre os NPCs: o golpe acerta o corpo como ele está desenhado, na região, com o som e o dano de quem está de pé. Com o quadril abaixo de 75% da altura de pé ele volta ao chão a partir da pose em que está; acima disso fica de pé onde está e reage (balança, tropeça). Deitado, leva a reação na região sem se levantar por isso. A vista em primeira pessoa segue o olho do corpo o tempo todo. O jogador não fica preso no chão: cada queda tem no máximo uma recaída, e depois dela nenhum NPC começa golpe até ele estar de pé, quando a espera de sempre entre os ataques recomeça. `TestRoom.standPlayer` e `MannequinPlayerSlot.stood` acabam com o nocaute da sala antes da hora; `MannequinPlay.blowFrom` e `playerStruck` são dos testes. Limite conhecido: no começo do levantar (cabeça ainda no chão) o soco dado de pé não alcança e erra; o chute alcança.

### Patch Changes

- fb023df: O golpe decidido no clique, sem mira segurada, faz de 58% a 70% menos contas e escolhe exatamente o mesmo golpe: a busca do braço guarda os momentos que não mudaram, larga cedo o que já custa mais que o melhor, não recalcula a linha do braço a cada cotovelo tentado nem reposiciona a arma inteira a cada pegada perguntada, e a pose do tronco é tentada sem resolver os braços.

  A vista roteirizada em primeira pessoa chega de volta ao ponto pedido depois de um golpe, em vez de só se aproximar dele: o golpe seguinte não é mais decidido de novo a cada quadro.

- Updated dependencies [d1d37a8]
- Updated dependencies [cd5ee20]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-weapons@0.20.0
  - @adatechnology/game-kit-defaults@1.11.1
  - @adatechnology/game-audio@0.16.12
  - @adatechnology/game-destruction@0.47.1
  - @adatechnology/game-destruction-three@1.13.1
  - @adatechnology/game-fluids@0.9.3
  - @adatechnology/game-fluids-three@0.7.3
  - @adatechnology/game-items@0.11.6
  - @adatechnology/game-player@0.20.1
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-runtime@0.3.28
  - @adatechnology/game-terrain@0.9.30
  - @adatechnology/game-terrain-three@0.7.12

## 1.21.0

### Minor Changes

- 71ae019: Empurrão: `fallOf`/`staggerOf` com causa `shove` (limiar por energia, base, direção e fôlego em `SHOVE_RULES`, números escolhidos): empurrão fraco faz o corpo cambalear em 1 a 3 passos reais com os braços abrindo e o tronco voltando, o forte derruba sentado, de costas ou de lado com as mãos amortecendo; guarda resiste ao fraco. Clips `shove_fall_*` e `shove_get_up_*`, reação do peito do duelo melhorada, `npcWantsShove` (NPC lutador encostado empurra o jogador). Área de personagens: Shift + botão esquerdo empurra, o jogador também toma o empurrão (corpo em 3ª pessoa, câmera recuando e balançando em 1ª) via `room.shovePlayer`.
- 1a90353: Golpes por baixo no modo jogar do boneco. O lutador lê a guarda do jogador: contra a guarda alta, ele testa com um soco no rosto e, depois que a guarda o para (ou depois de dois socos no rosto bloqueados), mira o estômago ou as costelas (o lado aberto), alternando os dois, e emenda a combinação: corpo e depois rosto. Com o botão direito e o olhar para baixo, o jogador baixa a guarda: os antebraços cobrem o tronco, e o golpe baixo para no antebraço. Olhando para baixo, o jogador também soca o estômago ou as costelas do corpo, e o lutador baixa o cotovelo quando lê o golpe. As reações: no golpe no estômago o tronco dobra para a frente e a mão vai à barriga; no golpe nas costelas o tronco inclina para o lado atingido. Em primeira pessoa, a vista dá um tranco para baixo no golpe no estômago (`RoomBodyHit.fold`, `blowJoltOf`). A lógica fica em `game-characters`: `guardLevelOf`, `blowHeightFor`, `bodyComboOf`, `lowGuardPoseOf`, `lowBlockPointOf` e `createBodyBlowLayer`.
- d6823d7: Nocaute e luta até o desmaio: saúde, fôlego e atordoamento numa luta (`createFightVitals` no `game-player`, dano por zona e força, bloqueio que absorve quase tudo, golpes e defesas gastando fôlego, guarda caindo e golpes lentos com cansaço, atordoamento acumulado por golpes seguidos na cabeça, nocaute por atordoamento ou saúde zerada, números escolhidos em `FIGHT_VITALS_DEFAULTS` com as referências). A queda do nocaute fica no SDK (`fallOf` com a causa `knockout`): mole, para trás ou para o lado do golpe, alguns segundos no chão e levantar devagar em 3,7 a 3,8 s; o levantar da rasteira (`get_up`) cai de 6,5 s para 4,0 s. Uma luta pura e com semente entre dois corpos (`createBout`), e no modo jogar do boneco Shift+L (ou o botão da bancada) põe dois bonecos para lutar sério até um cair desmaiado, com as barras de saúde, fôlego e atordoamento na tela. O jogador também tem os mesmos dados: nocauteia um NPC e pode ser nocauteado (tela escurece e a vista vai ao chão em primeira pessoa, `TestRoom.knockOutPlayer`; o corpo cai em terceira pessoa).
- d3ddb83: Os bonecos da área socam o jogador, e o jogador sente e se defende.

  - `createStrikeArm` (SDK): o braço de um golpe levado do clipe até a mira pela cinemática inversa do braço, um só para o soco do jogador e os dos bonecos.
  - Lutador ataca primeiro um jogador em guarda perto dele (alcance do golpe e mais um passo) a cada 1,5 a 3 s (sorteio fixo por corpo), jab ou direto pela distância; dá no máximo um passo, nunca persegue. Defensivo só quando encurralado (jogador ao alcance do braço por mais de 2 s enquanto bloqueia); destreinado nunca. Andar até um corpo continua pacífico. O contra-ataque também passou a ser mirado.
  - O punho segue o rosto do jogador até 0,15 s antes do contato e acerta só se chegar a 3 cm dele; quem sai na hora (S, A/D) leva um erro.
  - Sala: `strikePlayer` (tranco da vista de 3 a 6 graus na 1ª pessoa, volta em 0,25 s; borda da tela pisca; `RoomAvatar.hitBy` faz o corpo reagir; `playerHits`), `RoomAvatar.guard` (botão direito com as mãos livres levanta a guarda; com algo na mão continua arremessando) e `addKeyHelp` (teclas da página na ajuda F1).

- c8ea7c3: A vista de 1ª pessoa acompanha a cabeça do corpo em toda queda (`RoomAvatar.headElevation` e `RoomAvatar.falling`), inclusive a que termina de bruços (empurrão pelas costas): no máximo 25° para cima (o horizonte fica na tela) e 60° para baixo, sem estalo (antes ia a 60° em cerca de 50 ms) e sem o mouse passar desses limites durante a queda. Um corpo que não diz `headElevation` continua indo a 60° para cima, como antes. Na rasteira, a vista só volta ao olhar quando o corpo termina de levantar.
- 3de5b97: Cliques seguidos encadeiam o combo do jogador. `createStrikeChain` (game-player) guarda o clique dado durante um golpe e solta o próximo golpe na janela do atual (o contato, `STRIKE_CHAIN_DEFAULTS` e `opensAtOf`), um só: o excesso é descartado; uma pausa maior que o `reset` do combo depois da volta à guarda recomeça a cadeia. A sala de teste usa a fila no soco de mãos nuas e nas ferramentas de soco e do combo (`fists`; antes o clique antes do impacto se perdia), larga o clique guardado com o jogador caído, sentado ou na escada, e conta os passos do combo por ela; um corpo canhoto (`RoomAvatar.lead` 'R') joga os passos com as mãos trocadas, o jab sempre na mão da frente. `BlowPhases` ganha `end` (o corpo de volta à guarda), dado pelo boneco e pelo corpo do jogador. A página da sala começa com o combo ligado (`?combo=0` desliga). A camada de luta do boneco segue a mesma regra (`opensAtOf`) e o golpe encadeado começa do `drive` (a preparação na guarda é pulada): um soco a cada 0,23 a 0,27 s, com a mistura de 0,15 s (`FIGHT_BLEND_CHAIN`) acabando antes do lançamento do próximo. O boneco diz o lado que lidera a guarda (`lead()`).
- 8b48faf: Coronhada em toda pistola e revólver de `HANDGUNS`: `whipOf` (tempos, velocidade e energia pelo peso da arma), ação `whip` da arma na mão, com som, e na sala de tiro a tecla G, que bate na região do corpo sob a mira, dá o passo que falta e recua depois. Marca de golpe contundente na pele do manequim: `bluntWoundOf` (`game-characters`) e `mannequin.holes.addBlow` desenham o hematoma, que passa de vermelho a roxo, e, sobre o crânio, o corte que sangra. Corrigido: ao trocar de clipe, a mistura partia de uma pose que já tinha a inclinação do olhar e a do golpe, e o tronco mergulhava ao começar ou parar de andar olhando para baixo. A mão que solta a arma desce e volta dobrada (`HeldTool.released.folded`), e quem bate firma os pés (`RoomPlayerShove.planted`): com W apertado o corpo entrava em quem apanhava.
- 3e41802: O escudo balístico entra no menu de armas: Shift+J, segurar J e o número, ou E ao lado dele, para pegar e largar. Largado, cai no chão, e a mão apanha o mesmo escudo de lá (`addObject().takeUp`, `ShieldInHand.lift`, `standByShield`). A pancada para no primeiro corpo ou escudo à frente (`against`), só conta no contato, e quem a leva recua em passos (`bashImpulse`, `shoved` em newton-segundo). Escudo contra escudo tem som próprio (`shield_clash`).
- 4fab11a: Quem está se levantando leva golpe: soco, chute, rasteira e empurrão acertam o corpo como ele está desenhado, na região que a mira escolhe entre as expostas. Com o quadril abaixo de 75% da altura de pé (`FALL_AGAIN.stands`) ele volta ao chão a partir da pose em que está, sem salto (`fallAgainOf`), e se levanta de novo; acima disso reage como quem está de pé. Nocauteado no meio do levantar, fica no chão. O passo de quem recua ou se vira saindo da base de luta não troca mais as pernas num quadro só (o joelho girava cerca de 49 graus): a base sai enquanto as pernas do passo entram. O chute apertado durante outro golpe acerta quem levanta ou está no chão quando chega a vez dele, e o chute sai mesmo com o clipe de algum pé ainda por compilar. De joelho, com o tronco erguido (`isRaised`), o soco e o empurrão vão ao tronco que está sob a mira, e as mãos não atravessam mais o corpo no caminho. A rasteira mira onde a perna vai estar no contato (`MannequinAvatar.kickReachTo`). Quem volta ao chão não cai mais por dentro do jogador, que recua. O soco em quem se levanta escolhe a região e o ponto pela pose que a pessoa terá no contato (`risingPunchOf`); o soco guardado pega também em quem voltou a cair, e a mão não entra no corpo de quem se levanta; o chute só acerta se o pé chega (quem já saiu não leva). De frente, de lado, redondo e rasteira pegam em quem está de pé até 1,4 m com a mira até 22 graus para o lado. A volta em quem está deitado consulta a sala (`RoomViewControl.wayOf`: onde `moveBy` pararia, sem mover ninguém) e, sem lugar, o golpe vai à região seguinte. Limite conhecido: a cabeça de uma mulher deitada, a 0,72 m ou mais do peito dela, em terceira pessoa: o soco vai ao peito.
- 6215d9a: Levantar do chão sem paradas e girar no chão como quem rola. O corpo que vira de costas ou de lado para a barriga mantém a cabeça apontada para onde estava (antes girava 90 a 180 graus sobre o chão, como um ponteiro) e por isso levanta olhando para outro lado: quem põe o corpo de pé depois de um `*_get_up_*` soma `ground.endHeadingOf(animação)` ao giro do corpo. O jogador em terceira pessoa, os bonecos, a luta e os pedestres da sala já fazem isso.

  Novos: `ground.endHeadingOf`, `ground.turnBody`, `ground.axisOf`, `heading`/`axis` nas chaves de chão, a postura `fours_back`, `RISE_ONSET`, `RISE_PUSH_CARRY`, `FreeWalk.turned`; em `game-crowd`, `moveBy` recebe o giro (opcional).

  Em primeira pessoa (ou com a arma na mão) a vista gira junto com o corpo durante o giro no chão, em vez de ficar olhando para dentro do tronco, e volta suavemente no trecho final da subida, com o corpo virando junto: o jogador termina olhando para onde olhava antes da queda (somado o que o mouse mexeu). `createRiseView().step` recebe o `dt` do quadro.

  O pedestre que levanta virado só anda depois de estar a menos de 60 graus do caminho, e quem para para reclamar só se vira depois de de pé. `FreeWalk.turned` passa a não devolver nada e a partir da vista atual quando o corpo a seguia. `Player.update` da sala aceita o tempo do tombo à parte (parado na pausa). A rasteira em primeira pessoa só levanta a vista no fim da subida.

  Ao levantar, o lugar do jogador vai até onde o quadril ficou (`RoomViewControl.moveBy`, novo: anda pelo chão e para no que está no caminho) antes de o corpo voltar ao rumo, então ele fica de pé onde levantou, sem o salto de até 1 m nem o escorregão. Se uma parede segura o jogador, o corpo volta para o lado livre aos poucos. Funciona também nas áreas fora da borda da arena, numa sala com motor de física. Sala sem `moveBy` mantém o comportamento antigo. O pedestre virado por ter levantado continua virando antes de andar mesmo que os outros o segurem no meio do giro.

  Dívida conhecida: no empurrão de lado o ponto mais arrastado do corpo ainda soma 33,5 cm no giro (homem de 1,76 m; a meta era 30).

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

- 78a0fbf: O golpe que acerta um boneco soa. Porta nova `ModuleHost.bodySounds` (`HostBodySounds`: `swing` e `hit`) e `blockedSoundId`; `TestRoom.bodySoundsPlayed`. Na área dos bonecos soam jogador → boneco, boneco → jogador e boneco → boneco (dupla e luta), com som próprio no golpe defendido; nas lutas entre outros, os impactos dividem o grupo de vozes `body_blow` e os movimentos, o `body_swing`. O soco no rosto e o empurrão ficam mais altos, e o movimento do soco e do chute, mais baixo.

### Patch Changes

- ac0e219: Tiro na horda e sobreviventes armados. O `game-crowd` ganha `rayHitCrowd`/`shootCrowd`/`shootThrough`: o raio do tiro para no primeiro corpo da multidão antes do mundo (cilindro em pé ou deitado, região pela altura do acerto), o dano vem da energia do calibre na distância (`pointsFromEnergy`) e o corpo morto cai e fica no chão; sem corpo no caminho, o tiro segue para `world.shoot` da destruição. `createSurvivors` faz o NPC armado: escolhe o zumbi vivo mais perto no alcance e na linha de visada, mira, atira com a arma do `game-weapons` (cadência, rajada, recarga, munição) pelo mesmo caminho do tiro do jogador, recua sob ordem, limpa a pane da arma (`clearFault`), atira também no zumbi parado logo além do alcance (`stalledMargin`) e morre mordido. O monte de mortos ganha ângulo de repouso: o morto empilhado mais de 0,3 m acima de uma célula vizinha escorrega para ela, e a fila de mortos de uma horda vira rampa que se sobe, não uma crista de 1,6 m que segurava a horda atrás dela (dois hashes fixados de `game-crowd` mudam por isso). O `game-weapons-three` ganha `createFirearmInHand` (arma de fogo no corpo em terceira pessoa, coronha no ombro e cano na mira, postura de lado `blade` para a mão de apoio alcançar o guarda-mão) e o `game-characters-three` ganha `createSurvivorBodies`, `MannequinAvatar.setHeld` e `HeldTool.placed`/`blade` (ferramenta posta no corpo, as duas mãos alcançam as empunhaduras por IK). O `game-vehicles-driving` exporta `flyAlong` para voar um `FlightPath` já montado. O tiro visível: `createTracers` sai da sala de testes para o `game-render-three` (a sala e a batalha usam o mesmo, §17). A arma na mão ganha `setView` (em primeira pessoa a arma vai para a linha de visada, as duas mãos nela) e `update(dt, {fired, reloading})` (coice para trás e para cima a cada tiro, mão de apoio no carregador na recarga, braços por IK, §18); `HeldTool.update` repassa o movimento e `createSurvivorBodies` agacha metade dos sobreviventes atrás da barricada e todos na recarga e na pane (`crouchers`). O alcance da mordida do sobrevivente (`SURVIVOR_DEFAULTS.reach`) passa a ser o `attackRange` da horda (1,15 m; era 0,85 m). Horda variada: `HordeLook` ganha `stature`, `build` e `clothes` (cada tipo é um assado e seus lotes, poucas chamadas de desenho por tipo); `MannequinClothes` pinta camisa e calça como regiões de cor da pele do manequim (tronco e braço; pelve e pernas), com rasgos em manchas (`torn`), sem vértice novo. `UNDEAD_MANNEQUIN_LOOKS` passa a ter dez corpos (os dois sexos, estaturas e compleições, nove cortes e cores de cabelo e careca, tons de pele claros a escuros sob a palidez, roupas da paleta dos civis do jogo) e as juntas em tom escuro da própria pele, não mais o vermelho que lia como pulseira. O `game-crowd` ganha `targetBody` (raio do corpo do alvo; 0 por padrão, a horda do jogo original): com ele, nenhum agente fica dentro do corpo do alvo, que deixa de ser empurrado rua abaixo e a câmera em primeira pessoa não entra nas cabeças. `createSurvivors` passa a usar a grade de caminhada da multidão (`crowd.grid`): o sobrevivente nasce, é mandado e anda só em chão livre (corpo de `body` 0,3 m fora de carro, parede e barricada; desliza ao longo do obstáculo) e ganha o membro `manual` (o jogador conduzido pelo host). O sobrevivente que não se aproxima do ponto por `giveUp` segundos (preso contra um carro) desiste dele e luta de onde está. A escolha do alvo gasta no máximo `sightChecks` raios do host por passo (repartidos entre os sobreviventes; quem fica sem continua no passo seguinte de onde parou), sem alocar por escolha.
- d3378a1: O jogador não entra mais no corpo de ninguém: fora da borda da arena o andar passa a respeitar o que está no caminho, a trava de um módulo (`addBlocker`) recebe `from`, de onde o jogador parte, e só barra o passo que aprofunda; quem cai, está no chão ou se levanta barra onde é desenhado, e o jogador em cima de quem se levanta recua.
- 32f4776: Pedestres andam pelo motor de física e a rua deles é montada pelo game-kit-scene.

  - `createPedestrianFlow` (game-crowd) pede `physics: { loop }`: cada pedestre é uma cápsula que anda no mundo do host (`createCharacter`, sombra na camada `character`). O fluxo decide a velocidade (desvio, separação, borda da rua) e entrega a `moveCharacter` na fase `actors` do laço; o motor move, separa e o fluxo lê onde o corpo foi. Sai o integrador próprio (`agent.x += agent.vx * dt`) e o empurrão por posição. `flow.step(dt)` devolve os esbarrões dos passos que o laço deu; quem é dono do laço o avança. Novos: `dispose()`, `frameMs`, `PEDESTRIAN_DEFAULTS.height`, `strength`, `touch`.
  - Esbarrões da semente 1 (30 pedestres, 60 s): 25 → 16. Duas cápsulas nunca entram uma na outra: só se tocam apertadas na pele de 2 cm do motor, e a separação as vira antes.
  - `attachStreetStretch` e `drawStreetKerbs` (game-kit-scene, entrada própria `@adatechnology/game-kit-scene/stretch`): um trecho reto de rua sem mundo (asfalto do game-urban e a guia do `attachStreet`, que agora usa o mesmo `drawStreetKerbs`).
  - A sala de personagens recebe a rua da página (`streetGround`) e os pedestres andam na física da sala (`host.physics`).
  - Pedestre caído vira cápsula baixa (sem coluna invisível) e volta a ficar em pé ao levantar; o fim do cambaleio e o `moveBy` andam o corpo pelo motor (varrido, nunca dentro de outro) em vez de teleportar. Esbarrões da semente 1: 16 → 15.
  - `PlayerState.radius` (game-contracts, opcional; a sala de teste passa `PLAYER_RADIUS`): a rua usa o raio real da cápsula do jogador, e o jogador correndo volta a derrubar o pedestre.

- ed4f5f2: Drive secondary motion from the animated pose on individual and GPU-instanced mannequins. Stabilize the first-person walking view and retain the player's physical displacement during crowd bumps without a camera jolt.
- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [e2d3525]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [d6823d7]
- Updated dependencies [d57383c]
- Updated dependencies [ac0e219]
- Updated dependencies [8007d0a]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [8b48faf]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [0d2ec08]
- Updated dependencies [217b308]
- Updated dependencies [6d18fe4]
- Updated dependencies [930e652]
- Updated dependencies [2e8dc00]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [a3c6215]
- Updated dependencies [22f8efd]
- Updated dependencies [9120d6c]
- Updated dependencies [e8165ee]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-kit-defaults@1.11.0
  - @adatechnology/game-render-three@0.8.0
  - @adatechnology/game-destruction-three@1.13.0
  - @adatechnology/game-player@0.20.0
  - @adatechnology/game-destruction@0.47.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-weapons@0.19.0
  - @adatechnology/game-physics@0.14.0
  - @adatechnology/game-physics-jolt@0.10.0
  - @adatechnology/game-audio@0.16.11
  - @adatechnology/game-vfx@0.25.4
  - @adatechnology/game-fluids@0.9.2
  - @adatechnology/game-fluids-three@0.7.2
  - @adatechnology/game-items@0.11.5
  - @adatechnology/game-runtime@0.3.27
  - @adatechnology/game-terrain@0.9.29
  - @adatechnology/game-terrain-three@0.7.11

## 1.20.4

### Patch Changes

- ece2677: Destroços do terreno e pesos sobre armadura sem alocação por quadro: a camada de destroços escreve matriz e cor direto nos vetores da instância, o passo dos destroços e o peso sobre as barras não usam `Math.hypot` nem listas novas, e um peso parado não marca o trecho do terreno para ser desenhado de novo.
- Updated dependencies [ece2677]
- Updated dependencies [622e172]
- Updated dependencies [27b8380]
- Updated dependencies [c1a17be]
  - @adatechnology/game-terrain@0.9.28
  - @adatechnology/game-terrain-three@0.7.10
  - @adatechnology/game-destruction-three@1.12.9
  - @adatechnology/game-destruction@0.46.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-kit-defaults@1.10.3
  - @adatechnology/game-shapes-three@0.6.1
  - @adatechnology/game-items@0.11.4

## 1.20.3

### Patch Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- Updated dependencies [3504524]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [8fd184a]
- Updated dependencies [d651052]
- Updated dependencies [0ade197]
  - @adatechnology/game-destruction@0.45.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-destruction-three@1.12.8
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-items@0.11.3
  - @adatechnology/game-kit-defaults@1.10.1
  - @adatechnology/game-terrain@0.9.27
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-fluids@0.9.1
  - @adatechnology/game-fluids-three@0.7.1
  - @adatechnology/game-player@0.19.2
  - @adatechnology/game-render-three@0.7.3
  - @adatechnology/game-runtime@0.3.26
  - @adatechnology/game-terrain-three@0.7.9
  - @adatechnology/game-weapons@0.18.3

## 1.20.2

### Patch Changes

- 4de27b9: Liquid lies where it lands: pools join only when they touch (`mergeDistance` is now the gap bridged, default 0), a pool is drawn as thick as `stainThickness` says with a rounded edge and follows the ground under it, and the test room no longer lays a flat floor surface over its ground (`groundPorosity` says how much the ground soaks up).
- Updated dependencies [4de27b9]
  - @adatechnology/game-fluids@0.9.0
  - @adatechnology/game-fluids-three@0.7.0
  - @adatechnology/game-kit-defaults@1.10.0

## 1.20.1

### Patch Changes

- Updated dependencies [5aa022f]
- Updated dependencies [a4318d1]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-destruction-three@1.12.7
  - @adatechnology/game-destruction@0.44.3
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-fluids@0.8.10
  - @adatechnology/game-fluids-three@0.6.31
  - @adatechnology/game-items@0.11.2
  - @adatechnology/game-kit-defaults@1.9.1
  - @adatechnology/game-player@0.19.1
  - @adatechnology/game-render-three@0.7.2
  - @adatechnology/game-runtime@0.3.25
  - @adatechnology/game-terrain@0.9.26
  - @adatechnology/game-terrain-three@0.7.8
  - @adatechnology/game-weapons@0.18.2

## 1.20.0

### Minor Changes

- a188b1f: Amostrador de pose da matriz de ações (spec 025, TA.0 passo 4). `PoseHost` ganha `key(code, down)`; `createHeadlessRoom` devolve `HeadlessRoom`, a sala com o teclado do jogador (`key` despacha o `KeyboardEvent` na janela; a sala não ganha método). `@adatechnology/game-characters-three/testing` exporta `sampleActionTimeline` (24 amostras por fase em passo fixo de 1/60 s, lidas do corpo que a sala posou), `firstPersonArmOf` (a leitura única do braço de primeira pessoa), `locomotionDriver`, `pickUpDrivers` e `handUseDrivers`.
- a66e7f1: `createHeadlessRoom(options)` e `headlessRenderer()`: a sala de teste sem tela (um contêiner no documento e um renderizador que não desenha), o caminho único com que os testes de cada pacote montam a sala (spec 025, TA.0). Quem chama passa a física e libera a sala ao fim do teste.

### Patch Changes

- 995c13a: A escolha de qual alvo cada mão segue (empurrão, trilhos da escada, gesto, peça da mão de apoio, maçaneta da porta, uso, carga e ferramenta na mão) sai da sala de teste e vai para o `game-player` como função pura, `arbitrateHands(sources)`: qualquer jogo que desenhe um corpo põe as mãos no mesmo lugar que a sala (CLAUDE.md §17). A sala só a chama; nada muda no que as mãos fazem.
- Updated dependencies [a188b1f]
- Updated dependencies [995c13a]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-player@0.19.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-destruction@0.44.1
  - @adatechnology/game-destruction-three@1.12.4
  - @adatechnology/game-fluids@0.8.9
  - @adatechnology/game-fluids-three@0.6.29
  - @adatechnology/game-items@0.11.1
  - @adatechnology/game-kit-defaults@1.8.3
  - @adatechnology/game-render-three@0.7.1
  - @adatechnology/game-runtime@0.3.24
  - @adatechnology/game-terrain@0.9.25
  - @adatechnology/game-terrain-three@0.7.7
  - @adatechnology/game-weapons@0.18.1

## 1.19.1

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0
  - @adatechnology/game-physics-jolt@0.9.0
  - @adatechnology/game-destruction-three@1.12.3
  - @adatechnology/game-kit-defaults@1.8.2
  - @adatechnology/game-player@0.18.1

## 1.19.0

### Minor Changes

- 62e8b6a: O cano da arma na mão aponta para o que a mira cobre. `ModuleHost.aimTarget()` (novo, opcional) diz onde a linha da mira encontra o mundo (o raio do olho na 1ª pessoa, o da câmera de ombro na 3ª); a sala de teste o empresta (`body-frames.ts`, um raio por quadro) e o `game-weapons-three` gira o que atira (`turnBoreOnto`) em volta do ponto do cano junto da empunhadura até a linha do cano passar por esse ponto, nas duas câmeras e em toda mira; duas armas convergem nele. Mirando pela alça o cano fica paralelo sob ela, e a arma em recarga (ou o arco sem puxar) sai da mira aos poucos. Antes a arma ficava paralela à mira fora da linha do olho (e pistola, submetralhadora curta e duas armas seguiam só metade da inclinação): o cano passava ao lado da mira (até 51° a −70°) e o traçante saía da boca em ângulo com ele.

  Os lugares das mãos são assentados na arma com o grupo da mão em repouso: a palma no meio de uma peça (o punho do arco) saía pela face que o giro da arma anterior escolhia, e o arco depois de uma arma girada ficava 7,6 cm fora da pegada dele.

- 09d816d: Folha desenhada em várias peças (a gaveta da penteadeira e da escrivaninha: frente, puxador e caixa; a porta da sauna: tábua, vidro e maçaneta) é uma folha só: a mão a pega pela frente e o clipe `open_*` move todas as peças juntas (`RoomLeaf.parts`, `createItemLeaves`). Sentar num assento cujo caminho de entrada passa por uma folha do próprio objeto (a sauna) abre a folha com a mão antes de o corpo passar (`SeatingOptions.openWay`); fechada e sem abrir, o corpo não entra. `pushable` do item é lido vivo. E também alcança os usos do objeto em que o corpo está (o box do chuveiro: shampoo na mão debaixo da água), com a mão livre e o olhar em nada, ou com uma peça na mão (`AimedActionsOptions.around`, `RoomControls.standingIn`).

### Patch Changes

- 4bb1cef: O que está numa prateleira cai quando ela some. `SlotSpec.on` diz em que partes de destruição cada vaga se apoia; a montagem da casa (`assembleHouseholdType`) mede isso das tábuas desenhadas logo abaixo da vaga (ou da parte em que ela anda, ou das vagas de baixo) e escreve no spec de todo cômodo que desenha a peça (`HouseholdAssembly.slotSupports`). `drawSlotContents` e `createContentsView` levam o apoio para `userData.contents.on`, e a sala solta a pilha como item solto assim que nenhuma dessas partes está inteira na peça, quando uma parte sai como peça própria e quando a peça tomba mais de 45°.
- 6a7158a: Água não é alvo duro: foguete e granada de 40 mm (espoleta de impacto) atravessam a superfície com o respingo, como toda carga lançada, e explodem no que encontram debaixo d'água (o fundo, o que estiver nele); a explosão vira a coluna de água branca da explosão submersa, sem bola de fogo em cima do lago.
- ed40222: Guardar a arma (tecla J, spec 025 A4): arma longa vai às costas pela bandoleira só com o acessório `sling` montado; sem ele, cai no chão. `weaponHandsOf(arsenal, id, fitted)` diz se a arma tem bandoleira (`WeaponHands.sling`), `HandWeapon.sling` leva isso ao plano das mãos e `planStow` pendura a arma com bandoleira às costas (`BACK_SLOT`), o peito só com as costas ocupadas. Em 1ª pessoa a mão leva a arma pela vista no caminho entre a mão e o corpo (`HOLSTER_VIEW`, opção `eye` de `createHolsteredWeapons`): antes ela sumia em poucos quadros, sem a mão aparecer. `HeldHands.clear` tira do corpo o que estava guardado ao limpar a sala, e o lugar fica livre para a próxima arma.
- 77537fb: O log da sala guarda a sessão inteira: só as linhas de desempenho por quadro (`slow_frame`, `long_frame`, `long_task`, `gc_pause`) têm limite (as 5.000 mais novas); as mais antigas saem e a primeira linha do log (`log_trimmed`) diz quantas saíram, de que tipo e entre que horas. Antes o log inteiro ficava nas últimas 5.000 linhas, e uma sessão de 29 min com quadros lentos chegava só com os últimos 3,5 min.
- dc97a9e: Controles de registro (chuveiro, torneira, boca do fogão, válvula do gás): o controle diz para que lado o registro gira agora (`ItemControl.turn`: eixo e ângulo no objeto, abrindo para um lado e fechando para o outro) e o gesto `turn` gira a mão em volta desse eixo e para esse lado (`HostGesture.turn`, `GestureHandParams.turn`), em vez de girar sempre um quarto de volta para o mesmo lado. Vale na sala de teste e na casa.
- c7b8a98: Usos entre as palmas (lavar as mãos com e sem sabonete, ensaboar-se, lavar e enxaguar a louça: `HandUseDef.between: 'palms'`): as chaves giram o par de mãos a partir das palmas juntas diante do peito (`PALMS_HAND`, `palmsHandTurn`, `itemPoseBetweenPalms`), não os eixos do próprio item, e a outra mão fica de frente para a que segura (`facingHand`), palma com palma, com o item entre elas. Antes a mão que segura saía virada conforme as proporções de cada item (sabonete no dorso, dedos para o olho, braços tortos) e a outra ficava ao lado, com a palma para o mesmo lado. Escovar os dentes passa a levar a ponta da escova à boca (`entersTheMouth`) com a mão ao lado, o dorso para fora.
- f9b37c3: Os dedos e o polegar fecham na superfície da arma que a mão segura, pelo mesmo `createFingerWrap` dos itens: o polegar não some mais dentro da arma ao mirar. `HeldTool` (game-contracts) é a arma que cada mão segura como desenhada; o módulo a empresta junto com os alvos (`setHandTargets(source, seat, held)`) e a sala chama `grasp` dos braços da 1ª pessoa e do corpo da 3ª com ela. O módulo de armas responde pelo nó desenhado (`Viewmodel.heldObject`, `WeaponFx.held`). O fechamento (`createFingerWrap`) passa a tratar o dedo que toca a coisa em todos os giros (polegar sob o guarda-mão): escolhe o giro com menos dele dentro, medido por paridade de cruzamentos em cada malha.
- 99fe9e1: A mão fecha no que está no punho, não na caixa do item: `gripSectionsOf` mede a seção do desenho no meio de cada eixo e `gripOfItem` (opção `sections`) usa essa seção para a profundidade e o fechamento dos dedos. Um item de cabo comprido (o desentupidor) tinha a caixa da largura da cabeça e os dedos ficavam abertos longe do cabo. A sala de testes mede e passa as seções ao pegar uma peça.
- c6f8819: Rastro de fumaça dos foguetes: `smoke_trail` é um emissor novo do `game-vfx` (`play('smoke_trail', ponto, { track })`), que deixa a fumaça 3D do mundo ao longo do caminho do que voa, um sopro a cada 25 cm do caminho andado no quadro (sem buraco por mais rápido que seja), com o espaçamento dobrando a cada 160 sopros para caber no pool num voo longo. A sala toca o rastro em todo foguete com motor (RPG-7, M72, AT4, Carl Gustaf) enquanto o motor queima.
- 5964d4d: `tracer` emitter: a burning tracer is a hot point with a steady light riding on its round for `values.life` seconds, never under 0.01 rad of the view (`Glow.minAngle`).
  `smoke_trail` puffs grow with the spacing so the trail stays a line down a long flight. The effect shaders hold what lies past the far plane on it, so a burst or a
  tracer in the sky is drawn past the view distance. The test room lights the AT4 round's tracer from the launch.
- Updated dependencies [87cf302]
- Updated dependencies [b695b6f]
- Updated dependencies [b48e019]
- Updated dependencies [7023b19]
- Updated dependencies [62e8b6a]
- Updated dependencies [4aa9ce5]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [fad33c8]
- Updated dependencies [ed40222]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [c7b8a98]
- Updated dependencies [49cd170]
- Updated dependencies [81fa24d]
- Updated dependencies [fd3b09f]
- Updated dependencies [499d75c]
- Updated dependencies [f9b37c3]
- Updated dependencies [99fe9e1]
- Updated dependencies [c6f8819]
- Updated dependencies [b3c24d3]
- Updated dependencies [a485465]
- Updated dependencies [5964d4d]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-fluids-three@0.6.28
  - @adatechnology/game-weapons@0.18.0
  - @adatechnology/game-vfx@0.25.0
  - @adatechnology/game-destruction-three@1.12.2
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-destruction@0.44.0
  - @adatechnology/game-player@0.18.0
  - @adatechnology/game-items@0.11.0
  - @adatechnology/game-kit-defaults@1.8.1
  - @adatechnology/game-fluids@0.8.8
  - @adatechnology/game-runtime@0.3.23
  - @adatechnology/game-terrain@0.9.24
  - @adatechnology/game-terrain-three@0.7.6

## 1.18.0

### Minor Changes

- ca75301: Todo módulo e toda área carregada é aquecida antes do primeiro desenho que a mostra (spec 024, P1): `KitWorld.invalidateWarmUp()` marca que entrou conteúdo, e no quadro seguinte o desenho do host liga os programas e desenha a cena antes de qualquer outro desenho (motivo `content_added` no `onWarmUp`). `WarmupOptions.scope: 'scene'` pula os efeitos e texturas, que a primeira passada já fez. A sala chama a marca ao fim de `loadModule`/`loadModuleAsync` e de `openArea`/`openAreaAsync`, sem saber qual é o módulo. `KitWorld.holdDraws()` segura o desenho enquanto um trabalho enche o mundo aos poucos (`loadModuleAsync`, `openAreaAsync`) e a soltura marca o conteúdo para aquecer. `invalidateWarmUp` e `holdDraws` são membros novos de `KitWorld`: um `KitWorld` feito à mão fora do repositório precisa deles. A desfazer de `forceDraws` só zera a contagem que ele mesmo pôs.

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0
  - @adatechnology/game-kit-defaults@1.8.0
  - @adatechnology/game-destruction-three@1.12.1

## 1.17.4

### Patch Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.
- Updated dependencies [f76943c]
- Updated dependencies [be385b3]
  - @adatechnology/game-kit-defaults@1.7.0
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-physics-jolt@0.8.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-destruction@0.43.0
  - @adatechnology/game-destruction-three@1.12.0
  - @adatechnology/game-player@0.17.3
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-fluids@0.8.7
  - @adatechnology/game-fluids-three@0.6.27
  - @adatechnology/game-items@0.10.8
  - @adatechnology/game-render-three@0.5.14
  - @adatechnology/game-runtime@0.3.22
  - @adatechnology/game-terrain@0.9.23
  - @adatechnology/game-terrain-three@0.7.5
  - @adatechnology/game-weapons@0.17.3

## 1.17.3

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-destruction@0.42.0
  - @adatechnology/game-destruction-three@1.11.0
  - @adatechnology/game-vfx@0.24.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-fluids@0.8.6
  - @adatechnology/game-fluids-three@0.6.26
  - @adatechnology/game-items@0.10.7
  - @adatechnology/game-kit-defaults@1.6.3
  - @adatechnology/game-player@0.17.2
  - @adatechnology/game-render-three@0.5.13
  - @adatechnology/game-runtime@0.3.21
  - @adatechnology/game-terrain@0.9.22
  - @adatechnology/game-terrain-three@0.7.4
  - @adatechnology/game-weapons@0.17.2

## 1.17.2

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-destruction@0.41.0
  - @adatechnology/game-destruction-three@1.10.13
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-fluids@0.8.5
  - @adatechnology/game-fluids-three@0.6.25
  - @adatechnology/game-items@0.10.6
  - @adatechnology/game-kit-defaults@1.6.2
  - @adatechnology/game-player@0.17.1
  - @adatechnology/game-render-three@0.5.12
  - @adatechnology/game-runtime@0.3.20
  - @adatechnology/game-terrain@0.9.21
  - @adatechnology/game-terrain-three@0.7.3
  - @adatechnology/game-weapons@0.17.1

## 1.17.1

### Patch Changes

- Updated dependencies [ffb9128]
  - @adatechnology/game-vfx@0.23.0
  - @adatechnology/game-terrain-three@0.7.2
  - @adatechnology/game-kit-defaults@1.6.1
  - @adatechnology/game-destruction-three@1.10.12
  - @adatechnology/game-fluids-three@0.6.24

## 1.17.0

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
  - @adatechnology/game-player@0.17.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-destruction@0.40.2
  - @adatechnology/game-destruction-three@1.10.11
  - @adatechnology/game-fluids@0.8.4
  - @adatechnology/game-fluids-three@0.6.23
  - @adatechnology/game-items@0.10.5
  - @adatechnology/game-kit-defaults@1.5.2
  - @adatechnology/game-render-three@0.5.11
  - @adatechnology/game-runtime@0.3.19
  - @adatechnology/game-terrain@0.9.20
  - @adatechnology/game-terrain-three@0.7.1

## 1.16.2

### Patch Changes

- Updated dependencies [93fd867]
- Updated dependencies [54cef9d]
  - @adatechnology/game-terrain-three@0.7.0
  - @adatechnology/game-kit-defaults@1.5.1

## 1.16.1

### Patch Changes

- Updated dependencies [c2ccf16]
- Updated dependencies
  - @adatechnology/game-vfx@0.22.0
  - @adatechnology/game-kit-defaults@1.5.0
  - @adatechnology/game-destruction-three@1.10.8
  - @adatechnology/game-fluids-three@0.6.22

## 1.16.0

### Minor Changes

- 383663d: A reload takes what it loads from a real place of the body (the vest's magazine row, the belt pouch, the dump bag: new body sockets `pouchChest`, `pouchBelt`, `pouchBag` and `ModuleHost.bodySlot`), carries it to the gun in the hand and the old magazine falls as a physics body. A hand that goes to a part of the gun (charging handle, slide, bolt handle, safety) now stays outside the gun's solids and a hand on a part that turns turns with it.

### Patch Changes

- 9cdf9fe: A bow is reloaded from a hip quiver: the body has a `quiver` place (on the drawing hand's side, behind the holster), and the drawing hand takes a new arrow there and nocks it (`reload-feed.json` family `bow`, item `arrow`).
- 4709d8a: Hand targets are rotations again: the turn of a body socket (`ModuleHost.bodySlot`) and of a part of a gun is read from world matrices that the unevenly scaled body and gun shear, and was not a unit quaternion (|q| down to 0.9988 on the way to the belt pouch). The room squares the socket's axes before reading its turn (front kept, up squared to it), and the weapons module normalises the turn it reads from a part. The third-person wrist no longer passes its range on that trip (23 handguns and the M79 failed the arm-joint catalogue).
- Updated dependencies [1b25a3d]
- Updated dependencies [198bcb7]
- Updated dependencies [383663d]
  - @adatechnology/game-weapons@0.16.0
  - @adatechnology/game-destruction-three@1.10.7
  - @adatechnology/game-contracts@0.54.1

## 1.15.2

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-destruction@0.40.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-destruction-three@1.10.6
  - @adatechnology/game-fluids@0.8.3
  - @adatechnology/game-fluids-three@0.6.21
  - @adatechnology/game-items@0.10.4
  - @adatechnology/game-kit-defaults@1.4.13
  - @adatechnology/game-player@0.16.2
  - @adatechnology/game-render-three@0.5.10
  - @adatechnology/game-runtime@0.3.18
  - @adatechnology/game-terrain@0.9.19
  - @adatechnology/game-terrain-three@0.6.21
  - @adatechnology/game-weapons@0.15.10

## 1.15.1

### Patch Changes

- Updated dependencies [8d2de71]
  - @adatechnology/game-destruction@0.39.0
  - @adatechnology/game-destruction-three@1.10.5
  - @adatechnology/game-items@0.10.3
  - @adatechnology/game-kit-defaults@1.4.12

## 1.15.0

### Minor Changes

- 2ef7deb: In third person a gun is held where this body's hand gets to, not at a grown body's metres. `ModuleHost.holdFrame` answers a `HoldFrame` (a `HandPose` with `reach`, the arm's length from the shoulder joint to the middle of the palm); the player avatar measures it from its own bones (`PlayerAvatar.armLength`, `RoomAvatar.armLength`, `ArmReach.length`) and the test room lends it. `BODY_HOLD` keeps the grips of a grown body (`BODY_HOLD.reach` 0.593 m) and a body that reaches less far or farther holds every grip in proportion (hip, handgun, one-hand tool, a gun in each hand, the shouldered grip and a tool put away). A 1.60 m body with arms at 92 % had the weapon hand's palm 2 to 9.6 cm short of its grip with 30 guns of the catalogue (M134, MP5K, MP9, MAC-10, M249, FAL, AWM, RPG-7…); now under 2 cm with all of them.

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-destruction@0.38.3
  - @adatechnology/game-destruction-three@1.10.4
  - @adatechnology/game-fluids@0.8.2
  - @adatechnology/game-fluids-three@0.6.20
  - @adatechnology/game-items@0.10.2
  - @adatechnology/game-kit-defaults@1.4.11
  - @adatechnology/game-player@0.16.1
  - @adatechnology/game-render-three@0.5.9
  - @adatechnology/game-runtime@0.3.17
  - @adatechnology/game-terrain@0.9.18
  - @adatechnology/game-terrain-three@0.6.20
  - @adatechnology/game-weapons@0.15.9

## 1.14.1

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-player@0.16.0
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-vfx@0.21.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-destruction-three@1.10.3
  - @adatechnology/game-kit-defaults@1.4.10
  - @adatechnology/game-fluids-three@0.6.19
  - @adatechnology/game-destruction@0.38.2
  - @adatechnology/game-fluids@0.8.1
  - @adatechnology/game-items@0.10.1
  - @adatechnology/game-render-three@0.5.8
  - @adatechnology/game-runtime@0.3.16
  - @adatechnology/game-terrain@0.9.17
  - @adatechnology/game-terrain-three@0.6.19
  - @adatechnology/game-weapons@0.15.8

## 1.14.0

### Minor Changes

- ba73da5: Comer com talher: o uso de mão `eat_with_cutlery` (o garfo vai à comida que a outra mão segura diante do peito e à boca, três vezes) e o efeito do talher; na sala, o talher na mão que trabalha come a comida da outra mão (o efeito e a porção são da comida; o talher fica). Talheres na gaveta da cozinha (pool `pia`).
- ba73da5: Duas mãos: com uma coisa na mão que trabalha, E pega a segunda com a outra mão (a mão vai até ela e fecha, gesto `stow`) e a leva ao lado do corpo; G joga primeiro a da mão que mira e depois a outra; o gesto de um botão com as duas ocupadas diz "mãos cheias". `held-items.ts` guarda a coisa da outra mão. O impacto do corpo arremessado sai do room.ts para `slam-hit.ts`.

### Patch Changes

- ba73da5: Em 1ª pessoa, o que a mão direita livre segura é desenhado com as mãos (camada de 1ª pessoa), como já era o da esquerda: a lata no gole aparece na mão em vez de ficar escondida atrás do punho e da gola.
- ba73da5: O corpo que anda até o ponto de um gesto (pegar com a outra mão, apertar um botão) para antes do que está na frente em vez de empurrá-lo: a mesinha onde estava a lata não tomba mais.
- Updated dependencies [ba73da5]
- Updated dependencies [ba73da5]
  - @adatechnology/game-items@0.10.0
  - @adatechnology/game-kit-defaults@1.4.9

## 1.13.0

### Minor Changes

- 42fe331: `openAreaAsync` monta a área um item por vez e espera `between` (por padrão uma volta do laço de eventos) depois de cada um: uma área de itens pesados (a de
  veículos monta dez veículos de um segundo ou mais cada) não trava mais a página, nem o worker de um teste, do primeiro item ao último. Num runner de CI
  carregado, a frota montada de uma vez prendia o worker além dos 60 s do RPC do vitest ("Timeout calling onTaskUpdate"). `openArea` monta os mesmos itens
  na mesma ordem, de uma vez; a montagem saiu do `room.ts` para `area-steps.ts`.

### Patch Changes

- Updated dependencies [a901d9a]
- Updated dependencies [7db848b]
- Updated dependencies [d609345]
  - @adatechnology/game-items@0.9.1
  - @adatechnology/game-vfx@0.20.1

## 1.12.1

### Patch Changes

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

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-items@0.9.0
  - @adatechnology/game-fluids@0.8.0
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-destruction@0.38.1
  - @adatechnology/game-destruction-three@1.10.2
  - @adatechnology/game-fluids-three@0.6.18
  - @adatechnology/game-kit-defaults@1.4.8
  - @adatechnology/game-player@0.15.1
  - @adatechnology/game-render-three@0.5.7
  - @adatechnology/game-runtime@0.3.15
  - @adatechnology/game-terrain@0.9.16
  - @adatechnology/game-terrain-three@0.6.18
  - @adatechnology/game-weapons@0.15.7

## 1.12.0

### Minor Changes

- e413bdc: O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
  contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
  `game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
  que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
  `HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
  arena, levanta onde nada o impede.
- aa2385b: Lavar a louça e beber água nas pias. Toda pia dá água no copo que a mão segura (enche sob a torneira, fecha e bebe) ou na mão em concha; a pia da cozinha e o tanque lavam a louça suja da cuba com detergente e esponja (abre a torneira, dose de detergente, ensaboa com espuma, enxágua pela vazão, põe no escorredor, fecha) e já vêm com louça suja, detergente, esponja e um copo. Copo e taça guardam líquido, a louça mostra sujeira e espuma, o detergente se gasta, e o corpo tem os usos de mão wash_dishes, fill_cup e drink_cupped_hands, mirando o jato da torneira. A sala de teste empresta à pia os itens ao alcance (inclusive os desenhados nas prateleiras, que viram o item real ao serem pegos) e acha os itens pelo catalogId, não pelo fim do nome.
- aa2385b: Revisão das ações da pia. O recipiente de beber é o que guarda líquido (`vesselAt`), não um nome. Beber com a mão e lavar pedem as mãos livres (`needs_free_hand`), e um uso sem o movimento do corpo não aparece (`no_animation`) nem termina "ok" sem animação. O corpo vai até a pia (`approach`), e o alcance da mão é medido do ombro (`HAND_USE_SHOULDER`, `HAND_USE_ARM`), então o copo e o prato ficam sob o jato. A próxima pose de uma rotina substitui a anterior da mesma rotina. A pia lê os tamanhos do catálogo, e `releaseObject3D` libera os buffers de instância das malhas instanciadas.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).
- 805d276: O vaso reconhece o desentupidor pelo que o item faz, não pelo nome: `ITEM_TOOLS`/`ItemTool` (game-contracts), `ItemDef.tools` no catálogo (o `plunger` do game-items-goods é `tools: ['plunger']`, validado por `createItems`), `TestableItem.tools` e `ControlledHand.tools`, que a sala passa com a mão. O uso `plunge` pede `tool: ItemTool` e confere `hand.tools`; um `foo_plunger` sem a ferramenta não desentope mais.
- 805d276: O vaso funciona igual em qualquer sala (CLAUDE.md §17): o SDK do objeto passa a marcar o tempo do que antes só a sala de teste fazia. `createUseBody` (game-interactables) pergunta ao corpo do host se ele pode tomar a pose (`ControlledBody.blocked`: sem assento, objeto fora) antes de oferecer o uso, o põe na pose (`begin`), diz o tempo a cada passo (`step`) e o solta ao fim (`end`), também quando o objeto sai do mundo; o vaso junta o que transborda por 0,25 s antes de o host derramar (`spill`) e leva o que o sifão engoliu por 0,5 s (`swallow` com o progresso). A sala só move e desenha (`createBodyActions` vira o `ControlledBody` da sala, `Seating.has`). Um host sem `setBasin`, `spill`, `looseInside`, `swallow` ou corpo recebe o uso recusado com o motivo (`host_lacks`, `needs_body`) em vez de "ok"; fazer 1 e 2 pede as mãos livres pela mesma regra das pias (`handsAreFree`, motivo `needs_free_hand`), e um assento que não existe recusa antes de abrir a tampa (§18). `PLUNGE_STROKE_SECONDS` mora em game-contracts, um só para o vaso e o avatar.

### Patch Changes

- 171f730: Quando algo fica mais perto do meio do jogador do que o olho, a sala recuava a câmera em linha reta até o meio, na altura do olho, e ela podia entrar no tronco ou ficar sobre a abertura do colarinho (que o pescoço fecha e a primeira pessoa esconde), mostrando o corpo por dentro. Agora quem recua o olho é o próprio corpo (`PlayerAvatar.eyeWithin`, `RoomAvatar.eyeWithin`): primeiro o pescoço endireita, depois as costas, o olho girando em torno do quadril até no máximo ficar sobre ele. O tronco do jogador ganha tampa no colarinho e na barra (`closeTrunk`), feitas do próprio perfil do tronco.
- 171f730: Em primeira pessoa, uma vista pedida por roteiro (`room.look`: cenários, a mesa de testes, a vista com que uma área abre) deixava a câmera no meio do corpo, acima do colarinho, e olhando para baixo aparecia um arco azul enorme: o alto da camisa com a abertura do pescoço. A vista continua exatamente onde o roteiro pede, e agora o corpo recua para que os olhos fiquem nela (`createEyePlacement`, que sai de `room.ts`). E, ao levantar depois de agachar ou sentar, o tronco volta ao repouso: a inclinação da pose ficava no corpo e o olho de pé ficava 5 cm mais baixo.
- Updated dependencies [950fc0c]
- Updated dependencies [eda6584]
- Updated dependencies [e3e0eab]
- Updated dependencies [e413bdc]
- Updated dependencies [e3e0eab]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [1c62d58]
- Updated dependencies [e02f71e]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-destruction@0.38.0
  - @adatechnology/game-destruction-three@1.10.1
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-player@0.15.0
  - @adatechnology/game-items@0.8.0
  - @adatechnology/game-shapes-three@0.5.1
  - @adatechnology/game-kit-defaults@1.4.7
  - @adatechnology/game-terrain@0.9.15
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-fluids@0.7.4
  - @adatechnology/game-fluids-three@0.6.17
  - @adatechnology/game-render-three@0.5.6
  - @adatechnology/game-runtime@0.3.14
  - @adatechnology/game-terrain-three@0.6.17
  - @adatechnology/game-weapons@0.15.6

## 1.11.0

### Minor Changes

- c418774: Toda ação de controle tem o gesto do corpo (CLAUDE.md §18): `BodyGesture` (apertar, girar, virar a tecla, riscar o fósforo, despejar, pôr dentro, virar o recipiente, guardar na mochila, ler, puxar) no contrato, com `ItemControl.gesture`/`at` e `ModuleHost.gesture`; tempo, fases e pose da mão no `game-player` (`createGestureTimeline`, `gestureHandPose`, `gestureHandOf`: a mão livre trabalha e a arma fica na outra); `GESTURE_OF_ACTION` e `GESTURE_OF_USE` no `game-interactables` (TV, interruptor, disjuntor, torneira, fogão, gás, máquina, lixeira, pote); a casa (`HOUSE_GESTURES`: portas de correr, portão, caixa de correio, cortina, gaveta, armário, interruptor) e a sala tocam o gesto e só então mexem na coisa. O kit-audit §18 passa a ler as interações da casa.

  Quem toca o gesto é o `game-player` (`createGestureHands`: o corpo anda até o ponto, se abaixa, a mão vai e a coisa reage quando ela chega; para se o corpo cai), usado pela sala e por qualquer jogo com corpo. `gestureHandOf` escolhe a mão que segura a coisa para `put_in` e `pour` e a livre para o resto, e devolve `null` com as duas mãos ocupadas (`freeHandOf`); `start` diz por que recusou (`busy`, `hands_full`, `no_body`). `ModuleHost.gesture` devolve `false`, e o host diz o motivo, quando nada foi feito; um host sem corpo o deixa de fora. A casa entrega o gesto de cada alvo (`gestureOfHouseTarget`). `HandsRules.byHandle` é opcional (`HANDS_BY_HANDLE`), para regras escritas antes da alça. O botão de um programa (máquina de lavar) é lido do spec (`devicePointOf`: a interação do aparelho, a peça que mostra que está ligado ou a tomada), nunca pelo id que a interação recebeu.

- dfd7dd2: Lança-chamas M2: os tanques de combustível são do corpo, não da mão. O modelo na mão é só a lança (`ModelParts.worn`, `buildWeaponModelById(id, { worn: 'separate' })`); em terceira pessoa o corpo carrega os tanques no slot `back` com a mangueira ligada à lança, e em primeira pessoa o jogador não os vê (antes ficavam 2 a 22 cm à frente do olho e a tela inteira ficava verde: 52% dos pixels). A moldura da visão (`viewKindOf`) passa a ter teste de cobertura da tela para todo o catálogo.

  Barra de armas: cada slot mostra o ícone da arma. O módulo diz o ícone de cada ferramenta do arsenal (`TestableModule.toolThumbnails`, contrato novo e opcional), inclusive das que nenhum item representa (armas genéricas, mão, chute, empurrão, punhos); os quatro que faltavam são gerados pelo gerador de miniaturas (`buildBodyActionModel`).

- c418774: A mão livre abre a porta (a pistola ou o copo ficam na outra mão, `RoomDoorOptions.hand`), e o que tem alça vai pendurado pela alça: `CARRY_HANDLE_TAG` marca a alça no modelo (o balde marca a sua), `gripOnHandle`/`gripOfItem(size, hand, handle)` e `HANDS_DEFAULTS.byHandle` (um balde de 10 kg vai numa mão só, pela alça), `hangingCarryPose` leva o braço ao lado do corpo.
- dfd7dd2: A blade, a club or a tool now stays closed in the fist through the whole blow, in both cameras. The arm stops where a person's does (the wrist turns only so far), and the
  tool used to keep the turn the arm could not follow, so it spun loose in the hand (30 to 96 degrees in third person) and the brass knuckles stayed behind the punch (25 to 48 cm).
  `HandSeat` (game-contracts, the second argument of `ModuleHost.setHandTargets`) tells the module where the hands really ended; the room reads it from the body
  (`RoomAvatar.reached`, from `createPlayerAvatar`'s new `reached`) in third person and from the first-person arms (`RoomFirstPersonArms.handPose`) in first person,
  the weapons module moves a tool rigid in the hand (`melee`, `tool`) with it, and the body reaches again for the other hand. Aimed weapons keep their aim.
  The axe, the pickaxe and the spear are held with both hands; the bat's windup goes back over the right shoulder instead of through the face, and the shovel's swing
  stays within the left arm's reach. `game-test-room` takes the first-person layer pass out of `room.ts` (`first-person-layer.ts`).

### Patch Changes

- 9fc5578: `perfWork` (na página da sala, `?perf=work`) conta o trabalho que cada sistema pede por quadro no canal `perf`: raios do mundo de destruição, consultas à física, raios em malhas do three.js e triângulos testados. A linha de cada segundo diz isso por quadro e pelos sistemas que mais pedem, e o quadro lento diz o que os sistemas dele pediram. Os contadores só são postos nesses métodos quando ligado e saem com a sala: desligado, nada é embrulhado. Uma coleta de lixo num quadro lento escreve uma linha `gc_pause` com os KB que cada sistema alocou desde a coleta anterior (o que encheu o heap).
- a476260: `HandSeat` answers whether it moved the tool: the room reads the targets again and the arms reach again only then, so a gun is reached for once a frame (it was twice in third person).
- Updated dependencies [9dab642]
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [cde4203]
- Updated dependencies [dfd7dd2]
- Updated dependencies [9dab642]
- Updated dependencies [7a446c4]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [9dab642]
- Updated dependencies [da7db57]
- Updated dependencies [61122e9]
- Updated dependencies [9b4aa81]
- Updated dependencies [b9a1ce3]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-physics-jolt@0.7.8
  - @adatechnology/game-destruction-three@1.10.0
  - @adatechnology/game-destruction@0.37.0
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-player@0.14.0
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-physics@0.11.2
  - @adatechnology/game-items@0.7.2
  - @adatechnology/game-kit-defaults@1.4.6
  - @adatechnology/game-terrain@0.9.14
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-fluids@0.7.3
  - @adatechnology/game-fluids-three@0.6.16
  - @adatechnology/game-render-three@0.5.5
  - @adatechnology/game-runtime@0.3.13
  - @adatechnology/game-terrain-three@0.6.16
  - @adatechnology/game-weapons@0.15.5

## 1.10.5

### Patch Changes

- 3e98ad6: Revisão do #681: o raio que nasce dentro de um vão só encontra a peça quando é bala, estilhaço ou corpo em voo (mira e oclusão ficam como antes, e o golden de fratura volta ao da main); a peça arremessada usa o mesmo raio de corpo em voo que a granada (`flyingBodyHit`); a marca assentada na face curva testa só os triângulos sob ela (cerca de 1.400 por marca em vez de 11 mil), reaproveita os temporários e não guarda a face depois de desenhar.
- Updated dependencies [c090e0b]
- Updated dependencies [3e98ad6]
- Updated dependencies [991b2e8]
  - @adatechnology/game-terrain@0.9.13
  - @adatechnology/game-terrain-three@0.6.15
  - @adatechnology/game-destruction-three@1.9.2
  - @adatechnology/game-destruction@0.36.1
  - @adatechnology/game-vfx@0.20.0
  - @adatechnology/game-kit-defaults@1.4.5
  - @adatechnology/game-fluids-three@0.6.15

## 1.10.4

### Patch Changes

- Updated dependencies [3421cd0]
- Updated dependencies [3421cd0]
  - @adatechnology/game-vfx@0.19.0
  - @adatechnology/game-destruction-three@1.9.1
  - @adatechnology/game-fluids-three@0.6.14
  - @adatechnology/game-kit-defaults@1.4.4

## 1.10.3

### Patch Changes

- ce48cb8: The room's line for furniture that lost a part and became a loose piece no longer says it came apart and falls: a short table that loses a leg stands on the three left (spec 023), and the line said it fell.
- Updated dependencies [ce48cb8]
- Updated dependencies [ce48cb8]
  - @adatechnology/game-destruction@0.36.0
  - @adatechnology/game-destruction-three@1.9.0
  - @adatechnology/game-items@0.7.1
  - @adatechnology/game-kit-defaults@1.4.3

## 1.10.2

### Patch Changes

- dfd7de2: Padrão de entrada sob AK e M32 na casa completa: o pé do poste é o próprio pilar, a granada não atravessa mais o poste, os estilhaços de uma granada que explode no buraco cortam o aço, e as marcas seguem a superfície curva.

  - game-interactables: `castWithMember` (com `wrapsMember` e `endsMember`): o colar e o pé ou o topo desenhados num trecho de pilar são a mesma concretagem dele.
  - game-destruction: balas e estilhaços que cruzam uma gaiola nua (`stripped`) cortam as barras que atingem; ela segura pelo que sobra e, sem barras, cai o que estava sobre ela. `RaycastOptions.body` — o raio de um corpo em voo bate no miolo atrás do cobrimento que saiu e nos vergalhões de pé na faixa cortada; o raio que começa dentro de um buraco (uma carga que explode ali) encontra a peça a partir de onde sai.
  - game-destruction-three: a marca (furo, lasca, sombra do vão) numa face curva é assentada sobre ela, sem sair da silhueta.
  - game-test-room: o voo das granadas e foguetes usa `body: true`.

- Updated dependencies [033113e]
- Updated dependencies [872bbaa]
- Updated dependencies [1a70d56]
- Updated dependencies [dfd7de2]
- Updated dependencies [ab8be54]
  - @adatechnology/game-destruction-three@1.8.1
  - @adatechnology/game-vfx@0.18.0
  - @adatechnology/game-items@0.7.0
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-destruction@0.35.0
  - @adatechnology/game-fluids-three@0.6.13
  - @adatechnology/game-kit-defaults@1.4.2
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-fluids@0.7.2
  - @adatechnology/game-player@0.13.5
  - @adatechnology/game-render-three@0.5.4
  - @adatechnology/game-runtime@0.3.12
  - @adatechnology/game-terrain@0.9.12
  - @adatechnology/game-terrain-three@0.6.14
  - @adatechnology/game-weapons@0.15.4

## 1.10.1

### Patch Changes

- Updated dependencies [b0a9d3a]
  - @adatechnology/game-destruction@0.34.0
  - @adatechnology/game-destruction-three@1.8.0
  - @adatechnology/game-physics@0.11.1
  - @adatechnology/game-physics-jolt@0.7.6
  - @adatechnology/game-items@0.6.1
  - @adatechnology/game-kit-defaults@1.4.1

## 1.10.0

### Minor Changes

- af0af77: Switch "Placa de vídeo: economia / alto desempenho" na BANCADA da sala (recarrega pedindo a GPU escolhida e mostra a que entrou de fato); o kit cria o renderer
  pedindo alto desempenho por padrão (`KitWorldOptions.powerPreference`). Quando o navegador ignora o pedido (o Chrome no Linux), o switch diz isso e dá o comando
  testado para abrir o Chrome na NVIDIA, com botão de copiar. Uma sala que não consegue criar o contexto WebGL diz isso na tela de carregamento (`explainingBootErrors`).

### Patch Changes

- Updated dependencies [1675bf9]
- Updated dependencies [af0af77]
  - @adatechnology/game-items@0.6.0
  - @adatechnology/game-kit-defaults@1.4.0

## 1.9.0

### Minor Changes

- 0a03250: O registro diz em que GPU a sala desenha: linha `gpu` no começo da sessão (nome, tipo, WebGL e limites), o nome em toda linha de desempenho e de travada, linha
  na BANCADA e aviso `gpu_weaker` com o comando para abrir o Chrome na placa quando a página desenha na integrada e a máquina tem uma dedicada parada (o servidor
  de dev informa as placas em `GET /__room-gpus`). O aquecimento de shaders diz se é o da cena carregada ou uma troca de luzes durante o jogo (`KitWarmUpEvent.reason`).

### Patch Changes

- Updated dependencies [0a03250]
  - @adatechnology/game-kit-defaults@1.3.0

## 1.8.0

### Minor Changes

- 06cda47: O quadro lento diz onde foi o tempo do desenho: `render.before`, `render.main`, `render.extra` e `render.after` medidos pelo `systemProbe`, quantos programas WebGL ele
  ligou e as fases do próprio quadro. O aquecimento de shaders que a troca de luzes da cena dispara vira linha do registro (`KitWorldStartOptions.onWarmUp`): por que
  começou (luzes encontradas, esperadas e as fora do orçamento) e quanto durou.

### Patch Changes

- Updated dependencies [06cda47]
  - @adatechnology/game-kit-defaults@1.2.0

## 1.7.0

### Minor Changes

- bf344a4: Canal `perf` no Registro de Comportamento: resumo por segundo (fps, média, p95, máx e contagens), cada quadro lento com o tempo de cada sistema e de cada fase,
  tarefas longas e quadros longos com os scripts, erros da página, promessas rejeitadas e contexto WebGL perdido. O registro é guardado no navegador e no servidor de
  dev (`POST /__room-log`, tools/serve-room), que vigia o heartbeat e anota quando a página trava; a sessão que travou é oferecida para baixar ao recarregar.

### Patch Changes

- Updated dependencies [d265c25]
- Updated dependencies [56c5fac]
  - @adatechnology/game-destruction-three@1.7.8

## 1.6.6

### Patch Changes

- 5146696: O tiro acerta o destroço: um tijolo que a explosão jogou (voando ou caído) recebe o tiro no ponto, é empurrado dali e, se o tiro tem a energia que o material pede para quebrar (`world.breakJoules`, a mesma regra das unidades da parede), quebra em pedaços do material; menos que isso, lasca um caco. Antes o tiro atravessava o destroço como se ele não existisse (o mundo de destruição não guarda destroço). Novos: `DestructionRenderer.debrisOnRay` e `strikeDebris`.
- Updated dependencies [5146696]
- Updated dependencies [5146696]
  - @adatechnology/game-destruction@0.33.2
  - @adatechnology/game-destruction-three@1.7.6

## 1.6.5

### Patch Changes

- Updated dependencies [af6b0b0]
- Updated dependencies [ba6dbbc]
- Updated dependencies [ba6dbbc]
  - @adatechnology/game-vfx@0.17.0
  - @adatechnology/game-destruction-three@1.7.5
  - @adatechnology/game-destruction@0.33.1
  - @adatechnology/game-fluids-three@0.6.12
  - @adatechnology/game-kit-defaults@1.1.6

## 1.6.4

### Patch Changes

- Updated dependencies [9c5ff84]
- Updated dependencies [32696c4]
  - @adatechnology/game-destruction-three@1.7.4
  - @adatechnology/game-destruction@0.33.0
  - @adatechnology/game-items@0.5.4
  - @adatechnology/game-kit-defaults@1.1.5

## 1.6.3

### Patch Changes

- Updated dependencies [a2bf6b3]
- Updated dependencies [90056ac]
  - @adatechnology/game-destruction-three@1.7.3
  - @adatechnology/game-destruction@0.32.0
  - @adatechnology/game-items@0.5.2
  - @adatechnology/game-kit-defaults@1.1.4

## 1.6.2

### Patch Changes

- 70df74e: A granada e o foguete estouram na parede já furada: o filtro de raios do motor não dá mais a parede como coberta quando a brecha a redesenha, e o projétil voa com a largura do corpo dele (centro e borda), não como uma linha.
- Updated dependencies [70df74e]
  - @adatechnology/game-destruction-three@1.7.2

## 1.6.1

### Patch Changes

- dec8998: Uma peça quebra nos sólidos de que é feita, não na caixa que os envolve. `PartSpec.solids` (contrato) lista os sólidos da peça no espaço dela (as tábuas de um
  armário, as almofadas e a estrutura de um sofá, as fiadas de uma churrasqueira); o plano de fragmentos corta cada um com a sua parte do orçamento, e nenhum
  fragmento sai do ar entre eles. Tábua sem veio (MDF, parede de plástico, chapa) racha a partir do ponto atingido em placas irregulares (`shard`), nunca em
  retângulos de corte reto; espuma (`splitForm: 'granules'`) rasga em pedaços do seu tamanho, não em lajes da espessura da almofada. Furo em metal mostra o anel
  de aço nu em volta (a marca `dent` da família metal, que o renderer ignorava). `PartDestruction.units` (interactables) diz a alvenaria de uma peça; a churrasqueira
  e a lareira da casa são de tijolo maciço assentado, e o tiro derruba tijolos onde acerta.

  O fogo e a fumaça têm estilo configurável: `RendererOptions.fireStyle` (`'volumetric'`, o padrão, ou `'particles'`) vale para as partes que queimam e para os
  lugares que um host mantém em chamas com `renderer.burnAt(key, point, radius, seconds)` / `stopBurn(key)` (mancha de combustível, zona do molotov, chão em chamas),
  que antes a sala e o kit-defaults desenhavam com partículas por quadro. A placa de uma tábua sem veio fica dentro da tábua (girada, não invade a vizinha).

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-destruction@0.31.0
  - @adatechnology/game-destruction-three@1.7.0
  - @adatechnology/game-kit-defaults@1.1.3
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-fluids@0.7.1
  - @adatechnology/game-fluids-three@0.6.11
  - @adatechnology/game-items@0.5.1
  - @adatechnology/game-player@0.13.4
  - @adatechnology/game-render-three@0.5.3
  - @adatechnology/game-runtime@0.3.11
  - @adatechnology/game-terrain@0.9.11
  - @adatechnology/game-terrain-three@0.6.13
  - @adatechnology/game-weapons@0.15.3

## 1.6.0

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
  - @adatechnology/game-items@0.5.0
  - @adatechnology/game-fluids@0.7.0
  - @adatechnology/game-destruction-three@1.6.0
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-destruction@0.30.5
  - @adatechnology/game-fluids-three@0.6.10
  - @adatechnology/game-kit-defaults@1.1.2
  - @adatechnology/game-player@0.13.3
  - @adatechnology/game-render-three@0.5.2
  - @adatechnology/game-runtime@0.3.10
  - @adatechnology/game-terrain@0.9.10
  - @adatechnology/game-terrain-three@0.6.12
  - @adatechnology/game-weapons@0.15.2

## 1.5.0

### Minor Changes

- ea223fd: The test room watches the player's feet: the first time they are more than 30 cm under the floor it logs a failed check (`player_fell`) with where, how deep, the engine's ground tile under the feet (`DestructionRenderer.groundTileAt`: none, slab or field, updates since laid, dirty, pending), what the body stood on, the stance, whether it was knocked down, its vertical speed and the frame's steps. Explosion lines in the log now say where it went off (x, z).

### Patch Changes

- Updated dependencies [ea223fd]
  - @adatechnology/game-destruction-three@1.5.0

## 1.4.0

### Minor Changes

- 573f20a: One seat for every piece of furniture. The room's seating (`createSeating`) is now the only place a body sits or lies: a catalogue item with `seats` and a module's own furniture (`ModuleHost.seating`, new: `HostSeating`, `HostSeatHolder`, `HostSeatState`) go through it, and the houses of the floorplan area hand the kit world's `seat` event to it, so sitting on a house sofa poses the body instead of only flashing a message.

  Sitting down, lying down and getting up are animated (the body goes from its feet to the seat and back; lying sits first and then lies back). Seated, the walk is held and E, Space or a walk key gets up at the seat's exit; E never grabs or pushes the seat and goes no further than the seat (a house listening to E does not sit again). The body keeps the seat's facing while the view turns, so the legs stay on the cushion; the view lying down starts over the feet and stops above the chest, and the third-person boom looks at the seated body from above.

  `ItemSeat.pos` (and `SeatSpec.pos`) is now the surface the body rests on; the body puts its own joints above it, measured on the drawn body (the thigh's thickness seated, the depth of the back lying). The avatar's `seat` state is `{ pose, surface, progress }` (was `{ pose, hip }`). The household beds and sofas give the mattress and cushion tops.

### Patch Changes

- db33f2b: A piece in the hand is a body of its own mass pulled toward the hand by the hand's strength (`engine-hold.ts`, `HOLD_NEWTONS`, `holdForceOf`), no longer a kinematic body: a can taken from a pantry no longer throws the pantry, and what the held piece meets feels only its weight and an arm's quickness. `DestructionRenderer.loadOn(objectId)` gives the weight resting on a piece (`engine-load.ts`), and the test room's hands count it: a chair under a wardrobe is pinned (`hud.pinned`) instead of lifting the wardrobe.
- Updated dependencies [20d17af]
- Updated dependencies [db33f2b]
- Updated dependencies [e3b2b15]
- Updated dependencies [573f20a]
  - @adatechnology/game-destruction@0.30.4
  - @adatechnology/game-destruction-three@1.4.0
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-fluids@0.6.14
  - @adatechnology/game-fluids-three@0.6.9
  - @adatechnology/game-items@0.4.1
  - @adatechnology/game-kit-defaults@1.1.1
  - @adatechnology/game-player@0.13.2
  - @adatechnology/game-render-three@0.5.1
  - @adatechnology/game-runtime@0.3.9
  - @adatechnology/game-terrain@0.9.9
  - @adatechnology/game-terrain-three@0.6.11
  - @adatechnology/game-weapons@0.15.1

## 1.3.1

### Patch Changes

- d88f78c: A lasca leve (papel, farpa, caco) passa a saber das peças soltas que se mexem. O mundo de destruição é avisado de onde cada peça está antes dos estilhaços
  perguntarem o que há embaixo e à frente, e cada peça que andou no passo entra como `movers` do `FragmentSystem`: a lasca dentro da caixa dela mede o chão a
  cada passo, o caminho dela é varrido como a peça o vê (o painel do fundo de uma estante que tomba encontra a folha e a leva junto, não passa por ela), a que
  dormia ali acorda no mesmo passo, e a que fica sem espaço entre a peça e o que a segura é esmagada e some (`FragmentSystem.crushed` conta). O chão guardado de
  uma lasca é medido de novo quando ela anda metade do próprio tamanho, duas lascas na mesma altura sobre o mesmo chão se empilham pela ordem em que nasceram (a mais nova deita na mais antiga, sem face no mesmo plano) e lado a lado no ar não seguram uma à outra, a lasca lenta ainda
  encontra o lado do que está de pé, e `surfaceAt` não confunde mais uma folha deitada num tampo com uma lasca nascida dentro dele. A lasca que desce com o centro no fio de algo mais estreito que ela (a folha na lombada de um livro em pé) vira e escorrega para fora, em vez de ficar equilibrada no ar.
- Updated dependencies [d88f78c]
  - @adatechnology/game-destruction-three@1.3.2

## 1.3.0

### Minor Changes

- 8f1c8b7: As regras do kit que movem uma peça por conta própria (`goOverIfBalanced`, `checkUndermined`, `loosenIfFootless`, `topple`) passam por um ponto único com o
  nome da regra e são medidas por uma régua de energia (`KitEnergyLedger`): o que cada uma dá é contado (`renderer.kitEnergy()`) e, quando passa da queda da
  própria peça, avisado (`RendererOptions.onKitEnergy`, evento `kitEnergy` no `game-kit-defaults`). A sala registra `check`/`fail` com
  `invariant: kit_energy`. Nada é cortado: o comportamento das regras não muda.

### Patch Changes

- Updated dependencies [8f1c8b7]
  - @adatechnology/game-destruction-three@1.3.0
  - @adatechnology/game-kit-defaults@1.1.0

## 1.2.1

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0
  - @adatechnology/game-physics-jolt@0.7.5
  - @adatechnology/game-destruction-three@1.2.0
  - @adatechnology/game-kit-defaults@1.0.3
  - @adatechnology/game-player@0.13.1

## 1.2.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-items@0.4.0
  - @adatechnology/game-weapons@0.15.0
  - @adatechnology/game-kit-defaults@1.0.2

## 1.1.0

### Minor Changes

- 7856ce6: Fome e sede do jogador, e o efeito dos itens no corpo.

  - `game-player`: porte do `needs` do jogo do time (fome e sede de 0 a 100, começam em 20, sobem no relógio do jogo, mais rápido correndo e mais devagar com vigor alto; acima de 90 tiram vida até a morte por fome e sede). `player.use(efeito)` aplica o efeito que o catálogo resolveu: comida e bebida pela saciedade e hidratação do item, analgésico cura, curativo estanca, álcool limpa a ferida, calmante tira o pânico. `createBodyVitals` dá o mesmo corpo a quem não usa `createPlayer`; o HUD ganha as barras de fome e sede e `createVitalsPanel` mostra a caixa do corpo sozinha.
  - `game-test-room`: a sala tem esse corpo. Comer, beber (pelo litro e pela sede do líquido), tomar remédio e fazer curativo mudam vida, fome e sede; a caixa do corpo fica no canto de baixo à esquerda e a legenda diz quanto cada uma mudou (fome 20 → 12).
  - `game-items-goods`: a sede de uma bebida sai do volume bebido, numa fonte só: a sede que um litro do líquido mata (`drink.thirst` de `LIQUIDS` do game-fluids) vezes os litros de um uso (a garrafa, ou uma dose do galão). 500 ml da garrafa e 500 ml do líquido no copo dão o mesmo (`drinkHydrationOf`).

- 9a371a1: `warmUpAsync` no mundo do kit e na sala (`room.warmUpAsync()`): o aquecimento em várias tarefas para uma tela de carregamento esperar. A página da sala usa essa versão no fim da carga ("Preparando a imagem…"); a síncrona travava ~10 s numa tarefa só.
- ca79762: Legenda de teclas da sala: cada tecla e o que ela faz numa linha, num painel aberto ao carregar e alternado com F1 ou ?, que some ao travar o mouse; um selo "F1: teclas" fica no canto. Substitui a linha corrida de ajuda, que os painéis cobriam.
- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

### Patch Changes

- cce7ba2: Móvel solto que perde o piso sob um pé (furo de tiro, cova, cratera) volta a olhar os pés: se os que ainda apoiam não seguram o centro, vira peça e tomba para o buraco (`onLoosened` com causa `ground`).
- Updated dependencies [1435810]
- Updated dependencies [013367c]
- Updated dependencies [7856ce6]
- Updated dependencies [cce7ba2]
- Updated dependencies [9a371a1]
- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-destruction-three@1.1.0
  - @adatechnology/game-player@0.13.0
  - @adatechnology/game-kit-defaults@1.0.1
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-items@0.3.0
  - @adatechnology/game-weapons@0.14.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-destruction@0.30.2
  - @adatechnology/game-fluids@0.6.13
  - @adatechnology/game-fluids-three@0.6.8
  - @adatechnology/game-runtime@0.3.8
  - @adatechnology/game-terrain@0.9.8
  - @adatechnology/game-terrain-three@0.6.10

## 1.0.2

### Patch Changes

- 568ed1a: Os obstáculos que um módulo põe na sala ganham corpo no motor (T8.1). `game-contracts`: `ModuleHost.addBlocker(blocked, solids?)` aceita as caixas do mesmo obstáculo (`HostSolid`, `footprintSolid`). `game-destruction-three`: `DestructionRenderer.setHostSolids` põe caixas fixas de um módulo no motor. `game-test-room`: com motor, o corpo segura o jogador no lugar do veto, e o corpo de um veículo também o barra (o veto do motor pergunta à camada `vehicle`) (tiro, destroço, carro e explosão passam a encontrá-lo); o poste da torneira também é corpo. `game-floorplan-three`: paredes, portas fechadas, muros do lote e móveis da casa. `game-weather-three` e `game-vehicles-three`: o carro do banco de luzes e o da pista. Sem motor (`own`) o veto continua.
- Updated dependencies [568ed1a]
- Updated dependencies [63518cd]
- Updated dependencies [63518cd]
  - @adatechnology/game-contracts@0.43.1
  - @adatechnology/game-destruction-three@1.0.0
  - @adatechnology/game-kit-defaults@1.0.0

## 1.0.1

### Patch Changes

- 712b7f9: Andar não arrasta móvel pesado (T8.1). `game-player`: `PLAYER_WALK_PUSH_NEWTONS` (100 N, a ordem da força de empurrar sustentada da ISO 11228-2 para um homem). `game-test-room`: o corpo da sala usa essa força como `strength` do walker (`EngineBody.pushNewtons`), de modo que um sofá de 28 kg (atrito 115 N) para o jogador e uma cadeira leve cede; a caminhada por `moveBy` registra o esbarrão (`bump`) como no `own`.

  `game-player`: `footRestHeight` (o repouso de um pé redondo sobre o chão). `game-test-room`: o teleporte do jogador no motor põe o corpo onde a cápsula de fato repousa (bacia côncava: alguns milímetros acima do centro), não onde o chão está no centro.

- Updated dependencies [712b7f9]
  - @adatechnology/game-player@0.12.3

## 1.0.0

### Major Changes

- af3e3a2: `createTestRoom` exige a opção `physics`: sem ela lança `RoomPhysicsRequiredError` (código `ROOM_PHYSICS_REQUIRED`), em vez de cair no solver antigo. Migração: `physics: await createRoomPhysics()` (novo; carrega o Jolt e devolve o `PhysicsLoop` que a sala passa a dar o passo).

### Minor Changes

- 7849522: Sentar e o menu de ações da peça na mira. L senta no assento mirado (ou levanta); segurar L deita quando a peça tem assento `lie` (`seat: { keys, holdSeconds }`, padrão `['KeyL']`). U abre o menu de ações da peça na mira (sentar, deitar, abrir/fechar, pegar, empurrar, guardar na bolsa, equipar a arma), cada uma com a sua tecla; escolha por número ou clique, Esc ou U fecha (`actionMenu: false | { keys }`, padrão `['KeyU']`). `Seating.sit` aceita a pose preferida. A ajuda de teclas da sala traz as duas.

### Patch Changes

- 1eb0e09: Uma peça de várias partes repousa reta no Jolt (T8.1). `game-physics`: `BodyDesc.keepPartContacts` (o corpo mantém os pontos de contato de cada parte, em vez de o motor juntar os das partes num remendo dos quatro melhores: uma lâmina a 11 mm do chão escondia os pontos do cabo e a pá afundava 7 mm). `game-physics-jolt`: a opção liga-se por corpo. `game-destruction-three`: o corpo de uma peça de mais de uma parte a pede. `game-test-room`: o chute das peças leves (`kickLight`) também vale com o motor. Sem motor (`own`) nada muda.
- 183ef45: Quatro defeitos do caminho do motor, achados ao tirar o `own` dos testes de sala. `game-destruction-three`: uma peça fixa que passa de caixa a malha (a chapa que entorta) ia para o lugar da caixa mais o centro dela, longe do que está desenhado (`EngineStatics.reshape` põe a malha na origem); o broad phase dos raios também encontra a caixa em volta das malhas de um objeto (uma copa de folhas fica até 1,2 m abaixo da caixa que o mundo testa, e o raio que só toca a caixa não achava o objeto); `heldIgnores` novo (opção do renderer e das peças): o corpo que a peça na mão atravessa. `game-kit-defaults`: `debris.heldIgnores` repassa a opção. `game-test-room`: o que o jogador carrega atravessa o corpo dele (uma peça mais larga que o alcance do braço o empurrava para fora), e as coisas que nascem sem posição se espalham em fileiras de cinco (a sexta em diante nascia em cima da primeira). Sem motor (`own`) nada muda.
- 8240780: `@adatechnology/game-physics-jolt` passa a ser dependência de execução: `createRoomPhysics()` o importa em `src/`.
- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
- Updated dependencies [183ef45]
  - @adatechnology/game-physics@0.10.0
  - @adatechnology/game-physics-jolt@0.7.4
  - @adatechnology/game-destruction-three@0.29.3
  - @adatechnology/game-kit-defaults@0.6.2
  - @adatechnology/game-player@0.12.2

## 0.42.1

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0
  - @adatechnology/game-destruction-three@0.29.2
  - @adatechnology/game-kit-defaults@0.6.1
  - @adatechnology/game-player@0.12.1

## 0.42.0

### Minor Changes

- 7fcd9d8: O jogador da sala ganha o ponto `Locomotion` (TS.9g a TS.9m): o caminho `own` é o código de sempre, movido sem mudar comportamento; com `host.physics` (laço do motor) o corpo é um `createWalker` no mundo (`player-body.ts`), com o veto dos blockers, `kickLight` desligado, câmera na fase `present`, nocaute e batida, sentar/voar/veículo por `park`/`unpark` e o avatar lendo os pés desenhados. `Walker.teleport(feet)` novo no `game-player`; `Player.hold`, `Player.engine`, `drawnX`/`drawnZ` e o `bodiless` do `footing` na sala. Com `physics: 'own'` nada muda.

### Patch Changes

- ac65e03: O andador com sombra não varre nem empurra o corpo que o mundo ignora com a sombra (`ignorePair`), e a sala ignora a sombra do jogador para a granada e as cápsulas que nascem da mão: a granada deixa de ser lançada de volta pela cápsula em que nasce.
- Updated dependencies [7fcd9d8]
- Updated dependencies [3276e5d]
  - @adatechnology/game-player@0.12.0
  - @adatechnology/game-destruction-three@0.29.1

## 0.41.3

### Patch Changes

- Updated dependencies [8dde47f]
  - @adatechnology/game-destruction-three@0.29.0
  - @adatechnology/game-kit-defaults@0.6.0

## 0.41.2

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0
  - @adatechnology/game-player@0.11.0
  - @adatechnology/game-destruction-three@0.28.2
  - @adatechnology/game-kit-defaults@0.5.4

## 0.41.1

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0
  - @adatechnology/game-destruction-three@0.28.1
  - @adatechnology/game-kit-defaults@0.5.2
  - @adatechnology/game-player@0.10.5

## 0.41.0

### Minor Changes

- bb1a998: A granada de mão e as cápsulas da sala são corpos do motor (TS.5): `ProjectileModel.body` (o colisor do modelo desenhado) faz a sala lançar a granada no mundo físico, varrida e girando, e só contar o estopim; sem laço físico a sala voa a granada como antes. `WeaponFx.clearLoose()` tira cápsulas, carregadores e fumaça do mundo e da cena, e a área de armas o chama no `onClear` da sala.

## 0.40.1

### Patch Changes

- Updated dependencies [e4a9d0e]
- Updated dependencies [1328766]
  - @adatechnology/game-destruction-three@0.28.0
  - @adatechnology/game-kit-defaults@0.5.0
  - @adatechnology/game-player@0.10.4

## 0.40.0

### Minor Changes

- 4afbea0: feat(host): `ModuleHost.physics` e `ModuleHost.workers`; `createPhysicsServices`/`isPhysicsServices` no game-physics; `KitWorldPhysics.services` e `physicsHostOf` no preset; opção `workers` em `createTestRoom`.

### Patch Changes

- Updated dependencies [4afbea0]
- Updated dependencies [a0b02c4]
- Updated dependencies [155b35a]
- Updated dependencies [81add5e]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-kit-defaults@0.4.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-destruction@0.30.1
  - @adatechnology/game-destruction-three@0.27.1
  - @adatechnology/game-fluids@0.6.12
  - @adatechnology/game-fluids-three@0.6.7
  - @adatechnology/game-items@0.2.25
  - @adatechnology/game-player@0.10.3
  - @adatechnology/game-render-three@0.4.7
  - @adatechnology/game-runtime@0.3.7
  - @adatechnology/game-terrain@0.9.7
  - @adatechnology/game-terrain-three@0.6.9
  - @adatechnology/game-weapons@0.13.6

## 0.39.1

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cefa5d9]
- Updated dependencies [919616f]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-destruction-three@0.27.0
  - @adatechnology/game-destruction@0.30.0
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-fluids@0.6.11
  - @adatechnology/game-fluids-three@0.6.6
  - @adatechnology/game-items@0.2.24
  - @adatechnology/game-kit-defaults@0.3.9
  - @adatechnology/game-player@0.10.2
  - @adatechnology/game-render-three@0.4.6
  - @adatechnology/game-runtime@0.3.6
  - @adatechnology/game-terrain@0.9.6
  - @adatechnology/game-terrain-three@0.6.8
  - @adatechnology/game-weapons@0.13.5

## 0.39.0

### Minor Changes

- d7fa717: A cratera de uma carga no chão usa a energia real da carga. Os `specificEnergy` do solo são de joules reais (1 kg de TNT = 4,184 MJ; a granada de 800 kJ, a carga de contato de 4,2 MJ), mas o mundo de destruição entregava ao terreno o `energy` da escala de dano do arsenal (0,24 kg = 200 kJ): toda cratera saía com 1/5 da energia. `applyHit` explosivo agora lê `hit.tnt` vezes `TNT_JOULES` (exportado de `game-contracts`) quando o golpe traz `hasCharge` (novo em `Hit`: o mundo de destruição o marca quando a explosão recebeu `charge.tnt`, como a sala faz com toda carga do arsenal); sem carga dita, segue o `energy`. O PG-7V (0,45 kg) passa de 0,19 m para 0,39 m de fundo no solo do quintal.

  Os canos enterrados da casa (esgoto da NBR 8160 e águas pluviais da NBR 10844) quebram com cratera como a rede da rua: `createHouseBuriedPipes` (`game-floorplan-three`) lê o estágio de instalações e pergunta a `breachOf` de `game-urban`; o cano que a bacia alcança aparece no buraco, o que ela corta até a linha de centro quebra (vão) e vaza (`leakOfPipe`, novo em `game-urban`). `ModuleHost` ganha `onCrater` e `addTap` (`HostTap`), que a sala implementa com o terreno e o `game-fluids`; a área de casas liga os dois.

### Patch Changes

- Updated dependencies [d7fa717]
- Updated dependencies [9f0a371]
  - @adatechnology/game-terrain@0.9.5
  - @adatechnology/game-destruction@0.29.5
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-destruction-three@0.26.6
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-fluids@0.6.10
  - @adatechnology/game-fluids-three@0.6.5
  - @adatechnology/game-items@0.2.23
  - @adatechnology/game-kit-defaults@0.3.8
  - @adatechnology/game-player@0.10.1
  - @adatechnology/game-render-three@0.4.5
  - @adatechnology/game-runtime@0.3.5
  - @adatechnology/game-terrain-three@0.6.7
  - @adatechnology/game-weapons@0.13.4

## 0.38.4

### Patch Changes

- Updated dependencies [7e40a5b]
  - @adatechnology/game-player@0.10.0
  - @adatechnology/game-destruction-three@0.26.5
  - @adatechnology/game-kit-defaults@0.3.7
  - @adatechnology/game-items@0.2.22

## 0.38.3

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-destruction@0.29.4
  - @adatechnology/game-destruction-three@0.26.4
  - @adatechnology/game-fluids@0.6.9
  - @adatechnology/game-fluids-three@0.6.4
  - @adatechnology/game-items@0.2.21
  - @adatechnology/game-kit-defaults@0.3.6
  - @adatechnology/game-player@0.9.2
  - @adatechnology/game-render-three@0.4.4
  - @adatechnology/game-runtime@0.3.4
  - @adatechnology/game-terrain@0.9.4
  - @adatechnology/game-terrain-three@0.6.6
  - @adatechnology/game-weapons@0.13.3

## 0.38.2

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-destruction@0.29.3
  - @adatechnology/game-destruction-three@0.26.3
  - @adatechnology/game-fluids@0.6.8
  - @adatechnology/game-fluids-three@0.6.3
  - @adatechnology/game-items@0.2.20
  - @adatechnology/game-kit-defaults@0.3.5
  - @adatechnology/game-player@0.9.1
  - @adatechnology/game-render-three@0.4.3
  - @adatechnology/game-runtime@0.3.3
  - @adatechnology/game-terrain@0.9.3
  - @adatechnology/game-terrain-three@0.6.5
  - @adatechnology/game-weapons@0.13.2

## 0.38.1

### Patch Changes

- c6faa01: O corpo que anda em passos fixos deixa de tremer: `createStepPose` (game-player) guarda os dois últimos passos e mistura pelo `alpha` do agendador, e o distrito de referência desenha o corpo e a câmera por ele (a 144 Hz o corpo andava 0 ou 2 passos por quadro, variação de 118% na velocidade desenhada). Na sala, o braço da câmera em terceira pessoa volta a se afastar da parede (o `dt` da recuperação era sempre 0) e o olho sobe uma soleira ou borda de laje em poucos quadros, em vez de um salto de 4,5 cm.
- Updated dependencies [c6faa01]
  - @adatechnology/game-player@0.9.0

## 0.38.0

### Minor Changes

- 5682afd: O item tirado de um móvel vai para a mão: `ModuleHost.takeInHand` (`HostTakenItem`) leva o item com as mãos que ele pede; o `take` de um item guardado diz qual é (`Interactable.itemType`); a área de casas entrega o item ao apertar E, e a sala fecha a mão nele com a regra de mãos e coldre (uma mão: a arma fica na outra). A sala passa a respeitar as mãos que a peça pede em vez de deduzi-las da massa.

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-destruction@0.29.2
  - @adatechnology/game-destruction-three@0.26.2
  - @adatechnology/game-fluids@0.6.7
  - @adatechnology/game-fluids-three@0.6.2
  - @adatechnology/game-items@0.2.19
  - @adatechnology/game-kit-defaults@0.3.4
  - @adatechnology/game-player@0.8.1
  - @adatechnology/game-render-three@0.4.2
  - @adatechnology/game-runtime@0.3.2
  - @adatechnology/game-terrain@0.9.2
  - @adatechnology/game-terrain-three@0.6.4
  - @adatechnology/game-weapons@0.13.1

## 0.37.0

### Minor Changes

- 81e70aa: Hands and holster (owner's rule, 2026-11-24): `planHands`, `drawBackOf` and `interactionHandsFor` in game-player; `rules.hands` and `weaponHandsOf` in game-weapons; the test room picks a small thing up in the off hand with the weapon still in hand, and a big thing or a push first puts the weapon away in the slot that fits (`bodySlots`, default a hip holster) or drops it to the floor, drawing it back after.
- 81e70aa: A weapon put away is drawn on the body: `HostEvent` `holster` and `ModuleHost.bodySlot` (game-contracts), `PlayerAvatar.slot('hip' | 'back')` (game-characters-three), `createHolsteredWeapons`/`holsteredModel` (game-weapons-three: pistol on the hip, long gun across the back); the test room sends the events and lends the slots.
- 81e70aa: A big thing is carried in both hands: in front of the chest with a palm on each of its sides (`bothHandsCarry`), in first and third person; `?bodySlots=hip,back` on the test-room page.

### Patch Changes

- Updated dependencies [81e70aa]
- Updated dependencies [81e70aa]
  - @adatechnology/game-player@0.8.0
  - @adatechnology/game-weapons@0.13.0
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-destruction@0.29.1
  - @adatechnology/game-items@0.2.17
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-destruction-three@0.26.1
  - @adatechnology/game-fluids@0.6.6
  - @adatechnology/game-fluids-three@0.6.1
  - @adatechnology/game-kit-defaults@0.3.2
  - @adatechnology/game-render-three@0.4.1
  - @adatechnology/game-runtime@0.3.1
  - @adatechnology/game-terrain@0.9.1
  - @adatechnology/game-terrain-three@0.6.3

## 0.36.0

### Minor Changes

- c88deea: `jitWarmUp` (ligado por padrão): o primeiro `createDestructionRenderer` roda uma explosão numa parede pequena fora da tela, num mundo e num renderizador próprios, tudo liberado, uma vez por motor. A primeira explosão do jogo deixa de custar o dobro: o primeiro segundo de física cai 14% na explosão e 12% no martelo da sala, por 0,37 s a mais no carregamento. `false` desliga; `{ engine }` aquece também os caminhos do motor. `warmUpDestructionJit` é exportado. `game-shapes-three` passa a dependência de `game-destruction-three`. Na sala de teste: `debris.jitWarmUp` e `?warmup=0`.
- c71e079: Colisores fixos pelo coordenador de workers (spec 009, T10): `staticCollidersKind` (`destruction.static-colliders`, faixa `build`) com o núcleo puro `measureStaticPart`, que agora mede também no quadro principal; `RendererOptions.workers` (e `debris.workers` na sala) entrega as peças ao coordenador, opt-in porque a medida da sala não pagou. O preset hospeda a categoria.
- 51c7f3d: O trabalho que uma explosão deixa (grupos soltos a cortar em peças, fragmentos a soltar, entulho a acordar) pode correr num orçamento de quadro em **unidades de trabalho**, nunca em tempo (spec 008, T3.8aa). Desligado por padrão: sem a opção nada muda.

  `game-physics`: `WorkBudget` (o árbitro: `budgetMs` × `unitsPerMs` / `tier` unidades por quadro, padrões 4 ms, 100 e 1, e `maxWaitFrames` 12, decisão do dono em 2026-11-16), `WorkQueue` (trabalho guardado como dado, por prioridade e chave estável, ao menos um por quadro, o que esperou o teto sai de qualquer jeito; salva e carrega) e `WORK_KINDS` (a ordem fixa em que as filas tiram do orçamento). `WakeQueue.release` aceita `limit`.

  `game-destruction-three`: `RendererOptions.workBudget` (`ExplosionWorkOptions`: as opções do `WorkBudget` mais `costs`, padrões em `WORK_UNIT_DEFAULTS`). Os eventos aplicam no próprio quadro (clarão, poeira, trincas); cada grupo solto espera numa fila, o mais perto do `focus` primeiro, desenhado e sólido no objeto até a vez dele; fragmentos e a fila de despertar tiram do mesmo orçamento. `splitWorkUnits` estima o custo de um corte pelo tamanho do trabalho, sem contar caixas já ajustadas.

  `game-test-room`: `debris.workBudget` (o jogador é a câmera); a página da sala lê `?workBudget=4`.

- 6fb91f5: `room.measure(itemId)`: largura, profundidade e altura do modelo de um item do catálogo na rotação 0 (null para um id que o catálogo não tem), a mesma medida que a mesa de testes usa para as fileiras. Serve à área que põe lado a lado peças de vários módulos, como a casa e o quintal nas mesas da sala (`?area=house_tables`).

  `AreaPlacement.fixed`: a peça fica presa onde a área a pôs, sem física própria, seja qual for o item (um armário aéreo pendurado na parede, que solto no chão cai). Continua tomando tiro e quebrando; o que se solta dela cai.

- b37d94f: Spec 010, fases 1 e 3: passo fixo único e filas no prazo do quadro.

  - `game-physics`: `PhysicsLoop.stepFixed(steps)` roda passos inteiros vindos do agendador (`step(dt)` continua, com o próprio acumulador). **Quebra para quem implementa `PhysicsWorld`:** o membro `readActiveBodies(out)` passa a ser obrigatório (devolve só os corpos acordados).
  - `game-physics-jolt`: implementa `readActiveBodies`.
  - `game-render-three`: `createStaticBatchQueue` e a opção `queue` dos lotes estáticos, para o orçamento do quadro drenar a junção dos lotes.
  - `game-fluids-three`: `FilmManager.deferredQueue()`, a fila do filme de líquido no prazo do quadro; o tempo devido de um grid que sai é esquecido junto com ele.
  - `game-crowd`: o campo de fluxo passa a andar em células por passo (`cellsPerStep`) por padrão, não pelo relógio; `flow.ms` vale 0. Mesmo resultado em toda máquina.
  - `game-destruction-three`: `DestructionRenderer` ganha `interpolate`, `present`, `restoreStepPose`, `markMoved` e `deferredQueues` (desenho interpolado entre passos e filas registradas no orçamento); uma peça segurada pelo host (empurrar, carregar) é lida mesmo com o motor a dando como dormindo.
  - `game-test-room`: opção `frameTargetMs` (prazo do quadro); a pose do passo volta antes da fase `input`, para empurrar e carregar escreverem na pose do passo, não no desenho misturado do quadro anterior.
  - `game-destruction`: uma operação que lança exceção não passa estrutura e `detach` pela metade para a seguinte.

- adf4811: Com o motor Jolt, uma peça solta de várias partes (um poste com os fios) pode assentar o chão só sob a caixa de cada parte, e não sob a caixa de todas juntas. Desligado por padrão: o chão assentado é o mesmo de antes.

  `game-destruction-three`: `RendererOptions.tilesUnderParts` (e `PieceSystemOptions.tilesUnderParts`). Ligado, `EnginePieces.layGround` assenta os ladrilhos sob cada caixa de parte (`partBoxes`, com a mesma margem de 0,5 m, a mesma oscilação e os mesmos pontos do caminho). Uma peça de 23 m de largura feita de 26 partes finas assentava 72 ladrilhos (e o sólido de cada um); com a opção, assenta os que tem partes sob ou perto. Medido na sala: p99 do quadro do blast de 91 para 78 ms e máximo de 206 para 178 ms (T3.8v). Fica desligado porque, nas rodadas do blast, o poste que ganha energia (C1 acima de 5 kg·m) apareceu em 8 de 25 rodadas com a opção contra 2 de 25 sem ela; o dono decide.

  `game-test-room`: `debris.tilesUnderParts`, e `?tilesUnderParts=1` na página da sala.

- ca2dac7: Amortecimento de rolamento por material: além da resistência ao rolamento (C_rr), cada material da peça (`surfaceOf`: vidro e aço 0,02/s, madeira 0,4/s, borracha 0,3/s, tecido 1/s) e cada chão (`TerrainMaterial.rollingDamping`: concreto 0,3/s, cerâmica 0,1/s, grama 1,5/s, areia 2/s, lama 3/s) tiram uma parte do giro por segundo, e os dois se somam: a garrafa rola mais no piso liso, a tora para logo na grama. Cerâmica e madeira de piso passam a ter C_rr 0,008 e 0,01 (antes o 0,015 padrão). Contrato: `Rolling.damping` e `Material.rollingDamping`; o adaptador Jolt aplica os dois em todo corpo com `rolling` (`rollingImpulse`), e o `saveState` guarda o amortecimento. Terreno: `rollingDampingAt`. Renderizador: `terrainRollingDampingAt` (a sala de teste liga ao terreno). Em rampa a peça continua rolando, e um impulso a acorda e ela volta a rolar. Medição na sala: `examples/test-room/rolling-test.mjs`.

### Patch Changes

- b0a370f: O chão que o motor põe sob as peças custa menos, sem mudar o chão nem o que as peças fazem sobre ele.

  `game-terrain`: `Terrain.heightRange(minX, maxX, minZ, maxZ)` devolve os limites exatos da altura do terreno sobre um retângulo, lidos nos vértices que ele cobre (a altura entre vértices é uma mistura dos quatro ao redor), ou `null` quando o retângulo sai do terreno.

  `game-destruction-three`: com `terrainRangeAt` (opção do renderizador e do sistema de peças), um ladrilho que o terreno prova plano é assentado como laje sem ler as 25 921 amostras; qualquer relevo sob ele, uma cratera de um vértice inclusive, faz a leitura inteira como antes. `blastGroundTiles` (padrão 0, desligado: medido, 48 ladrilhos moveram cerca de 24 ms para o quadro da explosão e não melhoraram o pior quadro) assenta, na explosão, essa quantidade de ladrilhos ao alcance dela, os mais próximos primeiro, antes de as peças que ela solta precisarem deles. O sólido sob uma cratera refeito por uma mudança do chão reaproveita os cascos que a mudança não tocou.

  `game-physics`, `game-physics-jolt`: `ShapeDesc` composto aceita `reuseHulls`; o corpo guarda os cascos convexos da forma atual e a próxima forma dele pega os que são iguais bit a bit, em vez de montá-los de novo. Guarda só os cascos da forma atual, então a memória não cresce com as mudanças.

  `game-test-room`: a sala passa o `terrainRangeAt` do terreno dela.

- 85c7e53: Golpe corpo a corpo mirado para baixo: o que o olho já tem dentro do alcance da ferramenta é atingido como mirado. Desde que o golpe passou a sair do ombro para alcançar o chão, a faca (alcance 0,4 m) a 0,2 m de uma lata na mesa saía de 0,4 m acima do alvo e dava golpe no ar; a mesa de teste reprovava "faca alcança o item" na rodada diária desde 15/11.
- d3055fe: A falha do foguete ou da granada que bate antes de armar agora diz quantos metros ele voou e quantos o espoletim precisa ("bateu antes de armar (6,2 m dos 10 m que precisa), não explodiu").
- 23534c3: O indicador de carga (`createLoading`, `KitLoading`, `loadingMarkup`, `LOADING_CSS`, `nextPaint`) passa a morar em `@adatechnology/game-kit-defaults/world`, ao lado de `createKitWorld`: um jogo mostra o mesmo cartão da sala enquanto monta o mundo. A sala de teste usa e reexporta de lá com os nomes antigos (`RoomLoading`), sem mudança de comportamento.
- 3b22fa3: Latas e garrafas: o piso de massa da peça cai de 0,2 kg para `MIN_PIECE_MASS_KG` (20 g), então a lata vazia de 50 g pesa 50 g nos choques; a massa da peça cai com o líquido que sai (bebido, despejado ou vazado, na densidade do líquido) pelo novo `DestructionRenderer.setPieceMass`, e a inércia de giro acompanha; o líquido de dentro da lata gira só metade do que um sólido de mesma massa (`LIQUID_SPIN_COUPLING`), em vez de ser tratado como sólido.

  O corpo de um recipiente segurado (cinemático no Jolt) também guarda a massa nova e a recebe ao ser solto; os refits de quebra mantêm a massa sem o líquido que saiu; a perda é medida em kg com histerese de 10 g, na peça que guarda o líquido, e uma recarga soma massa.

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

- c360fa4: O que e mais denso que a agua afunda na sala: o volume que a peca desloca vem das partes do objeto como foram desenhadas (`displacedVolume`), nao da caixa em volta da peca. Marreta, chave inglesa e martelo (aco, caixa grande ou fina demais) boiavam por terem massa dividida por um volume inflado; agora vao ao fundo, e o que e leve (tabua, garrafa vazia, lata vazia) continua boiando.
- 8ebd34c: `createRaycastOcclusion` (com `OcclusionRayFilter`, `OcclusionPartRef`, `RaycastOcclusionWorld`, `RaycastOcclusionOptions` e `OCCLUDER_MIN_RADIUS`) sai da sala de teste para o `game-audio`: monta a consulta de oclusão sobre qualquer mundo que responda raios e diga o material de uma parte (um mundo do `game-destruction` serve), sem o `game-audio` depender de outro núcleo. A sala importa do pacote; o comportamento não muda.
- 02e9999: `@adatechnology/game-kit-defaults/world`: entrada nova com `createObjectRegistry` (registro de objetos do mundo: entrar, sair, segurar, soltar, achar) e `createReportPort` (relatos tipados do mundo). A sala de teste registra os objetos dela ali; o comportamento não muda.
- f7de1ec: `scheduler.systemProbe`: gancho opcional de medição, avisado antes e depois de cada sistema de cada fase (`enter(id)`/`leave(id)`); sem sonda não faz nada além de ler uma propriedade por sistema. `SystemProbe` é exportado. Na sala de teste, `frameParts.scheduler` entrega o agendador à ferramenta de medição (`tools/gpu/room-explosion.mjs`).
- 7a401c2: A sala de teste monta o mundo pelo host do kit (`createKitWorldSync` de `@adatechnology/game-kit-defaults/world`, spec 011 T1.5): renderizador, cena, câmera, sol, chão, destruição, fluidos, som, efeitos, orçamento de desenho, agendador, filas, marca-passo e laço vêm do host, na mesma ordem. Saem as cópias da sala (`blast-pacing.ts`, `simulation-phases.ts`, `frame-queues.ts`, `sun-shadow.ts`, `graphics.ts`) e o sol do `arena.ts`. `TestRoomOptions` e `TestRoom` não mudam; `RoomGraphicsOptions` passa a ser o `KitWorldGraphicsOptions` do host.
- c394683: O tiro num veículo não percorre mais a cena inteira para achar a normal da superfície. `DestructionWorld.shoot` agora devolve a normal traçada (`HitResult.normal`, da `surfaceRay` do corpo) e a sala usa essa normal para o empurrão do tiro, em vez de re-raycastar todos os triângulos do corpo — o quadro do tiro na porta de um sedã caía de ~24 ms para ~2 ms.

  A faísca do impacto (`impact_*`) entra no aquecimento da sala, então o primeiro tiro não paga os buffers da faísca em jogo.

- Updated dependencies [334489c]
- Updated dependencies [c88deea]
- Updated dependencies [96c27a1]
- Updated dependencies [737b677]
- Updated dependencies [f693949]
- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [b0a370f]
- Updated dependencies [c71e079]
- Updated dependencies [f1c7229]
- Updated dependencies [c4783d3]
- Updated dependencies [10f2df0]
- Updated dependencies [e3a9ee8]
- Updated dependencies [51c7f3d]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [18bd23f]
- Updated dependencies [dc3ad20]
- Updated dependencies [0095c76]
- Updated dependencies [fcf6f83]
- Updated dependencies [23534c3]
- Updated dependencies [f17aebb]
- Updated dependencies [3b22fa3]
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [8ebd34c]
- Updated dependencies [fc1310c]
- Updated dependencies [b37d94f]
- Updated dependencies [556586e]
- Updated dependencies [6cc4abe]
- Updated dependencies [20cdc73]
- Updated dependencies [adf4811]
- Updated dependencies [e987bbe]
- Updated dependencies [6356f68]
- Updated dependencies [232c3a6]
- Updated dependencies [65b522a]
- Updated dependencies [1fede95]
- Updated dependencies [6473d97]
- Updated dependencies [02e9999]
- Updated dependencies [f7de1ec]
- Updated dependencies [ca2dac7]
- Updated dependencies [5da32ec]
- Updated dependencies [1807dd8]
- Updated dependencies [631d9d0]
- Updated dependencies [da15205]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-kit-defaults@0.3.0
  - @adatechnology/game-destruction-three@0.26.0
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-destruction@0.29.0
  - @adatechnology/game-terrain@0.9.0
  - @adatechnology/game-player@0.7.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-fluids-three@0.6.0
  - @adatechnology/game-runtime@0.3.0
  - @adatechnology/game-vfx@0.16.0
  - @adatechnology/game-fluids@0.6.5
  - @adatechnology/game-items@0.2.16
  - @adatechnology/game-terrain-three@0.6.2
  - @adatechnology/game-weapons@0.12.2
  - @adatechnology/game-shapes-three@0.4.1

## 0.35.4

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0

## 0.35.3

### Patch Changes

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

- 33d2474: Destroço parado pode custar pouco (opcional: sem as opções nada muda). Orçamento de corpos acordados: acima de `maxAwakePieces` peças soltas (sugerido `SUGGESTED_MAX_AWAKE_PIECES`, 24), as mais antigas que já pararam (no chão, mais lentas que o limite de repouso, e a que está escorada só depois de manter a inclinação por 1,5 s) dormem onde estão, sem teletransporte; acima de `maxAwakeFragments` (sugerido 64) o mesmo vale para os fragmentos. A peça posta para dormir pelo orçamento guarda os pontos em que se apoiava e acorda quando qualquer um deles perde o apoio: a tábua escorada num degrau que sumiu cai, mesmo com o pé ainda no chão. Com `settledBatches` o destroço em repouso é desenhado em lote, um desenho por material (`createStaticBatcher` do `game-render-three`, que ganhou `materialKey` para juntar cópias iguais de um material): a colisão continua a de cada peça, e a peça atingida, acordada, amassada, escondida ou com qualquer evento volta a ser desenhada sozinha na hora. `settledBatchStats()` diz quantos lotes e quantas malhas. A sala de teste liga o desenho em lote; o orçamento fica desligado nela até decisão do dono (`debris.maxAwakePieces`/`maxAwakeFragments` ligam).
- 71b5bef: - `shadowCasterProbes`: cada sonda vem depois de uma sonda instanciada (e vice-versa). Na passada de sombra o three r160 desenha todos os objetos com um material de profundidade compartilhado e só escolhe o programa de novo quando o objeto troca entre comum e instanciado; seis sondas comuns em fila ficavam todas com o programa da primeira, e o `USE_MAP` da parede texturizada ligava no jogo, quando ela era desenhada logo depois dos destroços (instanciados) de uma explosão.
  - `FilmManager.warmUpProbes()`: o filme de combustível e sangue tem sondas para o aquecimento, com materiais que o gerenciador guarda até o `dispose`. Cada grade do filme liberava o próprio material, e o programa ia junto com a última; a próxima explosão que derramava combustível ligava de novo. A sala registra as sondas.
- d5850bb: Oclusão de áudio sem travar o quadro da primeira explosão.

  - `OcclusionSetup.budgetMs` (padrão 1 ms, em `OCCLUSION_DEFAULTS`) e `clock`: uma voz nova só é medida no `add`/`attach` quando o custo corrente de uma consulta (média móvel: metade da última, metade do que veio antes) cabe no tempo que resta ao quadro, então uma consulta cara (veículo no caminho) nunca roda ali; passou do orçamento, começa pela estimativa (voz medida vizinha, último resultado do ponto ou sem oclusão) sem consultar, e os `update` seguintes medem as que esperam dentro do orçamento (ao menos uma por quadro) e deslizam até a medida. A voz medida depois fica no valor exato da medida, igual à medida na hora.
  - `DestructionWorld.raycast(origin, direction, maxDistance?, options?)` com `RaycastOptions`: `skipLoose` deixa de fora as peças que o `splitGroup` cortou (também depois de `serialize`/`load`); a parte que caiu mas ainda é do objeto (`collapsed`) continua contando; `minObjectRadius` deixa de fora objetos pequenos. Sem opções, nada muda.
  - `createWorldOcclusion` da sala passa a ignorar peças soltas e objetos com raio menor que `OCCLUDER_MIN_RADIUS` (0,25 m, abaixo do comprimento de onda de 0,69 m da banda de 500 Hz da tabela de perda): parede, piso, porta e móvel em pé continuam ocluindo com a mesma perda.

- Updated dependencies [f4cf94f]
- Updated dependencies [0e0d121]
- Updated dependencies [1849ae6]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
- Updated dependencies [c2897e4]
- Updated dependencies [d5850bb]
- Updated dependencies [fec8942]
  - @adatechnology/game-render-three@0.3.0
  - @adatechnology/game-vfx@0.15.0
  - @adatechnology/game-audio@0.14.0
  - @adatechnology/game-destruction-three@0.25.0
  - @adatechnology/game-destruction@0.28.0
  - @adatechnology/game-fluids-three@0.5.0
  - @adatechnology/game-vfx-three@0.10.3

## 0.35.2

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-destruction@0.27.0
  - @adatechnology/game-destruction-three@0.24.4
  - @adatechnology/game-audio@0.13.6
  - @adatechnology/game-fluids@0.6.4
  - @adatechnology/game-fluids-three@0.4.25
  - @adatechnology/game-player@0.6.4
  - @adatechnology/game-runtime@0.2.13
  - @adatechnology/game-terrain@0.8.1
  - @adatechnology/game-terrain-three@0.6.1
  - @adatechnology/game-vfx-three@0.10.2
  - @adatechnology/game-weapons@0.12.1

## 0.35.1

### Patch Changes

- Updated dependencies [dd8f202]
- Updated dependencies [9dc3676]
  - @adatechnology/game-destruction@0.26.0
  - @adatechnology/game-vfx@0.14.0
  - @adatechnology/game-destruction-three@0.24.3
  - @adatechnology/game-fluids-three@0.4.24
  - @adatechnology/game-vfx-three@0.10.1

## 0.35.0

### Minor Changes

- 91bbed8: Water splashes by weapon and by charge: `createWaterEffects` (game-vfx) with a profile per class of round (pistol, rifle, battle rifle, sniper, buckshot, slug...) and per explosive (TNT and kind), ricochet off grazing shots, trails of bubbles, columns, domes, shock rings, waves that push what floats, rain of drops, mist and foam, all with lives and pool limits; `createWaterEffectsLayer` (game-vfx-three) draws them instanced. A `pond` ground 1.4 m deep (game-terrain) in the ground area; impact-fuzed rounds go off on the water and thrown charges sink (`ExplosiveBody.isTriggeredBy`); the test room splashes every shot where it crosses water, skips grazing ones off it, draws blasts under or over water (no fireball under it) and adds `blastAt(explosive, point)`.

### Patch Changes

- 175efec: Nothing stays in the air after a blast: a holder of an area (shelf, counter, stand) holds what lay on it only where it is still drawn, and asleep fragments look at the floor under them again.
- Updated dependencies [175efec]
- Updated dependencies [f99694c]
- Updated dependencies [29abbc1]
- Updated dependencies [91bbed8]
  - @adatechnology/game-destruction-three@0.24.2
  - @adatechnology/game-destruction@0.25.0
  - @adatechnology/game-vfx@0.13.0
  - @adatechnology/game-vfx-three@0.10.0
  - @adatechnology/game-terrain@0.8.0
  - @adatechnology/game-terrain-three@0.6.0
  - @adatechnology/game-weapons@0.12.0
  - @adatechnology/game-fluids-three@0.4.23

## 0.34.1

### Patch Changes

- ef76d96: O jogador atravessa o buraco de uma granada de 40 mm pulando, como por uma janela. Para passar por um buraco desenhado na parede, o corpo conta por partes: a perna por cima de um peitoril de até meio metro, os quadris e os ombros com a largura deles, e a cabeça abaixada até 1,6 m. Nas vigas, na cinta e nas vergas, as pedras de concreto ficam presas nas barras de cima e de baixo, e as faces da quebra são as laterais do corte.

## 0.34.0

### Minor Changes

- f3c98a9: O corpo passa pelo buraco que o tiro ou a explosão abriu na parede. O `follow` da parede das casas (`wallPiece`) ganhou `blocks(x, z, raio, y0, y1)`, que diz se a parede, como está desenhada agora, segura um corpo naquele ponto: onde os tijolos saíram, o corpo passa; os pilares e o resto da parede seguram. Vale também para a parte da parede que se soltou e ficou em pé como peça (`owns` diz quais objetos do mundo ela responde). A sala de teste usa isso para o jogador: a parede de alvo deixou de ser um muro que fecha a arena de ponta a ponta (só os lados dela continuam fechados) e não é mais medida pela caixa inteira quando o seu `follow` responde por ela.

### Patch Changes

- Updated dependencies [5984ae4]
- Updated dependencies [779f9f4]
  - @adatechnology/game-destruction@0.24.0
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-destruction-three@0.24.0
  - @adatechnology/game-terrain@0.7.4
  - @adatechnology/game-audio@0.13.5
  - @adatechnology/game-fluids@0.6.3
  - @adatechnology/game-fluids-three@0.4.22
  - @adatechnology/game-player@0.6.3
  - @adatechnology/game-runtime@0.2.12
  - @adatechnology/game-terrain-three@0.5.8
  - @adatechnology/game-vfx-three@0.9.1
  - @adatechnology/game-weapons@0.11.2

## 0.33.3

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
  - @adatechnology/game-destruction@0.23.2
  - @adatechnology/game-destruction-three@0.23.2
  - @adatechnology/game-fluids@0.6.2
  - @adatechnology/game-fluids-three@0.4.21
  - @adatechnology/game-player@0.6.2
  - @adatechnology/game-runtime@0.2.11
  - @adatechnology/game-terrain@0.7.3
  - @adatechnology/game-terrain-three@0.5.7
  - @adatechnology/game-weapons@0.11.1

## 0.33.2

### Patch Changes

- 6686e67: A launched round (rocket, 40 mm grenade) always goes off where it lands, on any ground, wall or object, however close: an impact before the arming
  distance detonates by default (`rules.explosives.unarmedImpact: 'detonate'`; `'dud'` keeps the real safety of the fuze). Two safety fuzes: a launched
  round that comes to rest goes off (`restSpeed`), and one that hits nothing self-destructs (`selfDestructSeconds`, 20 s). `sweepGround` reads the ground
  along the whole step, so a fast round cannot cross a heap, a kerb or a crater rim between two frames. The ground of the destruction world answers rays
  with its surface as it is now (`surfaceRay`), so a round fired into a crater goes off on its floor instead of in the air over the old flat level.
- Updated dependencies [6686e67]
  - @adatechnology/game-weapons@0.11.0
  - @adatechnology/game-terrain@0.7.2

## 0.33.1

### Patch Changes

- Updated dependencies [71c2c92]
- Updated dependencies [b7e0d7c]
- Updated dependencies [cb9cc2e]
- Updated dependencies [abaa78d]
- Updated dependencies [76e5d44]
- Updated dependencies [8585829]
- Updated dependencies [4e2d44b]
  - @adatechnology/game-destruction@0.23.0
  - @adatechnology/game-destruction-three@0.23.0
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-terrain@0.7.1
  - @adatechnology/game-audio@0.13.3
  - @adatechnology/game-fluids@0.6.1
  - @adatechnology/game-fluids-three@0.4.20
  - @adatechnology/game-player@0.6.1
  - @adatechnology/game-runtime@0.2.10
  - @adatechnology/game-terrain-three@0.5.6
  - @adatechnology/game-vfx-three@0.8.1
  - @adatechnology/game-weapons@0.10.2

## 0.33.0

### Minor Changes

- 82f44ab: Uma cratera embaixo de uma casa tira o apoio da fundação: `GroundLoss` e o evento `subside` no contrato, `onGroundLoss` e `voidUnder` no terreno (cratera, laje que cede, areia que escorre), `world.groundLoss` na destruição (recalque com trinca da alvenaria pela distorção angular, baldrame que vence o vazio por flexão, peça que perde o apoio e cai pelo caminho de carga) e a sala ligando o terreno ao mundo.
- 99183cb: Pushing, as in the real world. A pushed piece that meets a loose one shoves it along when the legs beat the frictions of the whole row (`canPush`, `pushSpeedFor` and `pushAccelerationFor` take a row; `FurniturePush.setLoad`), and locks when they do not. Dragging scratches the floor by its material (`dragMarks` in `FurniturePushRules`, `dragMarkFor`): wood and tile scratch, concrete scuffs, dirt and sand furrow, carpet and grass keep no mark; the scratch is a persistent `scrape` mark of `game-vfx` (`VfxWorld.scrape`, at most `SCRAPE_LIMIT`, the oldest leaving first), drawn instanced by `game-vfx-three`. Civilians walk round a piece of furniture along its face instead of shoving it (`crowd.movableAt`, `bodyRadius`), and `flee` starts its own stuck count. A liquid spilled on a table top goes with the pushed table (`FluidWorld.moveSurface`). `world.sweepBox` ignores a list of objects.
- 1dea1ac: Pushing furniture with what rests on it, and being shoved by a horde. The push now speeds up as a person does (`accel` in `FurniturePushRules`: the force left over the friction over the mass, at most 1.5 m/s², braking at 3 m/s²), so a cup on a pushed table rides along, and a sudden stop (the piece hits something, or the player lets go) throws what rests on it forward with the speed it had (`slipsOnTop`, `frictionFor`, `pushAccelerationFor`; each step reports `velocity`, `acceleration` and `stoppedFrom`). The agents of a crowd stop at the faces of the host's movable furniture (`crowd.setMovables`), lean their force on it with the arms out and the body forward (`numbers.shoveForce`, the look's `shoveLean`), and their forces add up (`crowd.shoves`); the host moves the piece at the speed that force gives it (`ModuleHost.movables` and `ModuleHost.shove`). The test room's table is pushable, carries what rests on its top and adds its mass to the push; a module's bodies shove what the player can push, a piece too heavy for one of them moves for three, and a shoved piece stops at the player. The crowd bench has a `furniture_shove` scene.
- 86b6253: Cans and bottles roll and knock each other. A round piece's moment of inertia about its axis is I = k m r^2 from where its mass is (hollow walls of known thickness a thin
  shell, k 1; the contents a solid, k 1/2; an empty hollow thing all shell; or `makePiece(id, { inertia })`), so a full can rolls down a slope at g (sin t - C_rr cos t) / 1.53
  and an empty one at / 2, with the rolling resistance of the softer surface by material (steel 0.002, wood 0.01, concrete 0.012, carpet 0.08). A round piece touches by the
  lowest point of each ring of its profile: a straight can rolls straight, a tapered bottle rounds its narrow end. Pieces with a round one among them meet by their shapes
  (capsules, and the boxes of the other's parts as drawn) and trade an impulse with the restitution of their materials (rubber 0.8, glass 0.7, steel 0.6, wood and plastic 0.5,
  concrete 0.4, fabric and paper 0.2), momentum kept; walls and fixed furniture bounce them by the same table. Every piece of several meshes is met by its parts from the moment it
  is made a piece (a board rests on a bench's slats, a can rolls under a table between its legs); what leans on another piece's part is not pushed off it, and a piece moving by
  the foot of another does not wake it unless that one rests on it. Candidates by sweep and prune, surfaces under a point by a grid: fifty cans rolling cost about 1.4 ms per
  frame on a loaded machine. In the test room a light piece at the feet is kicked by the walk as two bodies colliding (shoe on it, e 0.5) through its centre of mass, and one
  lower than a step is not leaned on and does not stop the player.

### Patch Changes

- f118694: A rocket or 40 mm grenade that hits before its arming distance (a dud) no longer vanishes where it hits: it stops on what it hit, falls back off it and lies there for 20 s, inert.
- 65147e9: Friction by material and round things that roll. A piece takes the Coulomb friction of the material it stands on (its lowest part): wood 0.4/0.3, steel 0.6/0.4,
  glass 0.4/0.35, ceramic 0.5/0.4, rubber 1.0/0.8, concrete 0.7/0.6, plastic and paper 0.4/0.3, fabric and foam 0.6/0.5 (`friction.ts`, with the sources), mixed between
  two surfaces by geometric mean: on a 25 degree wooden top a wooden box slides and a steel one holds. A piece whose drawing is round about one axis (a can, a bottle, a plate on
  its edge) or all three (a ball) is `round`: lying, it touches by the lowest point of each rim across the surface under it, rolls (v = w r) and is held back by rolling
  resistance (0.015) instead of the grip that stops a box from turning; standing, its rims hold it. What lands on a piece of several parts lands on the parts (a shelf's
  boards), not on the box around them, and a piece that loses parts to a split touches the ground by what is left. The test room's tests change where the old grip hid
  the physics: the bucket thrown by a blast rolls low, under a steel sheet's 60 cm of clearance, so it is stopped by a brick column; a walk shoves the 28 kg sofa a few cm.
- e201384: The room preloads every sound of its destruction style on the first input, not only the blows: the first pane broken plays `glass_shatter` instead of staying silent while it loads.
- Updated dependencies [722990b]
- Updated dependencies [82f44ab]
- Updated dependencies [99183cb]
- Updated dependencies [1dea1ac]
- Updated dependencies [65147e9]
- Updated dependencies [86b6253]
  - @adatechnology/game-audio@0.13.2
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-terrain@0.7.0
  - @adatechnology/game-destruction@0.22.0
  - @adatechnology/game-player@0.6.0
  - @adatechnology/game-fluids@0.6.0
  - @adatechnology/game-vfx@0.11.0
  - @adatechnology/game-vfx-three@0.8.0
  - @adatechnology/game-destruction-three@0.22.0
  - @adatechnology/game-fluids-three@0.4.19
  - @adatechnology/game-runtime@0.2.9
  - @adatechnology/game-terrain-three@0.5.5
  - @adatechnology/game-weapons@0.10.1

## 0.32.1

### Patch Changes

- Updated dependencies [304dcc8]
  - @adatechnology/game-audio@0.13.0
  - @adatechnology/game-destruction-three@0.21.0

## 0.32.0

### Minor Changes

- 4e8b8b8: Recorded sounds for the grenade launcher and the rocket: 33 CC0 takes from Freesound, credited in `assets/sfx/CREDITOS.md`. `launcher_40mm` (the 40 mm thunk of the M79, M32 and M203) and `rocket_launch` (an RPG-7 firing, three shots cut from one field recording, and more) are played by `WeaponAudio.launch`; the break-open reload (`barrels_open` and `barrels_close`, the hinged barrels of the M79 and of the break-action shotguns, which share the cue; `breech_open`, `grenade_load` and `breech_close`, the breech of a rocket launcher) and the rocket loading (`rocket_load`, `rocket_seat`) are the cues of the reload clips, whose hits are measured in `reload-sample-hits.json`; `explosion_rocket` is the blast of the rocket family; `rocket_motor_loop` is the motor of a rocket in flight, which the test room plays as one loop that follows the rockets in the air (`ROCKET_MOTOR`) and stops when the last one has burst. The recipes of the same ids stay as the fallback while a file decodes (the motor has a new one, `ROCKET_MOTOR_LOOP`).

### Patch Changes

- Updated dependencies [4e8b8b8]
  - @adatechnology/game-audio@0.12.0
  - @adatechnology/game-destruction-three@0.20.0

## 0.31.0

### Minor Changes

- 89f1d9d: Sound occlusion: `createAudioEngine({ occlusion: { query } })` asks the host what lies between a sound and the ears (material and thickness, or a loss in dB), adds the transmission loss of the hits (`TRANSMISSION_LOSS`, a table of real values a game patches: 12 cm brick about 42 dB, concrete 48, drywall 33, wooden door 22, glass 27, open doorway 0, the mass law for other thicknesses) up to a configurable cap so a sound that gets around an edge never drops to silence, and plays each positioned voice through its own gain and lowpass (highs lose more). Voices are re-queried as the listener moves, at a limited rate and within a per-update budget, only while audible, and the gain and cutoff glide with `setTargetAtTime`. `occludedVoices()` reports the numbers. The old `(point) => 0..1` callback still works. The test room hands its engine a query that crosses its destruction world (`createWorldOcclusion`): the part's material, and its thickness from the way in and the way out.

### Patch Changes

- Updated dependencies [89f1d9d]
  - @adatechnology/game-audio@0.11.0
  - @adatechnology/game-destruction-three@0.19.1

## 0.30.2

### Patch Changes

- Updated dependencies [baaa7d4]
- Updated dependencies [694cad8]
  - @adatechnology/game-audio@0.10.0
  - @adatechnology/game-destruction-three@0.19.0
  - @adatechnology/game-weapons@0.10.0

## 0.30.1

### Patch Changes

- Updated dependencies [67edc92]
  - @adatechnology/game-destruction@0.21.0
  - @adatechnology/game-destruction-three@0.18.2

## 0.30.0

### Minor Changes

- c4b8218: The photo of the real weapon is now a small thumbnail in the bottom-left corner of the weapons room, opening large (with author, licence and the Wikimedia link) on a click, instead of a big card on the bench panel. `ModuleHost.cornerImage` (contracts) and the room's corner image with lightbox (test-room) are generic; the weapons module shows the photo only with the new `referencePhotos` option (default off, so the general test room shows none). The showcase no longer sends a bench sheet.

### Patch Changes

- Updated dependencies [3d53e28]
- Updated dependencies [c4b8218]
- Updated dependencies [a6a6a8f]
- Updated dependencies [49272b6]
- Updated dependencies [5ce9f7b]
- Updated dependencies [fa57abb]
  - @adatechnology/game-terrain@0.6.0
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-destruction@0.20.0
  - @adatechnology/game-audio@0.9.4
  - @adatechnology/game-terrain-three@0.5.4
  - @adatechnology/game-destruction-three@0.18.1
  - @adatechnology/game-fluids@0.5.5
  - @adatechnology/game-fluids-three@0.4.18
  - @adatechnology/game-player@0.5.8
  - @adatechnology/game-runtime@0.2.8
  - @adatechnology/game-vfx-three@0.7.6
  - @adatechnology/game-weapons@0.9.2

## 0.29.1

### Patch Changes

- 41760ac: Broken objects: nothing floats, nothing invisible collides. After each break the renderer checks what is left of the object on the next update (`onBrokenChecked`)
  and lets go at once what stood on something and lost it; whatever is not a structure loses its footing by the same rule as furniture. What lay asleep on a piece
  wakes in the same update that piece starts to move. `shownBoxes(objectId, partId?)` gives the world boxes of what is still drawn. The test room measures the player
  against those boxes (a broken leg leaves no collider), logs a `broken_floating` failure when the check had to let something go, and looks for what a thrown body
  hit from the hip to the shoulder. The floor plan's golden hashes of the two house destruction scenes change: debris asleep on pieces that move now wakes.
- Updated dependencies [a3b0fd7]
- Updated dependencies [41760ac]
- Updated dependencies [e8cae79]
- Updated dependencies [3894641]
- Updated dependencies [148cbbb]
- Updated dependencies [8976efa]
- Updated dependencies [b1f747f]
  - @adatechnology/game-destruction@0.19.0
  - @adatechnology/game-destruction-three@0.18.0
  - @adatechnology/game-vfx-three@0.7.5
  - @adatechnology/game-vfx@0.10.1
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-terrain@0.5.2
  - @adatechnology/game-audio@0.9.3
  - @adatechnology/game-fluids@0.5.4
  - @adatechnology/game-fluids-three@0.4.17
  - @adatechnology/game-player@0.5.7
  - @adatechnology/game-runtime@0.2.7
  - @adatechnology/game-terrain-three@0.5.3
  - @adatechnology/game-weapons@0.9.1

## 0.29.0

### Minor Changes

- 624ee79: A weapon in each hand, finished. The magazine change frees a hand as a person does: the other weapon is tucked in the belt (`rules.dualWield.stowSeconds`, 0.45 s), the free hand goes to the magazine well of the weapon being reloaded and back, the weapon is drawn again, then the same the other way round; neither weapon fires meanwhile. The contracts gain `HostTool.stowed`, the `stow` host event and `HandTargets.fingersL` (the left hand's index finger, as `fingers` is the right's); the first-person arms and the player's body curl each index finger by it (the body's right index now follows `fingers` too). Q (fire mode) and B (safety) act on the weapon of the hand that fired last, and X clears the stuck weapon (the last-fired one first).
- b6677b5: A weapon in each hand. `rules.dualWield` of the arsenal says which weapons go one in each hand (the pistols and revolvers by category, the Mini Uzi, Uzi, MAC-10, vz. 61, MP7 and the knives, machete and hatchet by id; a game changes the lists) and how much worse each one shoots then (`spread` 1.8x, `recoil` 1.35x); `canDualWield(arsenal, id)` answers it, and `setStance({ dualWield: true })` applies it and keeps the weapon from aiming. The contracts gain `ToolHand`, `HostTool.offHand` (the left hand's tool, with its own rounds and reload), `hand` on the tool events, a `MuzzleSource` and a `holdFrame` asked by hand. The weapon module draws the left hand's weapon out to the left, the left hand on the mirror of its grip, in both views (`VIEW_HOLD.dual`, `BODY_HOLD.dualGrip`, `oneHandHold`; a stock is folded while held in one hand), and lends each hand's muzzle, so each shot's flash and tracer leave its own gun. The test room: Shift+click in the weapon picker puts two of an eligible weapon in the hands (a second Shift+click changes the left one, a plain click goes back to one); the left mouse button fires the right hand, the right button the left hand (no aiming with two); R reloads the right one, then the left one; `room.setOffTool`, `room.offTool`, `room.useOff` and `room.reload`.
- d3f6983: `assets/weapon-references.json`: a photo of the real weapon for each weapon of the arsenal, to compare each model with (123 of 141). Each one is a free Wikimedia Commons file (the image stays on the Commons servers) with its author, licence and page. A file a person checked is pinned (`pinned`, the G36C is not the G36); a weapon with no free photo of its exact model is listed in `missing` instead of borrowing another's. The weapon-thumbnails tool writes it (`node dist/cli.js references`).

  The weapons area gets a showcase: the `showcase_weapon` control puts any weapon with a model on a pedestal (the buffet of the furniture catalogue) behind the counters, turning slowly (`showcase_spin`), takes the camera close to it (`showcase_look`) and shows the photo of the real one with its author and licence, so the model can be compared with it.

  `BenchSheet.image` (game-contracts): a picture of the real thing a sheet is about, with its credit and page; the test room shows it over the scene, top centre, linked to its page.

- 5170e39: First lot, part C: the M32 multiple grenade launcher (Milkor MGL), the M18 smoke grenade, the Semtex charge, the KA-BAR, the katana and brass knuckles.

  - game-weapons: the `m32_mgl` launcher (six 40x46 mm grenades, 778 mm with the stock out and 565 mm folded, 5.3 kg, 75 m/s; launcher family `revolver`); the `smoke_grenade` explosive (`kind: 'smoke'`, no blast, fuse 1.0 to 2.3 s, coloured smoke for 50 to 90 s, new `ExplosiveDef.smoke` carried by the `Detonation`); the `semtex` explosive (500 g, 0.83 kg TNT, remote or about 30 s fuse); the melee weapons `kabar`, `katana` (two-hand) and `brass_knuckles` (harder punch over a smaller contact area than `fists`). Generated data comes from `tools/weapons-catalog` (`multiLaunchers`, `radii`).
  - game-weapons-three: a model of its own for each (`mgl` builder with the swing-out cylinder, front grip, collimator sight and folding stock; new `cylinder` model family that reloads and cycles like a revolver and is held as a long gun, with the support hand on `parts.foreGrip`; `buildHandheldModel` for the melee weapons, with a `support` mark for the second hand; the M18 and Semtex builders next to the other explosives).
  - game-test-room: a burning smoke canister lets out puffs of its colour through the effects world until its filling is spent and tells the host of no explosion; brass knuckles punch with the fists clip and the one-hand punch rule.
  - game-vfx: `semtex` blasts like the C4 (alias).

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
  - @adatechnology/game-destruction@0.18.2
  - @adatechnology/game-audio@0.9.2
  - @adatechnology/game-destruction-three@0.17.3
  - @adatechnology/game-fluids@0.5.3
  - @adatechnology/game-fluids-three@0.4.16
  - @adatechnology/game-player@0.5.6
  - @adatechnology/game-runtime@0.2.6
  - @adatechnology/game-terrain@0.5.1
  - @adatechnology/game-terrain-three@0.5.2
  - @adatechnology/game-vfx-three@0.7.4

## 0.28.2

### Patch Changes

- 018c556: `terrain.bear(loads)`: weight standing still on bare bars bends them, weights over the same hole add up, and a slab over a void gives way under what its bars cannot hold. The test room hands it the player and every resting piece.
- Updated dependencies [018c556]
  - @adatechnology/game-terrain@0.5.0
  - @adatechnology/game-terrain-three@0.5.1

## 0.28.1

### Patch Changes

- 45fd34d: Bare rock (`bedrock`) as a ground of its own, with a lot in the test room; the HUD names every ground profile. `cratersAt` of the effects: on rock, asphalt or a slab a blast leaves only soot, not a dirt crater.
- Updated dependencies [45fd34d]
  - @adatechnology/game-terrain@0.4.0
  - @adatechnology/game-terrain-three@0.5.0
  - @adatechnology/game-vfx@0.9.0
  - @adatechnology/game-destruction-three@0.17.2
  - @adatechnology/game-fluids-three@0.4.15
  - @adatechnology/game-vfx-three@0.7.3

## 0.28.0

### Minor Changes

- 49b8d77: The first-person viewmodel, as shooters draw the weapon in the hands. `FIRST_PERSON_LAYER` and `ModuleHost.setViewmodelFov` (game-contracts) give a host a layer it draws over the world with the depth cleared and the lens of the tool. The test room draws it (its world camera leaves the layer out), takes first-person arms of its own (`firstPersonArms`: `createFirstPersonArms` of game-characters-three fits it) whose hands go to the tool's grips, and hides the body's arms from the eye (`setView(mode, camera, { arms: true })`). The weapons module puts the gun in the hands on the layer: held at the hip by kind (`VIEW_HOLD`: long gun, handgun, launcher, a tool in one hand carried point up), drawn through a lens per kind, brought to the eye by the right button (the sights on the line of the eye), with the sway behind the turn of the view and the bob of the step (`VIEW_MOTION`); the flash, the smoke, the casings and the tracer leave the muzzle as drawn (`toWorldLens`). The kick of a shot now comes back: 70 % of each kick returns within about a quarter of a second (`recoilReturn` of the room's player). Third person is unchanged: the body shoulders the gun.

### Patch Changes

- a92327a: The muzzle flash and the tracer leave the tip of the barrel as the screen shows it, in both views, at the hip and aimed, a shot or a burst. The flash was played on the clip's event, before the frame posed the gun with its kick, and the tracer stayed where the round left while the kick moved the gun away (13 to 70 px on screen, more in a burst). The flash is now played once the clips have posed the gun (`FxWorld.afterPose`), and a tracer from a muzzle a module draws keeps its start on that muzzle while it lives. `muzzle-screen.test.ts` measures every firearm with a model and fails past 6 px.
- Updated dependencies [6c569dd]
- Updated dependencies [49b8d77]
  - @adatechnology/game-weapons@0.8.0
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-destruction@0.18.1
  - @adatechnology/game-audio@0.9.1
  - @adatechnology/game-destruction-three@0.17.1
  - @adatechnology/game-fluids@0.5.2
  - @adatechnology/game-fluids-three@0.4.14
  - @adatechnology/game-player@0.5.5
  - @adatechnology/game-runtime@0.2.5
  - @adatechnology/game-terrain@0.3.2
  - @adatechnology/game-terrain-three@0.4.2
  - @adatechnology/game-vfx-three@0.7.2

## 0.27.0

### Minor Changes

- 9a44330: Synthesized sounds measured from the recordings. `@adatechnology/game-audio/fitted` holds the fitted copy of every recorded sound but the vehicles (band gain curves and ringing partials per take, measured by `tools/sfx-sources/fit.mjs`), and `registerFittedSounds(engine)` puts them in place of the older hand-made recipes of the same ids, so a door, a shot or a footstep stays close to its recording where the files are missing or still loading. The test room registers them; the weapons play the fitted shot, reload step and case under the recorded id (`played.kind === 'fitted'`) instead of the synthesized layers until the files load.

  The kit ships its default recorded sounds again: the 1050 CC0 and CC-BY takes in `@adatechnology/game-audio/assets/sfx/<categoria>/` (credits in `CREDITOS.md`), and `pointSamples(engine, files, { baseUrl })` lets a game play its own files for any id (the id keeps the kit's numbers) without touching the kit. Git takes only the manifest's CC0 and CC-BY files there.

### Patch Changes

- 2933abd: `impactSoundIds()` lists every sound a blow, ricochet or break on a material plays; the test room preloads them on the first key or click, so the first ricochet off a wall plays the recording instead of the synthesized recipe.
- Updated dependencies [dbc0ef3]
- Updated dependencies [2933abd]
- Updated dependencies [9a44330]
- Updated dependencies [c8b0e40]
  - @adatechnology/game-destruction@0.18.0
  - @adatechnology/game-destruction-three@0.17.0
  - @adatechnology/game-audio@0.9.0
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-terrain@0.3.1
  - @adatechnology/game-fluids@0.5.1
  - @adatechnology/game-fluids-three@0.4.13
  - @adatechnology/game-player@0.5.4
  - @adatechnology/game-runtime@0.2.4
  - @adatechnology/game-terrain-three@0.4.1
  - @adatechnology/game-vfx-three@0.7.1
  - @adatechnology/game-weapons@0.7.1

## 0.26.0

### Minor Changes

- 8c11843: The first shot or blast on a wall no longer builds shader programs in play. `wallPiece` gives `warmUpProbes(THREE)`: the wall drawn with one brick shot out of it (the breach's shell and its bare bricks, instanced, lit and in the shadows), for a host to draw once at load; its `dispose` frees geometries and textures and leaves the materials to the host's warmup, which keeps the programs alive. A room's `SceneryObject` takes `warmUpProbes`, and the room draws them with its other probes; the test room passes the target wall's.
- d9f3302: The shot leaves the muzzle of the weapon drawn in the hands. `ModuleHost.setMuzzleSource` (with `MuzzlePose` and `MuzzleSource`) lends the host the muzzle of the tool the module draws: the weapons module gives the `muzzle` mark of the gallery model (or the front end of the generic prop, where a flame or an extinguisher's foam also leaves), and the test room starts the tracers there and, when the module draws its own muzzle flash, draws none of its own. Before, the room flashed and drew its tracers from a fixed point ahead of the eye, away from the weapon, while the module flashed at the real muzzle.
- e507329: The weapon picker. `weaponMenu(arsenal)` lists the whole arsenal by group (firearms, melee weapons, explosives, tools) and category, sorted by name and with each brand weapon's maker; `genericWeapons` and `realLoadout` name the generic guns (the `9 mm service pistol`) and the real weapon that stands for each. The test room opens the picker with the key left of 1 (or its Armas button): a click equips the weapon and adds it to the hotbar, a search finds a weapon by name or maker in every group, and the default hotbar holds the real weapons instead of the generic guns.

  The explosives of the weapons gallery are ported (`buildExplosiveModel`: the M67, the molotov, the pipe bomb, the dynamite, the C4, the Claymore and the flashbang), so the throwables are drawn with their own model in the hands, on the counters and in flight (`projectileModel`) instead of the box of the generic prop. The M79 gets the gallery's model with a break action that folds down to load one grenade, a grenade launcher no longer fires a rocket's backblast, the claw hammer takes the item model of the hammer, and the pt-BR names of the weapons that showed in English are translated.

- 78e76b0: More grounds to stand on, each with its own answer to a blow: mud, gravel, dry clay, snow, cobblestones, concrete pavers and shallow water. The room's default page lays a lot of every ground with its sign. Fixes the player standing twice as deep in a hole and twice as high on a heap.

### Patch Changes

- 63adb4c: The hand foley of the test room plays the recorded takes: `KIT_SAMPLE_ALIASES` points `door_wood_close` and `door_wood_slam` at the wooden door shut and slam files and the item pickups (metal, plastic, glass, wood, fabric) at the pickup files, and the room preloads those ids (`HAND_RECORDED_IDS`) on the first key or click. Taking an item now plays one sound, the item's class: the second `grab_*` sound that played with it at the same moment is gone.
- 9e84e19: The gun in the first-person view is held at the hip instead of shouldered beside the eye. The view's own pose (`VIEW_HOLD`, used when the host says the view is the player's eye: `firstPerson`, which the weapons area reads from `ModuleHost.player().cameraMode`) puts the grip low and right where the right hand reaches, a handgun's higher and nearer the middle and a rocket launcher's on the shoulder, with the barrel parallel to the aim, so the sights stay below the crosshair and the muzzle points at it. The body still shoulders the gun in third person. The test room reports its real camera mode to the modules (it always said `first`).
- 78f764d: A body thrown into something finds what stopped it: the slam's ray reaches the far side of the footprint just ahead (a steel sheet on its stand stopped the body 0.6 m from the panel, past the fixed 0.65 m reach by one walk step) and, when it misses at the shoulder or the hip, sweeps the footprint's height (the panel floats above the hip once the blast has taken its posts). Before, whether the slam named the wall depended on how much of the blast's destruction the frame budget had applied when the body arrived, so it changed with the machine and the Node version.
- 296efd7: What lay on a support that is gone falls. A sleeping piece looks under it again, a few each update in turn, and wakes when none of its lowest points has the ground,
  a piece or a fixed top under it (the cans on a table whose legs broke, a book on a shelf that fell over); a fragment asleep over a ground that dropped does the same.
  Furniture that lost the parts it stood on is loose: with every leg broken the top comes down, with the legs of one end gone it goes over, and a piece that lost a part
  is the box of what is left of it. In the test room, a module's counter that became a piece no longer holds things up where it stood.
- Updated dependencies [fb985db]
- Updated dependencies [6c3877d]
- Updated dependencies [d9f3302]
- Updated dependencies [5a66d40]
- Updated dependencies [e0aaf22]
- Updated dependencies [61a4a79]
- Updated dependencies [54a1bcb]
- Updated dependencies [e587c5d]
- Updated dependencies [63adb4c]
- Updated dependencies [1495684]
- Updated dependencies [02b8ea2]
- Updated dependencies [0e1bb14]
- Updated dependencies [bf407ec]
- Updated dependencies [e59b4d4]
- Updated dependencies [e507329]
- Updated dependencies [296efd7]
- Updated dependencies [78e76b0]
- Updated dependencies [33c09f1]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-destruction@0.17.0
  - @adatechnology/game-destruction-three@0.16.0
  - @adatechnology/game-terrain@0.3.0
  - @adatechnology/game-vfx@0.8.0
  - @adatechnology/game-vfx-three@0.7.0
  - @adatechnology/game-weapons@0.7.0
  - @adatechnology/game-audio@0.8.0
  - @adatechnology/game-terrain-three@0.4.0
  - @adatechnology/game-fluids@0.5.0
  - @adatechnology/game-fluids-three@0.4.12
  - @adatechnology/game-player@0.5.3
  - @adatechnology/game-runtime@0.2.3

## 0.25.2

### Patch Changes

- Updated dependencies [2aae2ac]
  - @adatechnology/game-audio@0.7.0
  - @adatechnology/game-destruction-three@0.15.4

## 0.25.1

### Patch Changes

- 157b90d: The warmup draws each effect alone: `EffectWarmup.root` names the subtree the effect draws under, and for its frames every other drawable of the scene is hidden (lights, and whatever holds one, stay, so the program keys are the game's). `VfxRenderer.root` is the group every effect draws under; the test room passes it for the nine blasts it warms. The room was drawn in full 27 times per warmup only to warm the blasts: the second warmup of the room's load went from 62 s to 17 s with software GL, and the page opens in 71 s instead of 113 s.
- Updated dependencies [157b90d]
  - @adatechnology/game-render-three@0.2.0
  - @adatechnology/game-vfx-three@0.6.0
  - @adatechnology/game-destruction-three@0.15.3
  - @adatechnology/game-fluids-three@0.4.11

## 0.25.0

### Minor Changes

- 8f07024: A blast pushes a body by its blast wave, not by a game coupling. `blast-impulse` reads the impulse of the wave (Kinney and Graham's side-on impulse, reflected on the body) from the charge in kg of TNT and the distance. `knockOf` takes the body's area and mass, so a hand grenade at 3 m moves a person a few tenths of a metre per second and a big charge close throws them. A body inside the lethal radius that the blast reaches falls where it stands, wounded, and lies longer. Cover that stops half the blast stops the fragments too. A body in reach is stunned, and the player's view sways while stunned.

  Each explosive of the arsenal gives its charge (`ExplosiveDef.tnt`: M67 0.24 kg, C4 0.76 kg, P13 1.5 kg, and so on). The charge travels on the detonation, the `explodes` spec, the destruction `explode` event and the host `explosion` event (`tnt`, `lethalRadius`). A blast without a charge takes one from its energy at the arsenal's scale. The horde keeps its own shove.

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-weapons@0.6.0
  - @adatechnology/game-destruction@0.16.0
  - @adatechnology/game-audio@0.6.1
  - @adatechnology/game-destruction-three@0.15.2
  - @adatechnology/game-fluids@0.4.4
  - @adatechnology/game-fluids-three@0.4.10
  - @adatechnology/game-player@0.5.2
  - @adatechnology/game-runtime@0.2.2
  - @adatechnology/game-terrain@0.2.3
  - @adatechnology/game-terrain-three@0.3.2
  - @adatechnology/game-vfx-three@0.5.2

## 0.24.0

### Minor Changes

- 6b44b4e: Sons do dono fora do git: `loadUserSamples` registra os arquivos convertidos por `sfx:user` (em `.sfx-local/`, a partir de `user-sounds/picks.json`). Onde o SDK não tem gravação toca o do dono; onde tem, o SDK toca primeiro e o do dono fica de reserva (e em `user:<id>`). O painel de som mostra a fonte do que tocou (SDK, seu som, sintetizado) e ganha "Tocar o seu"; o catálogo ganha os usos novos (rajada .45, sacar, supressor, granada quicando, C4, passos em azulejo/grade/água/duto, escada, nadar, zumbis, helicóptero).

### Patch Changes

- Updated dependencies [6b44b4e]
  - @adatechnology/game-audio@0.6.0
  - @adatechnology/game-destruction-three@0.15.1

## 0.23.0

### Minor Changes

- The body falls the way the blast pushed it: on its back when it faced the blast, face down when the blast was behind it (`AvatarUpdate.fallForward`, `RoomAvatarState.fallForward`, `player.knockedForward`; `toRoomAvatar` passes it on). The first-person view lying face down looks at the ground; on the back, at the sky.

### Patch Changes

- e522e32: Fire sounds by fuel: wood, fabric, plastic/rubber, a gas jet and a pool of fuel each play their own roar (`FIRE_FUEL_OF`, `FIRE_LOOP_OF`, `FIRE_CRACKLE_OF`, recorded loops with synthesized fallbacks); a gas jet and a fuel pool do not crackle. The renderer sends the burning material, a venting vessel burns as gas until it bursts, and `DestructionSound.reset()` puts every fire sound out. The test room gives a molotov's pool and a burning fuel stain the liquid fire sound and resets the fires on clear.
- Updated dependencies [e522e32]
  - @adatechnology/game-destruction-three@0.15.0

## 0.22.0

### Minor Changes

- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.
- ebb9479: Foley of the hand. `game-audio` ships `FOLEY_BANK`: doors (wooden, metal, locked rattle, slam), fridge, microwave, drawers, item pickup by material, throw, can and bottle opening, gulps, chewing and first aid, under the ids of the sound list so a recorded take under the same id replaces the synthesised one. Each recipe draws pitch, timing and level from ranges (no two plays alike) and uses `FOLEY_FALLOFF`, which falls off faster and loses its highs with distance. `LEAF_FOLEY_SETS` groups the leaf sounds by kind (`fridge`, `microwave`, `drawer`, `wood_door`, `metal_door`).

  `TestableItem.sounds` (`ItemSounds`) lets an item name its leaf sound set per part, its pickup class, its opening sound and the sound of each use. The household fridges and microwave declare theirs; a vehicle's leaves are left to the vehicle bank (`game-vehicles-three`).

  `createDestructionSound` registers the foley bank and plays a key without a rule that is the id of a registered sound. The test room plays a leaf's set (the item's, else a drawer for a slide, else a metal or wooden door by material; a heavy leaf slams), and now sounds when an item is picked up, thrown, opened (can tab or screw cap) and while it is drunk or eaten. The doors keys `leaf_latch`, `leaf_creak_*`, `leaf_shut_*` and `leaf_rattle` are no longer sent by the room's doors.

- 29782fc: Impact sounds by material and kind of blow. Every destruction event a hit emits carries `blow` (the hit's `DamageType`). The renderer sends `onSound` a
  `detail.keys` list, most specific first (`impact_<material>_<blow>`, `impact_<material>`, `impact_<family>_<blow>`, `impact_<family>`, and `break_*` for
  fractures), before the legacy family key. `impactFamily` gives ceramic, the ground (soil, sand, gravel, turf), plastic, wax and plants their own family.
  `IMPACT_SOUND_KEYS` and `IMPACT_SOUNDS` add a sound for a bullet, a blow and a blade on metal, wood, glass and masonry, and own sounds for thin metal, MDF,
  ceramic, plaster, the ground, plastic, rubber, wax, soft things, paper and plants. The test room passes the keys through, and
  `examples/test-room/sound-audit-impacts.mjs` measures what each material plays for each blow in the real room.
- 4145cc9: Vehicle sounds that follow what the vehicle does. `game-audio`: a loop can carry a `falloff` and `pan`, and `set` takes a `position` (level and side from the listener, duller far away) and a `cutoff` (the first filter); the sink passes `params.cutoff` and the position through. `game-vehicles-three`: `VEHICLE_SOUND_BANK` and `createVehicleSound` — the engine as loops crossfaded by RPM at the firing frequency (car, truck, bike profiles), louder and brighter under load, an RPM guessed through gears for drivers without an engine model, the starter (catching with a flare, or failing), ignition off, tyres squealing on asphalt or hissing on dirt by slip, road noise by speed, crashes light / medium / heavy by speed, and car doors, trunk and hood. The vehicles area turns the key before the lane car pulls away. `game-test-room`: a leaf of an object tagged `vehicle` plays `vehicle_<door|trunk|hood>_<open|shut>`; `game-destruction-three` maps those to the car sounds, falling back to the old latch and metal shut when the vehicle bank is not loaded (`SoundKeyRule.fallback`).

### Patch Changes

- fb6d690: Explosions and fire sound like what happened. `createDestructionSound` plays the family of each explosion from its effect (grenade, big charge, fuel vessel, car, pipe bomb, rocket, flashbang, molotov; `BLAST_KIND_OF`, changeable by option), the far rumble past 60 m and the indoor tail when the blast was confined; fire has its ignition "whoomp" (at most two at once when many parts catch together), a gas leak while a punctured vessel vents, a lower roar and crackles at the burning points (`update(dt)`). The renderer sends the explosion's effect, radius and confinement with `explode` (`SoundDetail`). game-audio adds the `kit` mix (the art scene chain plus a soft limiter with a −1 dBFS ceiling), now the default: a blast with its debris no longer clips the output. The room passes the thrown explosive's id to the renderer and ticks the fire crackles.
  A car's fuel tank names its explosion (`car_fuel_tank`), so it sounds and looks like a car going up.
- 9a151ad: `urgent` on a play (`PlayOptions`, `SoundRequest`): the voice is built at once instead of in the deferred start queue. The body's sounds use it (footsteps, jump, landing, swing, hit): at a low frame rate the queue started the hit of a knife, an axe or a bat 60 to 500 ms late, or dropped it.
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
  - @adatechnology/game-destruction-three@0.14.0
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-destruction@0.15.0
  - @adatechnology/game-shapes-three@0.3.1
  - @adatechnology/game-player@0.5.1
  - @adatechnology/game-fluids@0.4.3
  - @adatechnology/game-fluids-three@0.4.9
  - @adatechnology/game-runtime@0.2.1
  - @adatechnology/game-terrain@0.2.2
  - @adatechnology/game-terrain-three@0.3.1
  - @adatechnology/game-vfx-three@0.5.1
  - @adatechnology/game-weapons@0.5.9

## 0.21.0

### Minor Changes

- 15046ce: Body sounds by action and by floor. `game-contracts` names them (`footstep_<surface>_<walk|run>` on 12 surfaces, `land_<surface>_<light|heavy>`, the swing and the hit of each blow, hurt, bite, grab, body fall) with `surfaceOfMaterial` and the `footfall` host event; `game-audio` answers every id with `BODY_FOLEY_BANK` (four takes each) and adds sound sets (`SoundBank.sets`: a take that never repeats, at ±4% of rate, through `retunePlan`) and `SoundRequest.delay`; `game-player` emits the ids (`sound.ids`, the team class stays in `sound.sound`), reads the floor (`world.surfaceAt`, `input.surface`) and steps on the host's footfalls (`input.footfall`); the player body says when a heel is down (`footfall()`); the test room sends the footfalls, plays the jump and the landing on the floor under the feet, the swing just before the contact and the hit with it.
- cbb20a2: The kit's deferred work can share one frame budget. `engine.deferredQueue()` (voices), `renderer.deferredQueue()` (destruction events and slices), `houseRenderer.deferredQueue()` (breach paint) and `createCreaseQueue()` with `VehicleDestructibleOptions.creaseQueue` (vehicle crease, one queue for every vehicle, round robin) give a `DeferredQueue` that `@adatechnology/game-runtime` runs inside its budget. Nothing changes without a budget: the queues keep draining by themselves and `deferredStart`, `eventBudgetMs`, `breachPaintBudgetMs` and `pump()` keep their meaning and defaults. The test room runs on the scheduler, registers the voice and destruction queues, lends `host.defer` and `onFrame(fn, { phase, order })`, and gains `frameBudgetMs` and `frameStats()`.
- d97cf9f: Firearm sounds: a layered gunshot per calibre family (crack, blast, body, action, room or field tail, far boom) with 4 takes that never repeat back to back, ±4 % pitch, stereo side from the shooter, the arrival delay of sound (d / 343 s), a close-to-far crossfade at 25–80 m (a rifle still carries at 800 m), occlusion, indoor vs outdoor tails and a suppressor that keeps a supersonic crack. Cases landing sound by floor (concrete, wood, metal, dirt) and case type (pistol, rifle, shotgun hull); a bullet passing by cracks (supersonic) or whizzes (subsonic). The game's single burst stays as `shotModel: 'game'`. `ModuleHost.surfaceAt` gives the floor material; the room fills it from the terrain. The weapons area logs each shot sound and each case, and has a "shot indoors" control.
- b97f318: Graphics settings for the player. New `@adatechnology/game-graphics` (presets Automático, Baixa, Média, Alta, Ultra; resolution scale, horde detail, shadows, view distance, FPS cap and counter; the automatic mode that moves only what is left on `auto` by the frame time; a 3 s calibration on the first load, kept per GPU; the choice in `localStorage`; the settings screen at `/screen`) and `@adatechnology/game-graphics-three` (pixel ratio, sun shadow and far plane on three.js, GPU name, whole-frame GPU timer). `startLoop` takes `minFrameMs` (a frame cap). `ModuleHost.graphics` (`HostGraphics`) lends the horde detail to modules; the crowd test module fixes its level budgets at that share or keeps `budget.adapt` under auto, and reports its `detailScale`. The test room takes `graphics: true | RoomGraphicsOptions`: a Gráficos button in place of the quality select, the calibration on its loading indicator, `room.graphics` and `room.graphicsScreen`.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 6247fbe: The room shows its memory and warns on screen when it leaks. The counters line adds geometries, textures and the JS heap (`geometries`, `textures`, `heap_mb` in `metrics()`). After each clear the room compares the GPU counts with the earlier clears of the same area: when they grew on each of the last four clears past the budget (40 geometries or 4 textures), a red banner stays under the tool, the log gets a `memory_leak` event and the counters line marks it, until a clear finds the memory back down. New `createMemoryWatch` and `RoomUi.alert`.

  The terrain area frees its strip labels (plane, material and canvas texture) when it closes, and a new lint rule (`kit/no-bare-remove`) fails a `removeFromParent()` in a function that frees nothing.
  The horde bench frees the walls of its scenes when a scene closes.

- 141f296: `TestRoom.use()` answers what the trigger said (`UseStatus`: `ok`, `drawing`, `cooldown`, `empty`...), so a script knows when a pull did nothing. `tool.phase` turns null in the frame that ends the draw, which is the trigger's frame too: a pull before the next frame answers `drawing` and throws nothing. The explosion budget (`examples/test-room/perf.mjs`) pulled there now and then on software GL, where a frame outlasts its 300 ms wait, and failed with "no blast after frag_grenade"; it now pulls again on the next frames until the trigger takes it.

### Patch Changes

- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [455522d]
- Updated dependencies [7b77aa7]
- Updated dependencies [41b9dd4]
- Updated dependencies [cbb20a2]
- Updated dependencies [6489939]
- Updated dependencies [3a46bd0]
- Updated dependencies [d97cf9f]
- Updated dependencies [05fbba9]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [6247fbe]
- Updated dependencies [fab813c]
- Updated dependencies [455522d]
- Updated dependencies [65ccb0c]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-audio@0.4.0
  - @adatechnology/game-player@0.5.0
  - @adatechnology/game-destruction@0.14.0
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-terrain@0.2.1
  - @adatechnology/game-render-three@0.1.0
  - @adatechnology/game-destruction-three@0.13.0
  - @adatechnology/game-runtime@0.2.0
  - @adatechnology/game-graphics@0.1.0
  - @adatechnology/game-graphics-three@0.1.0
  - @adatechnology/game-vfx-three@0.5.0
  - @adatechnology/game-terrain-three@0.3.0
  - @adatechnology/game-fluids-three@0.4.8
  - @adatechnology/game-vfx@0.7.0
  - @adatechnology/game-fluids@0.4.2
  - @adatechnology/game-weapons@0.5.8

## 0.20.0

### Minor Changes

- e413341: The inspector says what the floor under the aim is: the ground profile (Dirt, Concrete slab), the material exposed there and how deep it was dug (`terrainProfileName`, `InspectInfo.ground`).
  A floor laid anew (opening an area, a reset) is drawn whole in the same frame instead of showing holes to the sky until every chunk had its turn (`Terrain.dirtyChunkCount`).

### Patch Changes

- Updated dependencies [e413341]
- Updated dependencies [e413341]
- Updated dependencies [379e44f]
  - @adatechnology/game-terrain@0.2.0
  - @adatechnology/game-terrain-three@0.2.0
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-vfx@0.6.0
  - @adatechnology/game-vfx-three@0.4.0
  - @adatechnology/game-audio@0.3.6
  - @adatechnology/game-destruction@0.13.2
  - @adatechnology/game-destruction-three@0.12.1
  - @adatechnology/game-fluids@0.4.1
  - @adatechnology/game-fluids-three@0.4.7
  - @adatechnology/game-player@0.4.1
  - @adatechnology/game-weapons@0.5.7

## 0.19.1

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0

## 0.19.0

### Minor Changes

- 0c67a15: Cans open before they are eaten, and a holed or leaking can is no longer food.

  - `game-contracts`: `SealSpec` (what opens a closed container: `openWith` tools or `byHand`; `spoilsWhenBreached`), `sealOpener` and `sealBlock`, and `TestableItem.seal` (`ModuleItemSeal`, with `open` and `contents` to draw the item open and what is left in it). `ItemUseDef` keys take the `eat` action.
  - `game-items`: `ItemDef.seal`; `resolveUse` with `UseContext.seal` does not spend a sealed item that is still closed, holed through or leaking (`UseResult.blocked`).
  - `game-items-goods`: the `canned_food` kind opens with a can opener, a pocket knife or a knife; `canned_drink` and the sardines open by hand; both are spoiled by a hole or a leak. The kind's seal is on every item of the catalog.
  - `game-fluids`: the `eat` use (spoonfuls from an open tin); `drink(id, liters, { eaten })` takes the liquid packed with the food without the effects of drinking it.
  - `game-items-three`: `openItem` draws a model open (`data/opening.json`): the cut lid of a tin bent up with the food inside the rim, the peeled lid of the sardines, the mouth of a drink can; `setOpeningContents` empties it as it is eaten. The items area gives the tins `seal` and the `eat` use.
  - `game-test-room`: a use that empties a sealed item opens it first, by hand or with a tool of the seal within reach or in the loadout, and says what is missing; a holed or leaking item is refused for eating and drinking; eating logs what was eaten.

- f911ab1: How long debris stays on screen is configurable per fragment: `fragmentLife` takes a rule `(fragment, objectId) => seconds` besides a number (0 = forever), so rubble can stay and chips can go by material, size or object. The test room takes `debris: { fragmentLife, maxFragments, particles }`, where `particles` tunes the dust, smoke and chip sprites by kind.
- 7dc60fa: With a body that has `eye()`, crouching, bending over a low piece to push it and sitting no longer lower the player's own eye: the camera follows only the body's eye and the pose decides the rest (crouched about 1.3 m instead of 1.15 m). A room without a body keeps the old eye math. The shot leaves the body's eye in both views.
- aa75500: One body for both views. A `RoomAvatar` with `eye()` is drawn in first person too: the camera sits at the body's eyes (pulled back out of a wall), and the aim, shots and the hands' `reach` start from there in both views, so switching views moves no hand, foot or head. `setView` hides the head from the player's camera only. The separate first-person arms are gone from the room (`RoomAvatar.firstPerson` removed); `toRoomAvatar` makes them only when asked (`firstPerson`) and exposes `eye`/`setView`. A scripted `room.look` keeps its exact view until the player moves. A carried item rides the body's hand.
- 7051d83: Opening doors by hand: a tap of E on a door, lid or drawer of furniture or a vehicle (any part an `open_*` clip moves) opens or closes it. The player steps up to the handle, the hand takes the free edge and follows it in first and third person, the leaf swings at a speed set by its mass and stops at what is in its way, a door that swings into the player makes the player step back, and a locked leaf only rattles (`createDoorUse` in game-player, `room.useLeaf`/`lockLeaf`). New sounds for the latch, the hinge, the leaf meeting the frame and the rattle. House doors use the same hand and body through the new `ModuleHost.reachFor`.
- a1ce099: Pushing is no longer offered for everything: only a piece whose definition says `pushable` (a sofa, a wardrobe, a fridge, a grill) is leaned on. What goes in the hand is grabbed at once.
- 4f6c534: `debris.eventBudgetMs` sets how many milliseconds of destruction events the room applies per frame (default 8); `Infinity` keeps a scenario's counts the same on any machine.
- 711af5d: Seats: a `TestableItem` (and `TestRoomItem`) can bring `seats` (`ItemSeat`, the shape of a `game-interactables` seat), and the room seats the player there with `room.sit(objectId?, seatId?)`: the eye over the hips, facing the front of the item, the walk held and the view kept near that facing. A walk key or a jump gets up at the seat's exit (`room.stand()` does it by script), and so does losing the item or a reset of the room; `room.seat` says where the player sits. The furniture area passes the seats of the household types (chairs, sofa, armchair, beds, benches).
- a2ce4c5: The body sits and lies too, not only the camera: `AvatarUpdate.seat` (`{ pose: 'sit' | 'lie', hip }`) folds the legs under hips at the seat height, the knee opening until the sole reaches the floor (a low seat sends the shins forward), with the hands on the thighs; `lie` lays the body face up with the pelvis there and the head behind. The test room passes the seat the player sits on (`RoomSeat.hips`) to the body, so sitting in first person shows in third person.
- 7ca2f8e: A screw cap is turned off by the other hand before the first bite or sip, in first and third person. `twistStroke` (game-contracts) is the hand turning a part round in strokes, for any cap, tap or knob; `ModuleItemSeal.openUse` and `turn` let a module open its seal with a use; the `unscrew` use (game-fluids) turns during its `turn` keys and opens at its `open` key; `turnItem` (game-items-three) turns and lifts the cap a model marks with `asLid`; the body takes the other hand's grip from `AvatarItemUsePose.gripL`.
- f8c2b21: Third person draws the weapon on the body at its real size: new optional `ModuleHost.holdFrame()` (the pocket of the right shoulder turned to the aim; null in first person), which the test room lends from the avatar's new `shoulder(side)`. The weapons viewmodel puts a long gun's stock in the pocket (a launcher slides back until its grip is in reach), a handgun or a one-hand tool at a ready grip, and caps the support hand's span at 0.5 m. Looking up or down no longer drives the arms into the body.

### Patch Changes

- b818f6a: A box on the edge of a table rests or falls as it should, and a round through a cardboard box punches holes instead of throwing it. Loose pieces take the side of a step of the ground (the edge of a table, a counter) as a wall: a corner that comes at a higher top from the side stops there instead of being lifted onto the top every frame, which made a box shot near the edge hop on it without end. Over a step the points along the box's edges touch too, so the table's edge under a box is a support between its corners (a box with 2 cm over the edge and its centre of mass on the table stays), and the contacts are solved together, warm started from the last substep. A hollow shell of a material that tears (a printed carton, `shapeDestruction('box')` of game-items-three) is holed by a round that goes through it, not shredded. The test room no longer sends a spawned item with no mesh to minus infinity. The points along the edges stand only on the fixed ground (things spawned together no longer ratchet up onto each other), and what the contacts' friction takes from a piece is taken from that substep's move too, so a push the floor's grip holds no longer creeps a sofa along.

  A part can hold loose dry contents (`PartSpec.powder`, `{ color }`; `userData.destructionPowder` for `specFromObject3D`; the `powder` of an item of game-items-goods, written on its shell by `tagForDestruction`): the `hole` event carries it and the renderer puffs it out of the entry and, more, out of the exit. The cereal box, flour, sugar, salt, coffee and rice of the catalogue have theirs.

- 9e0aa58: An item carried in first person no longer lifts the elbow above the shoulder: `HandTargets.elbows` (`view`, the default, or `body`) says where the elbows go, and the first-person arms keep the elbow in the view only for `view`; the room's carried items ask for `body`, so a tin in the hand has its forearm coming from below (elbow bend 103° instead of 57°). While C crouches, an item's second use (empty a tin) is on Shift+F instead of C, and the HUD says so. The items area lays an opening tool beside each sealed tin (a can opener next to the beans), within reach when the tin is picked up.
- 2d12449: With a body, the carried item rides the body's right hand in both views, including while it drinks, pours or opens, so in first person the body's arm brings it up. Without a body it still floats in front of the eye.
- 7f7dd06: A leaf left between closed and open goes the other way from where the last use sent it: a door that hit something while opening closes on the next E instead of trying to open again forever (`DoorUseTarget.lastGoal`, `DoorUseRules.endTolerance`; the room remembers the last way of each leaf). At either end the old rule holds, so a leaf put back by a reset opens.
- 5d5e869: `onLoosened` is also called when furniture came apart and the renderer made what stayed a piece, with a new `cause` argument (`blast` or `apart`). The test room stops keeping the footprint of a table knocked over that way, so no invisible wall stays where it stood.
- 5a2f8e7: A car door that opens is the door itself: the first swing cuts the door's own skin out of the body and hangs it on the hinge, with its trim and side window, in place of the flat plate (the lid takes its skin too). The room moves a part's collision shape round the hinge its drawn group turns on, not round the shape's own centre, so a car door no longer stops against its own body. `sweepBox` with `ignore` also ignores the parts of an object hosted by an impl (a vehicle).
- 53babb5: A scenario of the test room does the same whatever ran before it: the reset before each scenario puts every random stream, seed counter and clock back to its start.

  - `game-destruction-three`: `DestructionRenderer.reset()` (`clear` plus the renderer's random stream, the one that scatters the shove points of a blast, the fragments' stream and the clocks back to their seed and 0). Before, a blast after other scenarios pushed the loose items from other points, and the grenade's camp table could end up moving towards the blast.
  - `game-contracts`: `ModuleHost.onReset`, for a module to put its own streams, seed counters and clocks back when the host returns to its seeded start.
  - `game-test-room`: the reset before each scenario calls `renderer.reset()` and the modules' `onReset`.
  - `game-characters-three`: the test module's random stream, body seeds and animation clock start again on `onReset`.
  - `game-terrain`: clearing the marks starts their numbering again.

- 3642202: The weapon in the hands is the body's own, at its real size, in first and third person: no first-person scale-down and no offset in front of the camera. `holdFrame` (the pocket of the right shoulder) now answers in both views, and a host with no body gets the same pocket under the camera's eye. A gun with no stock slides forward so its grip is never behind the eye, a short two-hand gun is held at mid-chest, the grips of both hands stay above the bottom of the view (`HAND_IN_VIEW`, up to 0.3 m) and the weapon comes back from a wall (`WALL_PULL`, up to 1.2 m). The generic props ride the body too. The player's body no longer stops the weapon's contact and laser rays. The support arm's elbow tucks under the gun, so the forearm meets the handguard at 47 to 51 degrees off the aim.
- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [9e0aa58]
- Updated dependencies [f911ab1]
- Updated dependencies [7f7dd06]
- Updated dependencies [385281b]
- Updated dependencies [5d5e869]
- Updated dependencies [7051d83]
- Updated dependencies [6ef4843]
- Updated dependencies [a1ce099]
- Updated dependencies [5a2f8e7]
- Updated dependencies [b58423f]
- Updated dependencies [53babb5]
- Updated dependencies [4eb330f]
- Updated dependencies [32529a1]
- Updated dependencies [711af5d]
- Updated dependencies
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0
  - @adatechnology/game-fluids@0.4.0
  - @adatechnology/game-destruction-three@0.12.0
  - @adatechnology/game-destruction@0.13.0
  - @adatechnology/game-player@0.4.0
  - @adatechnology/game-terrain@0.1.2
  - @adatechnology/game-audio@0.3.5
  - @adatechnology/game-fluids-three@0.4.6
  - @adatechnology/game-terrain-three@0.1.2
  - @adatechnology/game-vfx-three@0.3.6
  - @adatechnology/game-weapons@0.5.6

## 0.18.0

### Minor Changes

- f44dbbc: Third person: the body's hands go to the grip and the forend of the tool in hand. Shoulder, elbow and wrist bend inside the human range (the elbow never locks), the chest turns and the shoulder blade slides toward a far support hand. New `PlayerAvatar.reach(targets)` and optional `RoomAvatar.reach`, called by the room every frame in third person.

## 0.17.1

### Patch Changes

- Updated dependencies [73f3cf2]
- Updated dependencies [2a1bb17]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-destruction@0.12.0
  - @adatechnology/game-destruction-three@0.11.1
  - @adatechnology/game-vfx@0.5.0
  - @adatechnology/game-audio@0.3.4
  - @adatechnology/game-fluids@0.3.6
  - @adatechnology/game-fluids-three@0.4.5
  - @adatechnology/game-player@0.3.1
  - @adatechnology/game-terrain@0.1.1
  - @adatechnology/game-terrain-three@0.1.1
  - @adatechnology/game-vfx-three@0.3.5
  - @adatechnology/game-weapons@0.5.5

## 0.17.0

### Minor Changes

- f68acce: Cans dent where they are hit and are holed on the lid, the bottom and the rim as on the side. An item family can give its shell the real wall thickness (`rule.wall`: a drink can is 0.1 mm on the body and 0.25 mm on the ends, a food tin a bit more); `tagForDestruction` writes it as `userData.destructionThickness` and `specFromObject3D` uses it for the part, so a 9 mm goes through a lid even at a slant. With `tessellate.cylinder.capRings` (and `three` passed to `tagForDestruction`, as `buildItem` does) each cylinder of the model becomes one lathe with rings on its ends and rows as fine as its columns, and a model drawn as a lathe gets the same columns, so the lid and the bottom have vertices to dent. In the world a ductile sheet 0.5 mm thin or less folds deeper than a plate for the same blow (up to 4 times), on a patch no wider than 2.5 cm and never past near its middle, and the slit a blade cuts in it is pushed in around. A skin follows its shell past the degenerate triangles of a lathe. The liquid of an opaque container is not drawn through a narrow mouth (a can's tab) nor through the bullet holes drawn on it.

  The test room pushes what a round hits at the point of the drawn surface it meets, along that surface's inward normal (plus a share along it), with the momentum the round lost there: all of it when it stopped, through a thin shell only what the wall and the liquid inside took. A round on the right of a can pushes it away and to the left and spins it; before, it got the whole momentum of the round along the shot at the box the world sees.

- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- e5ac121: Pushing furniture: holding the interaction button against a piece fills a ring by its mass, then the player walks with it, slower with the load; `world.sweepBox` tests the volume of the piece before each step, an obstacle or too much mass locks it and the player strains; poses in first and third person, and a drag sound by material.
- df6572b: The kick has a key of its own: K (option `kick.keys`) kicks with the arsenal's `kick` tool whatever is in hand, as Shift+V did, plus a Kick button and `room.kick()`. The kick now lands from the leg (`kickHeights`: shin, knee, hip) on what stands low in front instead of along the eye's ray, which went over a chair at the feet.
- 31fc87d: Each material answers each kind of blow its own way. New `MaterialDef.hits` (material × damage type): what a blow tears out where it lands (`tear`: `splinters`, `lumps`, `none`) and the joules per piece. A round into wood tears splinters of fresh wood out of the exit (and back out of the entry), MDF crumbles lumps, plywood splinters; a punch crumbles MDF, a kick splinters pine, hardwood and steel tear nothing. Snapping boards (MDF, plastic) also break where they are shot. `innerColor` for wood, plywood and MDF. Cases with shelves (`furnitureSpec`) are MDF.

  Loose pieces land on what is under them: on other pieces and on the drawn meshes of fixed objects (`PieceSystemOptions.staticTopAt`), so a falling shelf rests on the books below and a tipping panel on the chair in front. New `DestructionRenderer.solidsNear` gives the drawn boxes around a point. The test room's player walks by them: steps onto low debris (up to 45 cm), stops at taller things and kicks light pieces (books, boards) out of the way, instead of the scenery's old footprints.

- eaedd22: Physics of the objects in the room (first object audited: the trash bin). The player no longer walks through spawned objects: what stands taller than a step blocks the walk, and the walk pushes what is light enough with the force of a person against the floor's grip (a 3 kg bin slides or tips, a 70 kg fridge only blocks); the walk moves in short steps so a long step cannot jump over a thin obstacle. A kick leaves the hip instead of the eye, so it reaches what is in front of the feet. A round through a ductile shell (plastic, sheet metal) leaves in it only the energy it took to cross it (two holes, the part does not burst); a blade with more energy than a thin wall takes goes through it (a knife into a plastic bin or a can). A burst of fragments over the live budget no longer builds the excess meshes only to fade them.
- 8aa480b: A punch combo as an ability. `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` gain `jab`, `hook` and `uppercut` (written for the right hand, the left plays the mirror), and `PUNCH_COMBO` (`StrikeCombo`) chains jab (left), cross (right), hook (left), uppercut (right). The test room takes it as `strikeCombo`: while it is on (N, its button, `setStrikeCombo`, `strikeComboOn`) each punch is the next step and a pause longer than `reset` starts over; off, the punch is the usual one. The player body closes the hands for any clip whose impact is a punch.
- 3aec7f3: `ModuleHost.addObject` (game-contracts, implemented by game-test-room): a module puts an item of the host's catalogue in the world as scenery; it stays through clears and area openings, takes shots, blows, blasts and fire like any item, and the scenarios run without it. The weather visual's `rigItem` uses it: in the test room the headlights car is the fleet's real sedan (holes, glass, sparks, tyres, doors), no longer a drawing the shots went through.
- 31fc87d: A solid wooden top (`furnitureSpec`: 3.5 to 7 cm thick and at least 50 cm wide) is boards glued edge to edge: it breaks board by board at the point hit, in stubs and splinters, instead of falling whole. `top` gains `parts` with every board. Part ids of those tops change: `wood_0` becomes `wood_0_b0`, `wood_0_b1`...

  `DestructionRenderer.solidsNear` follows what is drawn: a turned mesh gives several boxes along its length instead of one axis box of mostly air, and big fragments (half a board) are solids with a `loose` body. They stay where they lie instead of shrinking away and are the last to go over the fragment limit.

  The test room rests loose things on the board under them (`SceneryObject.top.parts`), and its player steps on or kicks big fragments.

  Furniture that comes apart no longer leaves anything fixed: what stayed standing becomes a piece too, and a piece whose feet are too close for its height (a lone leg, a board on two legs in a line) falls over until it lies.

### Patch Changes

- ae81390: Crouching in the test room. A tap of C stays crouched until the next tap and a longer press crouches while held; before, a tap only dipped the view for a moment. A crouched body keeps its legs bent under a punch and the fighting guard, which used to stand it up while the camera stayed low; only a kick takes the legs.
- 7d7e9dc: A piece of the scenery that comes loose leaves its fixed footprint behind: the push no longer stops at it, and what is too wide for the renderer's boxes stops the player by its body wherever it goes. A player touching something by a hair no longer loses every collision: caught in something, the player walks out of it and never deeper.
- 1821647: Nothing stays hanging when the ground changes: `Terrain.onDeform` says where it changed, `DestructionRenderer.wakeRegion` wakes what slept there, thrown pieces at rest fall again. The ground goes on beyond the terrain, so what is thrown past the edge lands on something.
- Updated dependencies [f68acce]
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [e5ac121]
- Updated dependencies [31fc87d]
- Updated dependencies [eaedd22]
- Updated dependencies [3aec7f3]
- Updated dependencies [31fc87d]
- Updated dependencies [1821647]
- Updated dependencies [6d15aad]
- Updated dependencies [ffe17e5]
  - @adatechnology/game-destruction@0.11.0
  - @adatechnology/game-destruction-three@0.11.0
  - @adatechnology/game-fluids-three@0.4.4
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-terrain@0.1.0
  - @adatechnology/game-terrain-three@0.1.0
  - @adatechnology/game-audio@0.3.3
  - @adatechnology/game-player@0.3.0
  - @adatechnology/game-vfx-three@0.3.4
  - @adatechnology/game-fluids@0.3.5
  - @adatechnology/game-vfx@0.4.4
  - @adatechnology/game-weapons@0.5.4

## 0.16.0

### Minor Changes

- da5261d: A shot bookcase comes apart like one. A long wooden part (a board, a batten, a beam) breaks where it is hit: its length is cut in 10 cm bands with their share of its hit points, and the band that runs out breaks it across there, a stub each side and splinters between; a thin board goes in a few shots, a beam or a log takes many. New `structure.maxSpan`: a part whose remaining supports leave it a longer span falls with what rests on it. `furnitureSpec` stands shelves and racks as a carcass (the sides carry, each shelf needs both ends, the back carries nothing), so a broken side drops its shelves and their books. The test room's scenery takes `free`: shots whose push moves its mass (a shotgun, not a pistol) shove it. A light collapse of furniture raises a puff of dust instead of a storey's cloud.
- 2a371c7: Walls of units come apart under fire. A shot or a blow on a wall made of units (`PartSpec.units`: bricks, blocks) wears the unit it lands on and a little the ones around it; a unit that took `breach.chipEnergy` joules per kilogram (default 200: two 9 mm rounds in the same brick, one rifle round) comes out as a fragment (new `chip` event, `PartState.chipped`), shots and rays pass through the gap, and enough units out close together open the wall (stage 2) as before. The destruction renderer throws the unit with its dust; the house renderer redraws the wall as its courses without the units that came out (and now places the opening of a breach in the house's own space). `wallPiece` keeps the detail of the houses' walls (plaster, bricks, breach) and gains `follow`, and the test room's scenery takes `follow` so its target wall shows the gaps.

### Patch Changes

- 454e821: Punches alternate hands and the third-person punch reads as one. The room throws `hand`/`fists` punches right, left, right (`punchHand`: `alternate` default, `left`, `right`; `punchTools`) and logs the hand; `strike(clip, { hand: 'left' })` plays the mirror of the clip on the body and the left fist on the first-person arms (`arms.play(clip, { hand: 'left' })`). On the body, `punch_right` and `front_kick` now move the same arm and leg the first-person view shows (they moved the other side), the punch aims at the centre with the guard up, and the joints follow a clip that does not loop 5 times faster (`clipCascade`), so the arm reaches the shoulder by the impact instead of lagging halfway.
- 5ec938d: Test table panel: the trial buttons (Shot, Punch, Knife, Fire, Blast, Put back) sit above the list of items on the table, so a long page no longer scrolls them out of sight.
- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-destruction@0.10.0
  - @adatechnology/game-destruction-three@0.10.0
  - @adatechnology/game-audio@0.3.2
  - @adatechnology/game-fluids@0.3.4
  - @adatechnology/game-fluids-three@0.4.3
  - @adatechnology/game-vfx@0.4.3
  - @adatechnology/game-vfx-three@0.3.3
  - @adatechnology/game-weapons@0.5.3

## 0.15.0

### Minor Changes

- 7e0f629: Test table: `room.testTable` lays the catalogue on a `test_table` scenery piece a page at a time (with a search that finds the page of an item) and runs a trial on the item picked: a shot, a punch, a knife blow, a flamethrower burst or a fragmentation grenade set off beside it, plus a **Put back** that restores the table and the page. The room's panel gets a **Test table** card. `examples/test-room` uses the long dining table of the furniture catalogue (`?table=<group>` lays a group on start).

### Patch Changes

- fbd213a: Bare hands punch at the click again: the default tool (the hand) used to only grab on the left button, so the punch clip never played. Now the click punches (`strikeClips.hand`, on the arms and on the body), lets go of what is held, and E or the right button grab; `room.use()` does the same. A click pressed and let go between two frames is no longer lost.
- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-destruction@0.9.0
  - @adatechnology/game-destruction-three@0.9.0
  - @adatechnology/game-audio@0.3.1
  - @adatechnology/game-fluids@0.3.3
  - @adatechnology/game-fluids-three@0.4.2
  - @adatechnology/game-vfx@0.4.2
  - @adatechnology/game-vfx-three@0.3.2
  - @adatechnology/game-weapons@0.5.2

## 0.14.0

### Minor Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.

### Patch Changes

- Updated dependencies [df42f4b]
- Updated dependencies [df42f4b]
  - @adatechnology/game-audio@0.3.0
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-vfx-three@0.3.1
  - @adatechnology/game-destruction-three@0.8.2
  - @adatechnology/game-destruction@0.8.2
  - @adatechnology/game-fluids@0.3.2
  - @adatechnology/game-fluids-three@0.4.1
  - @adatechnology/game-vfx@0.4.1
  - @adatechnology/game-weapons@0.5.1

## 0.13.0

### Minor Changes

- 692c098: Test room: C crouches (`crouch.keys` option) without also firing the held item's second use, Ctrl/Alt+key stay in the game while playing, closing the page asks first, and a "Full screen" button keeps the whole keyboard (Ctrl+W included). Player avatar: crouch pose and arm carrying angle. Destruction: leaks follow the moved object and hole decals sit on dented skins.

### Patch Changes

- Updated dependencies [692c098]
  - @adatechnology/game-destruction-three@0.8.1
  - @adatechnology/game-destruction@0.8.1

## 0.12.0

### Minor Changes

- 8feb42f: An explosion shoves what is around it. `blastShove` (game-contracts) is the one rule, `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2`, with every number in `BlastShoveOptions` (the room's `blastShove` option, lent to modules as `ModuleHost.blastShove`). The destruction renderer uses it for its pieces and, with `shoveable`/`onLoosened`, makes a heavy object that is not fixed a piece when a blast reaches it. The test room marks heavy, free items that way, and wraps an item whose builder scales the root so that its spec, box and mass are in metres (a can of beans was 0.7 m and 460 kg). The characters test area pushes its people and knocks them down. The explosives area has scenarios that measure the push of a P13 shot and a thrown M67.
- b3afeea: Breaking (0.x, so minor): the room no longer ships the procedural demo catalogue or its built-in scenarios. Removed: `demoItems`, `DEMO_ITEMS`, `DEMO_MATERIALS`, `SCENARIOS`, `scenariosFor`, `makeScenarios`, the demo item names of the locale tables and the `sc.*` texts of the removed scenarios. Pass `catalog: []` and load the SDK modules with `room.loadModule`; scenarios come from the host and the modules. `brickWallSpec` stays (the arena's target wall). See the README section "Breaking".
- 15c5da6: The kick alternates legs (`kickLeg`: `alternate` default, `left`, `right`). `mirrorPoseClip` mirrors a pose clip (legs and arms swap, sideways channels flip, events and times stay); the first-person arms play a kick with `play(clip, { leg: 'left' })`; the room logs the leg in the strike entry.
- 766acf0: The room can show the player's body and a third-person camera. `setAvatar(avatar | null)` takes any `RoomAvatar` (`root`, `update(dt, state)`, optional `hand(side)`), places it at the feet with the player's yaw and feeds it speed, running, armed (a firearm in hand) and pitch; `setAvatarState({ crouch, down })` lets a player module drive the rest. `setCameraMode('first' | 'third')` (V with a body; Shift+V kicks) puts the camera over the shoulder with the team game's numbers (3.8 m back, 0.9 m aside, 1.95 m up), pulled in against walls; the carried item follows `avatar.hand('R')`. The simulation and the aim stay at the eye. HUD, hint and log in `pt-BR` and `en`.
- 5806205: `RoomLoading.idle()` (`room.loading.idle()`): resolves once no loading task is open, so a scenario or a test waits for a rebuild that runs behind the loading indicator without sleeping.
- 945d00d: A loading indicator for any slow job of the test room: `room.loading` / `room.busy(label, work)` / `room.openAreaAsync(area)` (spinner or bar, text in the room's locale, nothing drawn with `ui: false`), the generic `BusySink` contract and `ModuleHost.loading`, `ModuleControl.slow` and `TestableItem.slow` so the room's panel and catalogue run a slow press or spawn behind it, and `LOADING_CSS` / `loadingMarkup` for a page's first frame. The house bench rebuilds, the nursery lot, the walker, the crowd, the skins and the vehicles use it.
- 72e195a: First-person arms and strikes at the impact: `RoomAvatar.firstPerson` and `RoomAvatar.strike`, options `strikeClips` and `handStances`. Fists, shove and the kick play their clip and land the blow at its impact second, with the aim read again; a `strike` line goes to the log.
- a185888: Strikes stop at contact: the update state of the first-person arms takes an optional `contact(origin, direction, maxDistance)` (distance to the first surface or null) that the room answers with its raycast, leaving out the player, the held item and the viewmodel. The hands and the kick foot stay a few millimetres in front of the surface along the camera forward, so the elbow bends instead of the hand entering the mesh.
- b3f1cf1: The first shot, hit or leak no longer stalls the frame: the renderers build the shader programs they would make on demand (`warmUpProbes()` of the destruction, effects and fluids renderers returns meshes of those materials, `WarmUpProbes` in the contracts) and the test room renders them once, again whenever the lights of the scene change (a program is keyed by the light counts, and a material that does not use lights keeps the program of the lights it was first drawn with). `TestRoom.warmUp()` does it on demand. Measured in the items test area with a pistol on a soda can: the first frames after the shot went from 201 and 106 ms with 3 new programs to 15 and 8 ms with none.

### Patch Changes

- 1b1d611: Per-caliber penetration table in `game-weapons` (`AMMO`, 50 loads, `arsenal.loadOf`, `weapon.setAmmoKind`, `ArsenalOptions.ammo`): per calibre and kind of round
  (fmj, hp, ap, buck, slug, birdshot, incendiary, tracer...) the core and jacket, the mass and speed when they differ, the energy and the millimetres of steel,
  concrete, brick and wood it goes through. The shot carries `ammo`, `penetration`, `incendiary` and `tracer`. `game-contracts`: `Hit.penetration`, `Hit.incendiary`,
  `Hit.tracer`, `Hit.ignition`, `shotExtras(shot, distance)` (the penetration scaled by the energy left) and `shotToHit` passes them. `game-destruction` reads
  `Hit.penetration` by material class (`MaterialDef.penetrationClass` / `penetrationScale`), keeps `Hit.piercing` as the energy-rule fallback and reads no calibre
  names: `PIERCING_BY_KIND`, `PIERCING_BY_CALIBER` and `piercingOf` are removed (breaking). `shoot` takes `{ penetration, piercing, ... }` or a bare piercing factor.
  `game-test-room` passes the round of the shot to the world.
- 9b27571: `ModuleHost.player()` returns a generic `PlayerState` (`position`, `yaw`, `pitch`, `crouching`, `speed`, `running`, `cameraMode`), and `HostEvent` gains `{ type: 'player' }` for when crouching or the camera mode changes. A host implementing `ModuleHost` must add `player()`. The test room answers from its player controller (not crouching, first-person camera for now).
- f62305b: Reload sounds follow the animation: the reload clips carry `sound` cues (mag release/out/insert/seat, slide release, charging handle pull and release, bolt lift/pull/push/lock, a shell per round, pump, lever, cylinder, speed loader, barrels, belt cover, rocket, grenade, breech and tube) and the viewmodel plays each one at its second, scaled to the weapon's reload time. The recipes are data (`reload-sounds.json`), with a weight and material profile per weapon; `WeaponAudio.cue`, the `reloadCues` option and `createWeaponFx({ onSound })` are new. `ModuleHost.log` takes an optional entry `type` (the weapons area logs one `sound` entry per cue).
- 8ebb70b: `openArea` skips a placement whose item is not in the catalogue and logs it (`area_skip`) instead of failing.
- 1124b2d: The holder the room puts around an item whose builder scales the root answers for the root the module built (its visibility), and lets go of it when the item leaves the scene.
- dbe8de3: Add `useToHit(use, point, normal?)` next to `shotToHit`: the public `Use` -> `Hit` mapping (melee blunt/slash, flame -> fire, heat, throw -> explosive or the molotov fire patch; `null` for tool, extinguish and hand). The test room uses it instead of its private copy.
- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [3ebc4d5]
- Updated dependencies [31e7483]
- Updated dependencies [7b5efe4]
- Updated dependencies [5b1d53f]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [642f290]
- Updated dependencies [5679830]
- Updated dependencies [8842f5b]
- Updated dependencies [e4663e1]
- Updated dependencies [0604035]
- Updated dependencies [1b1d611]
- Updated dependencies [9f7dadf]
- Updated dependencies [d610199]
- Updated dependencies [fa6ea00]
- Updated dependencies [8dc6775]
- Updated dependencies [9b27571]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [d3581b5]
- Updated dependencies [bcf60c8]
- Updated dependencies [024d0e8]
- Updated dependencies [20cc300]
- Updated dependencies [89807ec]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [d032102]
- Updated dependencies [0e27281]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
- Updated dependencies [011e17a]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-destruction@0.8.0
  - @adatechnology/game-destruction-three@0.8.0
  - @adatechnology/game-vfx@0.4.0
  - @adatechnology/game-weapons@0.5.0
  - @adatechnology/game-fluids-three@0.4.0
  - @adatechnology/game-vfx-three@0.3.0
  - @adatechnology/game-audio@0.2.1
  - @adatechnology/game-fluids@0.3.1

## 0.11.1

### Patch Changes

- Updated dependencies [0aafb73]
  - @adatechnology/game-vfx@0.3.0
  - @adatechnology/game-destruction-three@0.7.3
  - @adatechnology/game-fluids-three@0.3.1
  - @adatechnology/game-vfx-three@0.2.1

## 0.11.0

### Minor Changes

- cca7380: The `body` events reach the running film of the liquids (T5.3e). `createFluidsBridge` takes a `film` sink (the `splat` of `createFilmBridge`): a `wound` throws 3 drops of blood, a `severed`, `destroyed` or `split` segment throws 4, 7 or 10 (options `spray`, `burstDrops`), thrown along the way out, in the colours of the body's `BloodLook` (`WoundBody.blood`). `bloodLookOfAge(age)` reads `ages.json` (fresh and dry colours, `blood` as the amount; ages thinner than 0.3 bleed `old_blood`), and the characters area takes `film` and `bloodOf(age)`. The test room exposes the film bridge as `room.film`.
- 485acc7: The weather reaches the other packages (T6.2b). `game-weather` gets `createWeatherBridges(targets, options)`: every target is optional and a small interface of its own (so the weather imports none of them) - the fluids film (`setWeather({ rain, drying })`, with `wash()` every second while the rain is heavy or stronger), `interactables.water.setRain(mm/h)` and `setWind(x, z)`, the vegetation `setWind({ direction, strength: min(1, speed / 20), gust })`, the vfx `setWind`, the environment bus (`environmentOf(sample)`) and the sound. The rain, wind and thunder are recipes of `game-audio` (`WEATHER_BANK`: `rain_loop` and `wind_loop` from the art scene L1314-L1315, `rain_hiss_game` from the game L62116, `thunder` from the game's boom plus a rumble), played by `createWeatherSound` (rain 0.035 in a light rain to 0.06 in a heavy one, wind 0.05 at the breeze and in proportion, the thunder at its bearing when `thunder` arrives). `createWeatherTestModule` takes `targets` and `sound`. `game-fluids` films take `drying` (an extra scale on the drying; extreme heat is 2) and `wash(maxDryness = 0.5)`; `game-fluids-three` passes both on (`FilmBridge.setWeather({ rain, drying })`, `wash`, option `washable`, default blood and old blood); `VfxWorld` gets `setWind` and `wind`; the test room exposes `room.vfx`. `@adatechnology/game-weather` now depends on `@adatechnology/game-audio`.

### Patch Changes

- Updated dependencies [a41fcb7]
- Updated dependencies [485acc7]
- Updated dependencies [d15e990]
- Updated dependencies [f49e466]
  - @adatechnology/game-audio@0.2.0
  - @adatechnology/game-destruction-three@0.7.2
  - @adatechnology/game-fluids@0.3.0
  - @adatechnology/game-fluids-three@0.3.0
  - @adatechnology/game-vfx@0.2.0
  - @adatechnology/game-vfx-three@0.2.0
  - @adatechnology/game-contracts@0.13.0
  - @adatechnology/game-destruction@0.7.2
  - @adatechnology/game-weapons@0.4.5

## 0.10.0

### Minor Changes

- 98ae206: `ModuleHost.addBlocker(blocked)`: a module with walls of its own (a house) keeps the walking player out of them; the function is asked on every step with the player's radius and may follow a door that opens. `ModuleHost.onClear(listener)`: a module that put things in the world on its own follows the room clearing its area (`clear()`, opening an area, scenarios) to take them away. Both optional; the room lends them.

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0
  - @adatechnology/game-audio@0.1.2
  - @adatechnology/game-destruction@0.7.1
  - @adatechnology/game-destruction-three@0.7.1
  - @adatechnology/game-fluids@0.2.3
  - @adatechnology/game-vfx@0.1.3
  - @adatechnology/game-vfx-three@0.1.3
  - @adatechnology/game-weapons@0.4.4
  - @adatechnology/game-fluids-three@0.2.3

## 0.9.0

### Minor Changes

- 968d7df: The room's explosions take blast options (`blast` option, `blast()` / `setBlast()`, three HUD toggles in pt-BR and en) and show the last blast in new metrics `blast_shelter`, `blast_confinement` and `blast_fragments` and in the log.

### Patch Changes

- Updated dependencies [968d7df]
- Updated dependencies [968d7df]
- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0
  - @adatechnology/game-destruction-three@0.7.0
  - @adatechnology/game-destruction@0.7.0
  - @adatechnology/game-audio@0.1.1
  - @adatechnology/game-fluids@0.2.2
  - @adatechnology/game-vfx@0.1.2
  - @adatechnology/game-vfx-three@0.1.2
  - @adatechnology/game-weapons@0.4.3
  - @adatechnology/game-fluids-three@0.2.2

## 0.8.0

### Minor Changes

- 0f9e616: The room lends `host.audio` (a sink over the room's sound engine, the listener following the camera every frame) and `host.environment` (a bus; calm dry day by default) to the modules it loads. New options `audio` (an engine, or `false` for a silent room) and `environment`, and `room.audio` and `room.environment`. The destruction renderer's sound keys play on the room engine.

### Patch Changes

- Updated dependencies [7fd46fb]
- Updated dependencies [0f9e616]
- Updated dependencies [3a8cc95]
- Updated dependencies [0f9e616]
  - @adatechnology/game-contracts@0.10.0
  - @adatechnology/game-audio@0.1.0
  - @adatechnology/game-destruction-three@0.6.0
  - @adatechnology/game-destruction@0.6.1
  - @adatechnology/game-fluids@0.2.1
  - @adatechnology/game-vfx@0.1.1
  - @adatechnology/game-vfx-three@0.1.1
  - @adatechnology/game-weapons@0.4.2
  - @adatechnology/game-fluids-three@0.2.1

## 0.7.0

### Minor Changes

- 496b397: The test room shares one effects world (T5.1g). It creates a single `createVfxRenderer` (screen overlay in the container), passes its world to the destruction renderer, lends it to every module as `host.effects`, steps it once per frame, wraps its render in `applyCamera` (new `TestRoom.applyCamera()` for hosts that render themselves) and counts its pools in the `particles` metric. Grenades, rockets and charges play the profile of their explosive (`vfx.world.explosion(explosive, point, { direction })`; the destruction renderer keeps only the shove and the sound), and the `explosion` host event carries `explosive` (also for parts that blow up, from `explodes.effect`). New option `craters` replaces the floor with a deformable ground patch that big explosions dig into (default off). `game-weapons-three`: the explosives it puts in the world (fuel barrel, propane cylinder, car tank) name their effect in `explodes.effect`, so their blast is the explosive's profile.
- 6aa11f1: The effects bench (T5.2d, spec 001). `game-vfx-three` draws the Workshop pools (soft-point sprites with the page's shader, streaks, instanced debris, wet and dry decals, rings, flash and fire lights) when the first recipe plays, merges the Workshop screen into the overlay, understands `configure({ quality, layer_<id> })` and exports `createVfxTestModule({ locale })` (id `vfx`, group `effects`): explosion or recipe by group, variant, replay, auto replay, distance, LOD band, quality, six layers, counters against the budget and a sheet with a timeline. `game-test-room` implements the contracts the bench needs: `ModuleBench.sheet` (a card with facts, steps, swatches and a timeline whose playhead follows a module metric), `ChoiceOption.group` (`optgroup`; grouped options never become buttons) and a numeric `MetricRow.value`.
- 6aa11f1: Bridges of the film (T5.3e, spec 001). `createFilmBridge({ fluids, manager, random })`: a `leak` of a liquid that has a film (blood, old blood, bile, motor oil, fuel; `liquids` maps others) throws drops from the hole into the film until the stream ends; `splat({ fluid, point, direction, tint })` throws drops in the colours of a splash (an infection age; the characters will use it for a wound); `setWeather({ rain })` is the rain hook for Phase 6. `tinted(profile, tint)` and `launch({ tint })` draw a grid in a splash's colours. The test room runs the film manager and the bridge (a punctured can of fuel drips into a grid on the floor). The `body` event is not in the contract yet, so the characters side is still to wire.

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [3f89fd3]
- Updated dependencies [55037ce]
- Updated dependencies [51d16d1]
- Updated dependencies [4415620]
- Updated dependencies [aa2c014]
- Updated dependencies [6aa11f1]
- Updated dependencies [6aa11f1]
- Updated dependencies [6aa11f1]
- Updated dependencies [ba652e9]
- Updated dependencies [0d9cb33]
- Updated dependencies [6aa11f1]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
  - @adatechnology/game-vfx@0.1.0
  - @adatechnology/game-vfx-three@0.1.0
  - @adatechnology/game-destruction@0.6.0
  - @adatechnology/game-destruction-three@0.5.0
  - @adatechnology/game-fluids-three@0.2.0
  - @adatechnology/game-fluids@0.2.0
  - @adatechnology/game-weapons@0.4.1

## 0.6.1

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [afffd1b]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
- Updated dependencies [95c4bdd]
- Updated dependencies [86179cc]
  - @adatechnology/game-contracts@0.8.0
  - @adatechnology/game-weapons@0.4.0
  - @adatechnology/game-destruction@0.5.0
  - @adatechnology/game-destruction-three@0.4.0
  - @adatechnology/game-fluids@0.1.8
  - @adatechnology/game-fluids-three@0.1.8

## 0.6.0

### Minor Changes

- 572f2fa: Item thumbnails. `game-contracts`: `TestableItem.thumbnail?` (an image URL or inline `<svg…>` markup), optional and additive. `game-test-room`: `TestRoomItem.thumbnail` and `InspectInfo.thumbnail`; the room draws the picture above the name in the catalogue buttons, in the search results and in the inspector of the aimed item, as a CSS mask over the text colour (a one-colour SVG follows the theme, tones go in opacity; an item without a thumbnail shows its name only).

  `game-weapons-three`: a thumbnail for every weapon of the arsenal and for the explosives that stand in the world. `assets/weapon-svg/generated/` holds a side-profile silhouette of the 3D model of each one (4:1, `currentColor`, deterministic, about 2 KB each), `commons/` the outline of a freely licensed Wikimedia Commons drawing where one was found (its own licence, see `LICENSE-NOTE.md`, `CREDITS.md` and `manifest.json`); `WEAPON_THUMBNAILS`, `weaponThumbnailUrl(id, base?)` and `DEFAULT_THUMBNAIL_BASE` resolve them (Commons first), and `createWeaponsTestModule({ thumbnailBase })` fills `TestableItem.thumbnail` (default `weapon-svg/`, `false` for none). The package now publishes `assets/`. The site build copies the folder to `site/dist/weapon-svg`.

### Patch Changes

- Updated dependencies [572f2fa]
  - @adatechnology/game-contracts@0.7.0
  - @adatechnology/game-destruction@0.4.2
  - @adatechnology/game-destruction-three@0.3.3
  - @adatechnology/game-fluids@0.1.7
  - @adatechnology/game-weapons@0.3.1
  - @adatechnology/game-fluids-three@0.1.7

## 0.5.0

### Minor Changes

- bd41a66: Accessories in the hands (T1.7.6 and T1.7.7). `game-contracts`: `ModuleHost.command(ToolCommand)` asks the tool in hand to fit or remove an accessory, toggle a light or laser, fold the stock, switch to the launcher under the barrel or change the stance, and answers `{ ok, reason?, seconds? }`; `HostTool` gains `attachments`, `stock`, `suppressed`, `underbarrelActive`, `mass` and `aimSeconds`, and the `shot` event carries `suppressed`. All additive. `game-test-room` runs the command by the rule of `game-weapons` (the room is the bench: any accessory goes on) and reports what the tool carries.

  `game-weapons-three`: the model records where accessories go (`parts.frames`), what ships on the weapon (`parts.fittings`) and the stock meshes, without changing the default scene (the 77 gallery hashes stay). `rigStock` and `rigUnderbarrel` add the stock pivot (folds by `foldAxis` or slides in by `length - lengthCollapsed`) and the launcher pivot after the build. `fitAttachmentModels(model, fitted, kit, { catalogue, overrides, raycast })` draws the accessories on the wrapper: ports of the gallery (optics, rail, bipod, brakes, drum, belt box) and creations (suppressors, compensator, grip, light with a real `SpotLight`, laser with beam and dot, M203/GP-25/AG36, ammunition backpack, tripod, sling, magazines); `createWeaponsTestModule({ attachmentModels })` and `createWeaponFx({ attachmentModels })` replace or add builders. New clips (`stock_*`, `toggle`, `reload_ugl`, `shot_ugl`) and sounds (`stock_fold`, `light_click`, `attach`); suppressed shots use `computeShotSound({ suppressed })`. `FxLayers` gains `attachments` and `beams`. New dependency: `@adatechnology/game-interactables-three` (the cord of the sling and the belt).

  The weapons area has an accessory bench: one choice per mount of the weapon in hand (only what the rule accepts), the keys L (light), K (laser), V (stock; the room's kick where the weapon has no stock that moves) and U (launcher under the barrel), and the right mouse button aims through the optic where the weapon fires. The interactables test page also carries the weapons module.

- 16c1453: Accessories and stocks, types first (T1.7.1). `game-weapons` gains `attachment-types` (`AttachmentDef`, `MountDef`, `StatModifier`, `FittedAttachment`, `StockDef`, `WeaponSnapshot`), the optional `WeaponDef.mounts`, `fitted` and `stock`, the phases `fit`, `stock` and `switch`, the rule events `attachment`, `toggle`, `stock` and `underbarrel`, and `TriggerResult.suppressed` (also on the `shot` event). Nothing existing changes.

  `game-contracts` gains the `HostEvent`s `attachment`, `toggle`, `stock` and `underbarrel` and the clips `TOOL_CLIP.STOCK` (variants `fold`, `unfold`, `collapse`, `extend`) and `TOOL_CLIP.TOGGLE` (`on`, `off`); `toolAnimationStep` maps `stock` and `toggle`. BREAKING for exhaustive switches over `HostEvent`. The test room reports the new events to modules.

  Data (T1.7.2): `data/attachments.json` (30 accessories: suppressors, brakes, optics, grips, bipod, lights, laser, magazines, barrels, sling, ammunition backpack, tripod, grenade launchers), generated by the catalog tool from the Arsenal §11 lines and `decisions.json`; `firearms.json` gains `mounts`, `fitted` and `stock` per weapon (from the Gallery options plus the muzzle `threads`, `mountNotes`, `stocks` and `integral` decisions) and the length with the stock in for the seven weapons the Arsenal sheet lacks.

  Rule (T1.7.3): `resolveLoadout` and `canFit` (with the `isCompatible` plugin), `WeaponState.fit`, `remove`, `toggle`, `setStock`, `setStance`, `snapshot` and `arsenal.restore`, `aimSeconds` and `mass`. Effects apply in the order set, add, mul with the factory parts taken back out (a weapon without changes runs exactly as before). A suppressed pull sets `TriggerResult.suppressed`; a home-made suppressor breaks at a shot drawn from a salted stream. New rules `rules.attachments` (fit seconds 2/15/30, switch seconds, speed of sound), `rules.aim` (`hipSpread` is 1 in the SDK: the Arsenal's ×6 is a configuration) and `rules.stock`; `ArsenalOptions` gains `attachments`, `patch.attachments`, `remove.attachments` and `isCompatible`. `TriggerResult.status` gains `busy` (an accessory or the stock is being worked on).

  Launchers under a barrel (T1.7.4): the accessories `m203`, `gp_25` and `ag36` name a launcher weapon (`category: 'launcher'`, `tags: ['underbarrel']`) added to `launchers.json`, with the new reload family `underbarrel` (`breech_open`, `round_in`, `breech_close`) and the explosive `vog_25`. A weapon with one fitted has `underbarrel` (a second `WeaponState` with its own ammunition, the M79 launcher rule), `underbarrelActive` and `useUnderbarrel(on)` (phase `switch`); `trigger` and `reload` go to the launcher while it is on and `drain()` carries its events. `ReloadFamily` and the launcher action `family` gain `underbarrel`.

  BREAKING for code that implements the interfaces (not for callers): `WeaponState` gains the required members `attachments`, `mass`, `aimSeconds`, `suppressed`, `stock`, `underbarrel`, `underbarrelActive`, `canFit`, `fit`, `remove`, `toggle`, `setStock`, `setStance`, `useUnderbarrel` and `snapshot`, and `Arsenal` gains the required `attachments`, `canFit` and `restore`; a fake or a wrapper of either has to add them. Taking off a launcher keeps its rounds for that accessory: fitting it again brings them back (grenades are conserved).

### Patch Changes

- Updated dependencies [86b68d7]
- Updated dependencies [bd41a66]
- Updated dependencies [16c1453]
  - @adatechnology/game-weapons@0.3.0
  - @adatechnology/game-contracts@0.6.0
  - @adatechnology/game-destruction@0.4.1
  - @adatechnology/game-destruction-three@0.3.2
  - @adatechnology/game-fluids@0.1.6
  - @adatechnology/game-fluids-three@0.1.6

## 0.4.0

### Minor Changes

- a569662: BREAKING for exhaustive switches over `HostEvent`: a dud round is now its own `{ type: 'misfire', weapon }` event instead of a `shot` with `shots: 0`, so `shot` always carries one or more projectiles. `toolAnimationStep` maps `misfire` to the misfire clip, `toHostEvent` emits it, and the viewmodel, the box effects and the sounds no longer have to test for `shots === 0`.

  `ModuleHost.configureTool(settings)` takes `Readonly<Record<string, string>>` keyed by the id of the module's control (`condition`, `ammo_quality` for the weapons area; before it was `{ condition?, ammoQuality? }`). The test room applies the ids it knows and ignores the rest.

- 9666008: Cooking a grenade: a throwable with a timer fuse takes the pin out on the pull and is thrown on `release(origin?, direction?)`, which now returns the throw with the fuse that is left (`WeaponState.release` returns `TriggerResult | null`, and `WeaponState.cooking` says a pin is out); holding past the fuse sets it off in the hand (`Use` `throw` with `inHand`, and `cooked` for the seconds held). Impact, remote and wire throwables, and a long-fuse dynamite, still act on the pull. The rule emits `{ type: 'cook', phase: 'start' | 'throw' | 'burst', fuse }`.

  BREAKING for exhaustive switches over `HostEvent`: the test room reports the same `cook` event to modules, and `toolAnimationStep` maps it to the new `TOOL_CLIP.COOK` clip (started with the fuse as `duration`, finished on throw or burst). The room throws what is being cooked on release (and when the tool changes).

  Fuses: `ExplosiveDef` gains `fuseRange` (sampled per throw from a stream of its own, so the spread is not moved: the flashbang is the M84 delay of 1.0 to 2.3 s) and `fuseLength` with `burnRate` and `burnTolerance` (the dynamite is 0.03 m of safety fuse at 131 s/m ±10%). `WeaponState.setFuseLength(metres)` and the area's `fuse_length` control set a longer one; from `rules.explosives.placeFuseFrom` (10 s) the explosive is set down lit instead of thrown. `nominalFuse` and `sampleFuse` are exported, and `checkArsenal` reports a bad fuse number.

- 9666008: Trip wire: `ExplosiveDef.tripwire` (`length`, `angleDeg`, `height`; default in `rules.explosives.tripwire`, 10 m ahead and 0.15 m above the charge, derived because no source gives the M18A1 kit length) is carried by the `place` use of a charge with the `wire` trigger (the Claymore), and `tripwireSegment(use)` gives the segment to stretch. The test room draws the wire (`charge_wire`), puts a marker (`charge_marker`) where any charge was set down and sets the charge off when a body (the player, an object of the room) crosses the wire; bodies already on the wire when it was set are let through until they step off. The Y key now fires only the charges for the remote detonator.
- f4da1a6: The test room throws grenades, launches rockets and sets charges down through `ExplosiveBody` of `game-weapons`: the fuse counts from the throw, an impact before the arming
  distance is a dud, the Claymore only reaches its cone (`blastEffect`), the blast behind a launcher is counted (`backblastEffect`) and the player's own zone is logged. Y
  detonates the charges set down. `HostEvent` gains `explosion` (thrown, set down or a part of the world, with the point, energy, reach and cause) for modules that play the
  sound, and `ModuleHost.configureTool({ condition, ammoQuality })` sets the wear of the tools and the quality of their ammunition from a module's bench.
- dc1fbbb: `setTool` plays the draw of the rule (the tool answers `drawing` until it is over), so a script that equips and fires at once needs to wait: new `room.waitUntilReady(maxSeconds?)` advances frames until the tool in hand has no phase and returns the seconds waited. The built-in scenarios use it instead of a fixed 0.4 s.
- c0fcb62: Animation contract for the tool in hand. `HostEvent` gains `cycle`, `stage` and `feed`, and `tool`, `reload` and `clear` carry the seconds the rule gave
  the phase (`duration`, from the weapon `phase`) and the reload `kind`. `game-contracts` adds `toolAnimationStep` (event to move: `play`, `sync`,
  `finish`), `TOOL_CLIP`, the renderer-free `createToolClipPlayer` (scales a clip to the duration of the rule, moves a `ToolRig`, fires clip events, jumps
  to the marker of a reached stage), `scaleClip`, `sampleClip` and `checkToolClips`. The test room now passes the whole weapon cycle to the host.
  Breaking for hosts that call `toHostEvent` directly: the third parameter is an options object (`{ recoil, phase }`).
- 95a9b9b: The weapons are the ones the Galeria 3D do Arsenal drew. `game-weapons-three` replaces the boxes with a port of the gallery builders (pistol, revolver,
  rifle, bullpup, P90, break action, M2, rocket launchers, flamethrowers) for the 78 weapons in `data/models.json`, checked node by node against the page by
  `tools/golden` (the .50 BMG bullet is the only difference: 12,7 mm real against 13,0 in the page), with a cartridge and a case per calibre from its
  dimensions, worn-metal conditions (`new`, `used`, `worn`, `rusty`) and named parts. The weapon in the hands plays clips for the tool-animation
  contract of `game-contracts`: fire, burst, slide and bolt cycle, jam (stovepipe, double feed, failure to extract, misfire), clear, safety lever and the seven
  reloads (magazine swap, tube, top load, revolver, break action, belt, launcher and flamethrower), timed by the seconds the rule gives, with casings, spent
  cartridges, magazines, muzzle flash, heat glow and smoke from a seeded generator. The generic archetypes keep their low-poly prop. The test area lays all 117
  weapons and tools on up to six counters, asleep, each as one rigid body of its measures. `game-test-room` turns the jams of the weapon rule on again, calls
  `draw()` when a tool is picked up (the trigger answers `drawing` for the rule's draw time), and binds X to clear a jam and B to the safety.

### Patch Changes

- 5e3b47a: The projectiles, charges set down and the blast behind a launcher moved out of `room.ts` into `explosives.ts` with an injected context. A thrown item that names no explosive now blasts through the same function as every other (explode log entry, host `explosion` event, player share and fire), and its flight uses `rules.explosives.gravity` instead of a fixed 9.81.
- 85ac930: The tool clip player carries the remainder of a frame into a repeated round that leaves its delay in the middle of it (`time += dt - delay`), so the pose no longer depends on the frame step; `scaleClip` no longer yields NaN for a clip of no duration and `checkToolClips` reports one. Noise bursts of the weapon audio start where they can play whole in the 1.5 s buffer. The cone of a directional charge reaches an object by its bounding box instead of its origin.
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
- Updated dependencies [04929d4]
- Updated dependencies [76ae86f]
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
  - @adatechnology/game-destruction@0.4.0
  - @adatechnology/game-destruction-three@0.3.1
  - @adatechnology/game-contracts@0.5.0
  - @adatechnology/game-weapons@0.2.0
  - @adatechnology/game-fluids@0.1.5
  - @adatechnology/game-fluids-three@0.1.5

## 0.3.0

### Minor Changes

- 71fb367: Module bench: a `TestableModule` can declare `controls` (number, boolean, choice, action), `layers` and `metrics` as data, checked by
  `checkBench`; the host lends a `ModuleBench` (`host.bench`) with the values, the changes, `patch` and `look`. Tool events gain the generic
  cycle names `mode`, `fault`, `clear` and `safety`, and `shot` carries `rounds` and `mode`; `HostTool` may report `mode`, `fault`, `safety` and
  `heat`. The test room keeps a bench per module, draws it in a new panel (controls, layers, counters with budget bars, and a line of room
  counters: fps, frame time, draw calls, triangles, objects, fragments, particles, decals), exposes `room.bench()` and `room.metrics()`, encodes
  the state for a page URL (`bench` option, `encodeBenchState` / `decodeBenchState`), emits `mode` on Q, and detaches a module before attaching
  it again.

### Patch Changes

- 1920f22: `DestructionRenderer.explode(point, energy, radius)` draws a blast that has no exploding part (flash, fire, smoke, light, sound and a shove on pieces in range). `world.explode` emits no event, so a grenade used to leave only debris; the test room now calls the new method when a thrown explosive detonates.

  `explode` is a new **required** member of the `DestructionRenderer` interface: any implementer of the interface (a custom renderer, a test double) must add it.

- Updated dependencies [1920f22]
- Updated dependencies [71fb367]
  - @adatechnology/game-destruction-three@0.3.0
  - @adatechnology/game-contracts@0.4.0
  - @adatechnology/game-destruction@0.3.2
  - @adatechnology/game-fluids@0.1.4
  - @adatechnology/game-weapons@0.1.4
  - @adatechnology/game-fluids-three@0.1.4

## 0.2.0

### Minor Changes

- 6022fe5: Test environments per catalogue group: `openArea(group)` (and the `area` option) clears the room and lays a group in rows, or lays a loaded
  module by its own `area`, with resting surfaces and asleep props. The room is now a `ModuleHost`: modules get the scene, the camera and the
  tool events (shot, reload start and end, empty) through `attach`. The catalogue has a search across every tab and the tests panel a search too.

### Patch Changes

- Updated dependencies [6022fe5]
  - @adatechnology/game-contracts@0.3.0
  - @adatechnology/game-destruction@0.3.1
  - @adatechnology/game-destruction-three@0.2.1
  - @adatechnology/game-fluids@0.1.3
  - @adatechnology/game-weapons@0.1.3
  - @adatechnology/game-fluids-three@0.1.3

## 0.1.3

### Patch Changes

- 463c9cc: Thin brittle shells that shatter now break on the first bullet. For materials with `fracture: 'shatter'` (glass, ceramic) ballistic damage is multiplied by the same `fragility(ductility, thickness)` factor that blunt hits already used: a 9 mm (about 500 J) now shatters a 4-6 mm window pane in one shot (a 5 kg pane took 6 before), a 2 cm glass block takes 4 (15 before) and a 5 cm block 8 (38 before). Ductile materials, shells 2 cm or thicker (factor up to x4.7 only for glass) and `crumble` materials such as tempered glass are unchanged apart from the thickness term. The test room scenario `glass_shatters` now expects the first shot.
- Updated dependencies [4573613]
- Updated dependencies [4babeca]
- Updated dependencies [463c9cc]
- Updated dependencies [5603151]
- Updated dependencies [d913ace]
  - @adatechnology/game-destruction-three@0.2.0
  - @adatechnology/game-contracts@0.2.0
  - @adatechnology/game-destruction@0.3.0
  - @adatechnology/game-fluids@0.1.2
  - @adatechnology/game-weapons@0.1.2
  - @adatechnology/game-fluids-three@0.1.2

## 0.1.2

### Patch Changes

- Updated dependencies [cbcbd82]
  - @adatechnology/game-destruction@0.2.0
  - @adatechnology/game-destruction-three@0.1.2

## 0.1.1

### Patch Changes

- 930b9ab: Add `checkSpec` to game-contracts; `loadModule` runs it for every item with a spec (given, a function, or derived) and logs ✓/✗/⚠ lines.
- 3a094cc: Add the `kick` and `shove` melee tools (pt-BR "chute" and "empurrão") to the arsenal and the default loadout; in the test room V kicks whatever tool is selected, and a `kick_detaches_leg_via_tool` scenario covers the hotbar path.
- fd82f4a: `world.nearestJoint(objectId, point, maxDistance?, tool?)` takes an optional tool kind and then returns the nearest joint that tool can undo (falling back to the nearest joint of any kind only if none qualifies), so a wrench aimed at a wheel picks the hub bolt instead of the tyre clip. The test room's disassemble tool now passes its tool kind.
- 632a45a: Add `DestructionWorld.setPartPose` (and the optional `DestructibleImpl.setPartPose`) so animated parts keep their collision and raycast shape in sync; the test room calls it for every animated part.
- 9275cc1: `log.download` now works inside a claude.ai Artifact through the `downloads` capability (declined saves are logged as `export_cancelled`), and "Copy JSON" falls back to a selected textarea without `navigator.clipboard`.
- d6c453a: Add `room.pause()` / `room.resume()` / `room.paused` (the simulation stops, the UI and log stay) and `room.walk(to, seconds)` to walk the player along a straight line during subsequent steps and frames.
- Updated dependencies [930b9ab]
- Updated dependencies [cb132c2]
- Updated dependencies [745e342]
- Updated dependencies [cc23a66]
- Updated dependencies [d727a0c]
- Updated dependencies [f1e3349]
- Updated dependencies [3a094cc]
- Updated dependencies [5954706]
- Updated dependencies [fd82f4a]
- Updated dependencies [632a45a]
- Updated dependencies [308a258]
- Updated dependencies [2363a12]
  - @adatechnology/game-contracts@0.1.1
  - @adatechnology/game-destruction-three@0.1.1
  - @adatechnology/game-destruction@0.1.1
  - @adatechnology/game-weapons@0.1.1
  - @adatechnology/game-fluids@0.1.1
  - @adatechnology/game-fluids-three@0.1.1

## 0.1.0

### Minor Changes

- 1691ef2: New package `@adatechnology/game-contracts` (global `GameContracts`, no runtime dependencies): the destruction contract (`DestructibleImpl`, `IMPACT_CONTRACT`, `checkDestructible`, `checkHit`, hits, events, state), weapons (`Shot`, `Use`, `shotToHit`), fluids (`ContainerSpec`, `LiquidId`, `ItemUseDef`), item animations (`AnimationClipSpec`, `checkAnimation`) and the `TestableModule` a module hands the test room. The destruction, destruction-three, weapons, fluids and test-room packages depend on it and re-export the moved types, so existing imports keep working; their IIFE bundles now include the contracts. `game-test-room` gains `room.loadModule(module)` (items under the module group, scenarios as buttons, contract checks written to the log), `room.playAnimation` / `room.animations()` with an animations panel, and `TestRoomItem.impl` / `animations`. `game-destruction`: collapse events are computed after all losses (never for a broken part), brittle thin parts break from drops (`fragility`), and `checkDestructible` takes its material ids from the built-in table. `game-destruction-three`: `hardLanding` syncs the transform before the hit and `Piece.localCenter`. `game-fluids`: tap API (`addTap`, `setTap`, `removeTap`, `taps`, `tap` event).
- 82479e5: Initial release (0.1.0): a first-person three.js test room with a destructible target wall, table and shelf, tools from the arsenal, carrying and throwing, fluid items, a catalogue panel, an inspector, a behaviour log (JSON, NDJSON, text) and 21 scripted scenarios, with an `en` / `pt-BR` locale table.

### Patch Changes

- Updated dependencies [1691ef2]
- Updated dependencies [5feff74]
- Updated dependencies [0256a5b]
- Updated dependencies [e51b909]
- Updated dependencies [b4c7f81]
- Updated dependencies [5f99ace]
  - @adatechnology/game-contracts@0.1.0
  - @adatechnology/game-destruction@0.1.0
  - @adatechnology/game-destruction-three@0.1.0
  - @adatechnology/game-weapons@0.1.0
  - @adatechnology/game-fluids@0.1.0
  - @adatechnology/game-fluids-three@0.1.0
