# @adatechnology/game-crowd

## 0.9.4

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-characters@0.9.1

## 0.9.3

### Patch Changes

- Updated dependencies [38f41a9]
- Updated dependencies [85de81b]
  - @adatechnology/game-characters@0.9.0

## 0.9.2

### Patch Changes

- Updated dependencies [f1b2da2]
  - @adatechnology/game-characters@0.8.0

## 0.9.1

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

## 0.9.0

### Minor Changes

- ef6ce5a: Esbarrões: causa `bump` em `fallOf`/`staggerOf` (`bumpOf`: impulso inelástico entre os dois corpos pelas massas, velocidade de fechamento, ângulo do contato e base de cada um; quem esbarra também sente; números escolhidos em `BUMP_RULES`): ombro raspado andando é um tranco do tronco que o corpo atravessa andando, esbarrão mais forte reusa o limiar e os passos do empurrão (1 a 3 passos) ou a queda dele. `createPedestrianFlow` no game-crowd: pedestres com destinos cruzados numa rua, olhar à frente e desvio (separação da horda), lapsos de atenção que geram esbarrões, quem levou olha e às vezes encara; `kinds` e `behaviour` são o ponto de extensão para hordas, tipos de zumbi e correria. Novo tipo de worker `characters.stepping-keys` (passos de cambaleio fora do quadro). Sala do boneco: bancada "Rua: pedestres (esbarrões)" 10/30/60 no modo jogar, o jogador atravessa andando ou correndo (`play.pushPlayer`), medição 10/30/60 em `docs/desempenho-pedestres-esbarroes.md`.
- 64cc021: O boneco vira peça de runtime: `createPlayerMannequin` (o corpo do jogador sem sala de teste), `createMannequinHorde` (a horda do `game-crowd` desenhada como bonecos na GPU, com corrida, golpe ao alcance e a queda do nocaute ao morrer) e `createOffFrame` saem de `./testing`/`test-area`; `CrowdLook.colors` leva o tom de pele ao bake. `game-crowd` ganha `CrowdOptions.hunt` (`always`: a horda caça o alvo onde ele estiver; `minChaseSpeed`: corre). `game-characters-undead` ganha `UNDEAD_MANNEQUIN_LOOKS` (cores do morto-vivo por sexo).
- ac0e219: Tiro na horda e sobreviventes armados. O `game-crowd` ganha `rayHitCrowd`/`shootCrowd`/`shootThrough`: o raio do tiro para no primeiro corpo da multidão antes do mundo (cilindro em pé ou deitado, região pela altura do acerto), o dano vem da energia do calibre na distância (`pointsFromEnergy`) e o corpo morto cai e fica no chão; sem corpo no caminho, o tiro segue para `world.shoot` da destruição. `createSurvivors` faz o NPC armado: escolhe o zumbi vivo mais perto no alcance e na linha de visada, mira, atira com a arma do `game-weapons` (cadência, rajada, recarga, munição) pelo mesmo caminho do tiro do jogador, recua sob ordem, limpa a pane da arma (`clearFault`), atira também no zumbi parado logo além do alcance (`stalledMargin`) e morre mordido. O monte de mortos ganha ângulo de repouso: o morto empilhado mais de 0,3 m acima de uma célula vizinha escorrega para ela, e a fila de mortos de uma horda vira rampa que se sobe, não uma crista de 1,6 m que segurava a horda atrás dela (dois hashes fixados de `game-crowd` mudam por isso). O `game-weapons-three` ganha `createFirearmInHand` (arma de fogo no corpo em terceira pessoa, coronha no ombro e cano na mira, postura de lado `blade` para a mão de apoio alcançar o guarda-mão) e o `game-characters-three` ganha `createSurvivorBodies`, `MannequinAvatar.setHeld` e `HeldTool.placed`/`blade` (ferramenta posta no corpo, as duas mãos alcançam as empunhaduras por IK). O `game-vehicles-driving` exporta `flyAlong` para voar um `FlightPath` já montado. O tiro visível: `createTracers` sai da sala de testes para o `game-render-three` (a sala e a batalha usam o mesmo, §17). A arma na mão ganha `setView` (em primeira pessoa a arma vai para a linha de visada, as duas mãos nela) e `update(dt, {fired, reloading})` (coice para trás e para cima a cada tiro, mão de apoio no carregador na recarga, braços por IK, §18); `HeldTool.update` repassa o movimento e `createSurvivorBodies` agacha metade dos sobreviventes atrás da barricada e todos na recarga e na pane (`crouchers`). O alcance da mordida do sobrevivente (`SURVIVOR_DEFAULTS.reach`) passa a ser o `attackRange` da horda (1,15 m; era 0,85 m). Horda variada: `HordeLook` ganha `stature`, `build` e `clothes` (cada tipo é um assado e seus lotes, poucas chamadas de desenho por tipo); `MannequinClothes` pinta camisa e calça como regiões de cor da pele do manequim (tronco e braço; pelve e pernas), com rasgos em manchas (`torn`), sem vértice novo. `UNDEAD_MANNEQUIN_LOOKS` passa a ter dez corpos (os dois sexos, estaturas e compleições, nove cortes e cores de cabelo e careca, tons de pele claros a escuros sob a palidez, roupas da paleta dos civis do jogo) e as juntas em tom escuro da própria pele, não mais o vermelho que lia como pulseira. O `game-crowd` ganha `targetBody` (raio do corpo do alvo; 0 por padrão, a horda do jogo original): com ele, nenhum agente fica dentro do corpo do alvo, que deixa de ser empurrado rua abaixo e a câmera em primeira pessoa não entra nas cabeças. `createSurvivors` passa a usar a grade de caminhada da multidão (`crowd.grid`): o sobrevivente nasce, é mandado e anda só em chão livre (corpo de `body` 0,3 m fora de carro, parede e barricada; desliza ao longo do obstáculo) e ganha o membro `manual` (o jogador conduzido pelo host). O sobrevivente que não se aproxima do ponto por `giveUp` segundos (preso contra um carro) desiste dele e luta de onde está. A escolha do alvo gasta no máximo `sightChecks` raios do host por passo (repartidos entre os sobreviventes; quem fica sem continua no passo seguinte de onde parou), sem alocar por escolha.
- 0828bf6: Quem levanta na horda fica de pé onde o levantar o deixou, virado para onde ficou, e só então se vira para o alvo pelo giro da multidão: antes o desenho desfazia o giro (180 graus de costas, 90 de lado) e o deslocamento (até 0,5 m) em 0,2 s, e um osso saltava até 1,3 m num quadro.

  Novos: `skeleton.KNOCKOUT_RISE_EXITS`, `skeleton.RiseExit` e `skeleton.movePose` em `game-characters`; a opção `balance.getUpExits` (padrão `KNOCKOUT_RISE_EXITS`; o agente para antes de uma célula bloqueada) e o evento `stand` em `game-crowd`. Quem desenha a horda com um levantar que termina no lugar passa as saídas zeradas.

- 54f4a66: A morte na horda. Quem morre já caído continua no chão, e quem morre levantando desaba da pose em que estava e no rumo em que estava, sem se erguer antes nem girar no chão. O morto de uma explosão é desenhado do estouro ao pouso (os corpos de `crowd.thrown`, vivos ou mortos) e chega ao chão já deitado. O lado da queda é escolhido uma vez pela multidão (`store.fallSide`, `Corpse.side`) e o cadáver é o mesmo depois que a câmera vira e volta.

  Novos: `fallSideOf`, `FALL_SIDE`, `FREE_SLOT` e `CARRIED_BODY` em `game-crowd` (`fallSideOf` segue exportado por `game-characters-three`); `identity`, `side`, `balance` e `balanceSeconds` em `Corpse`; `fallSide` e `landed` no store; `skeleton.tumblePose`, `skeleton.liftPose`, `skeleton.facePose`, `skeleton.tiltBetween` e o parâmetro `rootWeight` de `skeleton.mixPoses` em `game-characters`; `HordeCrowd.thrown` e `MannequinHorde.flightPoseOf`.

- 6215d9a: Levantar do chão sem paradas e girar no chão como quem rola. O corpo que vira de costas ou de lado para a barriga mantém a cabeça apontada para onde estava (antes girava 90 a 180 graus sobre o chão, como um ponteiro) e por isso levanta olhando para outro lado: quem põe o corpo de pé depois de um `*_get_up_*` soma `ground.endHeadingOf(animação)` ao giro do corpo. O jogador em terceira pessoa, os bonecos, a luta e os pedestres da sala já fazem isso.

  Novos: `ground.endHeadingOf`, `ground.turnBody`, `ground.axisOf`, `heading`/`axis` nas chaves de chão, a postura `fours_back`, `RISE_ONSET`, `RISE_PUSH_CARRY`, `FreeWalk.turned`; em `game-crowd`, `moveBy` recebe o giro (opcional).

  Em primeira pessoa (ou com a arma na mão) a vista gira junto com o corpo durante o giro no chão, em vez de ficar olhando para dentro do tronco, e volta suavemente no trecho final da subida, com o corpo virando junto: o jogador termina olhando para onde olhava antes da queda (somado o que o mouse mexeu). `createRiseView().step` recebe o `dt` do quadro.

  O pedestre que levanta virado só anda depois de estar a menos de 60 graus do caminho, e quem para para reclamar só se vira depois de de pé. `FreeWalk.turned` passa a não devolver nada e a partir da vista atual quando o corpo a seguia. `Player.update` da sala aceita o tempo do tombo à parte (parado na pausa). A rasteira em primeira pessoa só levanta a vista no fim da subida.

  Ao levantar, o lugar do jogador vai até onde o quadril ficou (`RoomViewControl.moveBy`, novo: anda pelo chão e para no que está no caminho) antes de o corpo voltar ao rumo, então ele fica de pé onde levantou, sem o salto de até 1 m nem o escorregão. Se uma parede segura o jogador, o corpo volta para o lado livre aos poucos. Funciona também nas áreas fora da borda da arena, numa sala com motor de física. Sala sem `moveBy` mantém o comportamento antigo. O pedestre virado por ter levantado continua virando antes de andar mesmo que os outros o segurem no meio do giro.

  Dívida conhecida: no empurrão de lado o ponto mais arrastado do corpo ainda soma 33,5 cm no giro (homem de 1,76 m; a meta era 30).

- e8165ee: O corpo da multidão reage ao tiro onde foi acertado. Antes o acerto só tirava vida: `damageWith` conhecia a região, mas não o ponto, a direção nem a força, então nada chegava ao desenho nem ao equilíbrio. Agora `shootCrowd` passa o impacto (`CrowdHit.impact`) e: a cabeça, o tronco, o braço ou a perna leva um tranco no sentido do tiro, somado ao clipe em curso e amortecido em menos de um segundo (`skeleton.flinchPose`), com a rajada limitada ao alcance das juntas; a força sai da energia e do momento do projétil, e nenhum corpo ganha velocidade com a bala; tiro pesado ou vários em pouco tempo fazem cambalear, perder ritmo ou cair (`FALL_CAUSE.SHOT`), e o tiro na perna derruba mais fácil; quem morre cai a partir da pose em que estava, para o lado do tiro. Liga por padrão só para acerto com `impact`; `createCrowd({ hitReaction: false })` desliga e `CrowdType.hitReaction` ajusta por tipo. O tranco é um exagero de leitura, para se ver a 20 m de frente, e não a física da bala (um projétil quase não move 75 kg): a força entre calibres segue a energia e o momento, o tamanho é escolha de desenho. Os pés ficam onde o clipe os tem; é a bacia que desce, só sobre a perna que carrega o corpo; quem está caído não cede a perna, encolhe para fora do chão.

  Muda o comportamento de quem já usa a multidão: para quem pode cambalear (`balance` ligado e `canFall`), um tiro com `impact` troca o atordoamento antigo (`hitStun`, parado) pelo cambalear, que começa parado pelo mesmo tempo e segue em `staggerSpeed` (que já não depende de `pressure`), e interrompe o golpe e a chamada; quem não pode cambalear (rastejante, tipo com `canFall: false`, multidão sem `balance`) continua com o atordoamento. Para voltar ao antigo: `createCrowd({ hitReaction: false })`.

  O formato do snapshot da multidão (`writeHordeSnapshot`/`readHordeSnapshot`) mudou: campos `hit*` e `flinch`, de 288 para 441 bytes por agente. Quem escreve e quem lê precisam ser da mesma versão; um snapshot gravado antes não serve.

  O efeito `impact_flesh` aceita a idade da infecção em `param`.

- 32f4776: Pedestres andam pelo motor de física e a rua deles é montada pelo game-kit-scene.

  - `createPedestrianFlow` (game-crowd) pede `physics: { loop }`: cada pedestre é uma cápsula que anda no mundo do host (`createCharacter`, sombra na camada `character`). O fluxo decide a velocidade (desvio, separação, borda da rua) e entrega a `moveCharacter` na fase `actors` do laço; o motor move, separa e o fluxo lê onde o corpo foi. Sai o integrador próprio (`agent.x += agent.vx * dt`) e o empurrão por posição. `flow.step(dt)` devolve os esbarrões dos passos que o laço deu; quem é dono do laço o avança. Novos: `dispose()`, `frameMs`, `PEDESTRIAN_DEFAULTS.height`, `strength`, `touch`.
  - Esbarrões da semente 1 (30 pedestres, 60 s): 25 → 16. Duas cápsulas nunca entram uma na outra: só se tocam apertadas na pele de 2 cm do motor, e a separação as vira antes.
  - `attachStreetStretch` e `drawStreetKerbs` (game-kit-scene, entrada própria `@adatechnology/game-kit-scene/stretch`): um trecho reto de rua sem mundo (asfalto do game-urban e a guia do `attachStreet`, que agora usa o mesmo `drawStreetKerbs`).
  - A sala de personagens recebe a rua da página (`streetGround`) e os pedestres andam na física da sala (`host.physics`).
  - Pedestre caído vira cápsula baixa (sem coluna invisível) e volta a ficar em pé ao levantar; o fim do cambaleio e o `moveBy` andam o corpo pelo motor (varrido, nunca dentro de outro) em vez de teleportar. Esbarrões da semente 1: 16 → 15.
  - `PlayerState.radius` (game-contracts, opcional; a sala de teste passa `PLAYER_RADIUS`): a rua usa o raio real da cápsula do jogador, e o jogador correndo volta a derrubar o pedestre.

### Patch Changes

- 04548c5: `corpsePlaceAt`: o corpo de quem morre correndo aparece (desenho e física) onde morreu e vai até onde o registro diz que ele fica.
- 217b308: A explosão empurra na direção da onda, não mais só na horizontal. `blastDirection` (novo, `game-contracts`) é um modelo de jogo inspirado no método da imagem: soma o impulso da onda direta (raio da carga ao alvo) e o da onda que o chão reflete, vinda da imagem da carga sob o chão com 0,8 da carga (fator 1,8 da UFC 3-340-02, cap. 2, para carga de superfície em chão comum; 2,0 em chão rígido). Carga no chão perto do corpo joga para cima (8 kg a 1 m: 48°); na altura do peito empurra de lado (14–22°); longe, varre rente ao chão. Limitação: na região de reflexão de Mach (longe de carga elevada) o modelo superestima a subida (cerca de 10° a 5 m de uma carga na altura do peito).

  - Carga acima do alvo empurra para baixo; num corpo apoiado essa parte vai para o apoio (`restingVelocity`): o corpo cai ou é esmagado onde está, sem velocidade para dentro do chão. Dentro da distância de contato (0,3 m) o empurrão encolhe em vez de virar de uma vez, sem salto quando a carga passa pelo alvo.
  - Carga enterrada é lida na superfície (`chargeOnGround`), no raio e na distância.
  - `knockOf` aceita `ground` opcional (padrão: altura dos pés). `blastShove` usa a mesma regra quando o alvo diz `ground` (a superfície em que ele se apoia) e `BlastShoveOptions` ganha `groundReflection`; sem `ground` a direção é a de antes.
  - **Semântica de `lift` mudou**: agora é somado ao y do vetor unitário 3D da onda (antes, ao horizontal "para longe"). O padrão de `DEFAULT_BLAST_IMPULSE.lift` (corpos) passou de 0,15 para 0; o de `DEFAULT_BLAST_SHOVE.lift` (objetos soltos) continua 0,3.
  - A velocidade de uma carga até a altura do peito é a mesma de antes (`blastBodySpeed` no peito); acima, perde a parte que vai para o chão.
  - A multidão passa o chão de cada pessoa; o renderer de destruição passa a superfície sob cada peça ou móvel apoiado (terreno, topo fixo ou peça), e nada para uma peça no ar.

- e9f4b62: O sobrevivente morto cai com a queda de nocaute do SDK, para o lado do ataque (`Survivor.blowX`/`blowZ`), a partir da pose e da altura em que está (agachado, não levanta para cair), e fica na pose final dela. Antes ia de em pé a deitado em 0,2 s, pela mistura para o clipe de deitar.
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
- Updated dependencies [3de5b97]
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
- Updated dependencies [c402610]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [e8165ee]
- Updated dependencies [0e53851]
- Updated dependencies [636b05b]
- Updated dependencies [32f4776]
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
  - @adatechnology/game-physics@0.14.0

## 0.8.30

### Patch Changes

- Updated dependencies [9b0e62d]
- Updated dependencies [a5a7694]
  - @adatechnology/game-characters@0.5.0

## 0.8.29

### Patch Changes

- Updated dependencies [7604642]
- Updated dependencies [de8c3e4]
- Updated dependencies [27b8380]
  - @adatechnology/game-characters@0.4.0
  - @adatechnology/game-contracts@0.62.1

## 0.8.28

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-characters@0.3.2

## 0.8.27

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-characters@0.3.1

## 0.8.26

### Patch Changes

- Updated dependencies [cd62457]
  - @adatechnology/game-characters@0.3.0

## 0.8.25

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-characters@0.2.53

## 0.8.24

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0
  - @adatechnology/game-characters@0.2.52

## 0.8.23

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-characters@0.2.51

## 0.8.22

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-characters@0.2.50

## 0.8.21

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-characters@0.2.49

## 0.8.20

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-characters@0.2.48

## 0.8.19

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-characters@0.2.47

## 0.8.18

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-characters@0.2.46

## 0.8.17

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-characters@0.2.45

## 0.8.16

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-characters@0.2.44

## 0.8.15

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-characters@0.2.43

## 0.8.14

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-characters@0.2.42

## 0.8.13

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
  - @adatechnology/game-characters@0.2.41

## 0.8.12

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-characters@0.2.40

## 0.8.11

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-characters@0.2.39

## 0.8.10

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-characters@0.2.38

## 0.8.9

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-characters@0.2.37

## 0.8.8

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0
  - @adatechnology/game-characters@0.2.36

## 0.8.7

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-characters@0.2.35

## 0.8.6

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0
  - @adatechnology/game-characters@0.2.34

## 0.8.5

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0
  - @adatechnology/game-characters@0.2.33

## 0.8.4

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0
  - @adatechnology/game-characters@0.2.32

## 0.8.3

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0
  - @adatechnology/game-characters@0.2.31

## 0.8.2

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0
  - @adatechnology/game-characters@0.2.30

## 0.8.1

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0
  - @adatechnology/game-characters@0.2.29

## 0.8.0

### Minor Changes

- 9e25290: feat(crowd): `createAgentBodies` (cápsulas cinemáticas dos agentes no motor) e `createDoorBodies` (porta que cede por junta); `@adatechnology/game-physics` passa a dependência.

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0
  - @adatechnology/game-characters@0.2.28

## 0.7.2

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-characters@0.2.27

## 0.7.1

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-characters@0.2.26

## 0.7.0

### Minor Changes

- 2e803a4: Zumbis não atravessam mais paredes: as casas publicam paredes do térreo, muros, grades, portas e portões (`createHouseNavObstacles`, contrato `NavObstacleSource`) e a horda os grava na sua grade (`bindNavObstacles`). Contornam a parede, entram por porta ou portão aberto e pelo buraco de uma explosão, e batem na porta fechada até quebrá-la (a casa a mostra aberta).

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-characters@0.2.25

## 0.6.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-characters@0.2.24

## 0.6.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-characters@0.2.23

## 0.6.0

### Minor Changes

- f1c7229: Coordenador de workers do SDK (`game-workers`): quantidade automática pelos núcleos ou por configuração, faixas `sim`/`build`/`background`, prioridade e prazo em quadros, fallback no quadro principal com os mesmos bytes, navegador e Node. Contratos em `game-contracts`. A física da multidão roda como a residente `crowd.physics` quando o jogo passa `physics.workers`.
- b37d94f: Spec 010, fases 1 e 3: passo fixo único e filas no prazo do quadro.

  - `game-physics`: `PhysicsLoop.stepFixed(steps)` roda passos inteiros vindos do agendador (`step(dt)` continua, com o próprio acumulador). **Quebra para quem implementa `PhysicsWorld`:** o membro `readActiveBodies(out)` passa a ser obrigatório (devolve só os corpos acordados).
  - `game-physics-jolt`: implementa `readActiveBodies`.
  - `game-render-three`: `createStaticBatchQueue` e a opção `queue` dos lotes estáticos, para o orçamento do quadro drenar a junção dos lotes.
  - `game-fluids-three`: `FilmManager.deferredQueue()`, a fila do filme de líquido no prazo do quadro; o tempo devido de um grid que sai é esquecido junto com ele.
  - `game-crowd`: o campo de fluxo passa a andar em células por passo (`cellsPerStep`) por padrão, não pelo relógio; `flow.ms` vale 0. Mesmo resultado em toda máquina.
  - `game-destruction-three`: `DestructionRenderer` ganha `interpolate`, `present`, `restoreStepPose`, `markMoved` e `deferredQueues` (desenho interpolado entre passos e filas registradas no orçamento); uma peça segurada pelo host (empurrar, carregar) é lida mesmo com o motor a dando como dormindo.
  - `game-test-room`: opção `frameTargetMs` (prazo do quadro); a pose do passo volta antes da fase `input`, para empurrar e carregar escreverem na pose do passo, não no desenho misturado do quadro anterior.
  - `game-destruction`: uma operação que lança exceção não passa estrutura e `detach` pela metade para a seguinte.

- 631d9d0: Thread de simulação (spec 009, T22): `installSimThread`, `startSimThread` e `runSimInline` no `game-workers`, com memória compartilhada sem espera na página (buffer triplo de retratos e anel de comandos); `SimModule` no `game-contracts`; a horda como módulo (`hordeSimModule`) no `game-crowd`; a bancada da multidão com `hordeThread`. `run` de uma categoria `sim` sem worker roda no quadro principal (a thread de simulação aguarda os jobs).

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
  - @adatechnology/game-characters@0.2.22

## 0.5.4

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-characters@0.2.21

## 0.5.3

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-characters@0.2.20

## 0.5.2

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-characters@0.2.19

## 0.5.1

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-characters@0.2.18

## 0.5.0

### Minor Changes

- 99183cb: Pushing, as in the real world. A pushed piece that meets a loose one shoves it along when the legs beat the frictions of the whole row (`canPush`, `pushSpeedFor` and `pushAccelerationFor` take a row; `FurniturePush.setLoad`), and locks when they do not. Dragging scratches the floor by its material (`dragMarks` in `FurniturePushRules`, `dragMarkFor`): wood and tile scratch, concrete scuffs, dirt and sand furrow, carpet and grass keep no mark; the scratch is a persistent `scrape` mark of `game-vfx` (`VfxWorld.scrape`, at most `SCRAPE_LIMIT`, the oldest leaving first), drawn instanced by `game-vfx-three`. Civilians walk round a piece of furniture along its face instead of shoving it (`crowd.movableAt`, `bodyRadius`), and `flee` starts its own stuck count. A liquid spilled on a table top goes with the pushed table (`FluidWorld.moveSurface`). `world.sweepBox` ignores a list of objects.
- 1dea1ac: Pushing furniture with what rests on it, and being shoved by a horde. The push now speeds up as a person does (`accel` in `FurniturePushRules`: the force left over the friction over the mass, at most 1.5 m/s², braking at 3 m/s²), so a cup on a pushed table rides along, and a sudden stop (the piece hits something, or the player lets go) throws what rests on it forward with the speed it had (`slipsOnTop`, `frictionFor`, `pushAccelerationFor`; each step reports `velocity`, `acceleration` and `stoppedFrom`). The agents of a crowd stop at the faces of the host's movable furniture (`crowd.setMovables`), lean their force on it with the arms out and the body forward (`numbers.shoveForce`, the look's `shoveLean`), and their forces add up (`crowd.shoves`); the host moves the piece at the speed that force gives it (`ModuleHost.movables` and `ModuleHost.shove`). The test room's table is pushable, carries what rests on its top and adds its mass to the push; a module's bodies shove what the player can push, a piece too heavy for one of them moves for three, and a shoved piece stops at the player. The crowd bench has a `furniture_shove` scene.

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-characters@0.2.17

## 0.4.7

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-characters@0.2.16

## 0.4.6

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-characters@0.2.15

## 0.4.5

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-characters@0.2.14

## 0.4.4

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-characters@0.2.13

## 0.4.3

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-characters@0.2.12

## 0.4.2

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-characters@0.2.11

## 0.4.1

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-characters@0.2.10

## 0.4.0

### Minor Changes

- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-characters@0.2.9

## 0.3.0

### Minor Changes

- 81af508: The default walk cadence range of the personality is 0.85 to 1.15 (it was 0.88 to 1.12), so a group of nine neighbours differs in step by a coefficient of variation of 0.056. A crowd with `personality` on and no explicit `cadence` walks differently from before; pass `cadence: [0.88, 1.12]` for the old numbers.
- 302a2dc: A dense horde with physics, off by default and then the horde of the game bit for bit: bodies that push each other (inelastic impulse and a position correction that never adds energy), a pressure field that moves one hop per fixed step (a file of N agents against a wall gives its front N times the drive), a balance machine (standing, staggering, fallen, getting up, thrown) with the critical pressure of each body, trips and collapses, a mound of lying bodies that others climb and trample, doors broken by the pressure in discrete blows, `crowd.blast(...)` resolved in one pass over the agents with the shove of `game-contracts`, a pool of thrown bodies simulated here (`thrown.priority` `mixed`, `fastest` or `nearest`), personality by seed (speed, reaction, stability, trip, drive, cadence, aggression, gait, idle) and an optional pressure of the horde on the player through `knock` and `hurt`. Everything uses a counter-based draw (`unit(identity, step, salt)`) and never the shared random stream, so the same seed gives the same result at 30, 60 and 144 frames per second. `CrowdUpdateContext.bandCentre` and `CrowdOptions.flow.cellsPerStep` are new; `CROWD_PHYSICS_DEFAULTS` turns everything on. `physics.worker` (`'off'` | `'auto'` | `'on'`, with `workerTransport`, `workerLatency` and `workerFactory`) runs the contact and the pressure in a worker one step behind (a `SharedArrayBuffer` frame, or a transferred one without cross-origin isolation); the answer is byte for byte what the same step gives on the main thread. `attachPhysicsWorker`, `crowd.dispose()` and `dist/physics-worker.js` are new. `physics.density` summarises band R1 without pairs: a coarse grid of 2 m counts the walkers, above 4 bodies per cell the speed falls by `capacity / bodies` and the field is `(bodies − 4) · 150` N.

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
  - @adatechnology/game-characters@0.2.8

## 0.2.6

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-characters@0.2.5

## 0.2.5

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-characters@0.2.4

## 0.2.4

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-characters@0.2.3

## 0.2.3

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-characters@0.2.2

## 0.2.2

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-characters@0.2.1

## 0.2.1

### Patch Changes

- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [95691ff]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [15c5da6]
- Updated dependencies [1b1d611]
- Updated dependencies [d610199]
- Updated dependencies [9b27571]
- Updated dependencies [4ecaa9f]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [024d0e8]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-characters@0.2.0

## 0.2.0

### Minor Changes

- b6e8131: New package `game-crowd` (spec 001, T8.1a): any crowd as a struct of arrays, a literal port of the team game's horde (`hordeUpdate` and everything it calls).
  Relevance bands with hysteresis, perception by sight, hearing and smell, the sliced flow field, the spatial hash and separation, six attack slots, chain
  alerts, doors (`createDoors`), piles against walls, the special moves as type traits, corpses, the blood trail, the population and migrations, on the game's
  grid (`createNavGrid`). The golden `game-crowd.json` (8 scenes of the game code) is replayed frame by frame; global `GameCrowd`.
  `game-characters-undead` gives `undeadCrowdPack()` (the 13 types with the horde's numbers and traits); the corpse ledger of `game-characters` gains `remove(index)`.
- ac9fc82: Civilians, herds and flocks on the crowd (spec 001, T8.1b), literal ports of the team game: `createCivilians` (routine by the hour, fear, the group
  that follows, leaving along a path, doors, agents that hunt and bite, turning; events `bitten`, `died`, `turned`, `gone`), `createHerd` with `HERD_ROLES`
  (wander, rest, flee, the companion, the hen, the lapwing, the cow and the dog, whose calls are noises the crowd hears), `createFlock` (vultures over
  the bodies, the live map's ring of birds) and `bindInfection` (the bridge to `game-infection`: `materialize`, kills back as removed, `giveBack`, bites
  as `infect`). The goldens `game-crowd-civilians.json` and `game-crowd-herd.json` replay them with the horde frame by frame.

### Patch Changes

- Updated dependencies [b6e8131]
  - @adatechnology/game-characters@0.1.6
