# @adatechnology/game-vehicles-driving

## 0.5.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.5.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.5.0

### Minor Changes

- ac0e219: Tiro na horda e sobreviventes armados. O `game-crowd` ganha `rayHitCrowd`/`shootCrowd`/`shootThrough`: o raio do tiro para no primeiro corpo da multidão antes do mundo (cilindro em pé ou deitado, região pela altura do acerto), o dano vem da energia do calibre na distância (`pointsFromEnergy`) e o corpo morto cai e fica no chão; sem corpo no caminho, o tiro segue para `world.shoot` da destruição. `createSurvivors` faz o NPC armado: escolhe o zumbi vivo mais perto no alcance e na linha de visada, mira, atira com a arma do `game-weapons` (cadência, rajada, recarga, munição) pelo mesmo caminho do tiro do jogador, recua sob ordem, limpa a pane da arma (`clearFault`), atira também no zumbi parado logo além do alcance (`stalledMargin`) e morre mordido. O monte de mortos ganha ângulo de repouso: o morto empilhado mais de 0,3 m acima de uma célula vizinha escorrega para ela, e a fila de mortos de uma horda vira rampa que se sobe, não uma crista de 1,6 m que segurava a horda atrás dela (dois hashes fixados de `game-crowd` mudam por isso). O `game-weapons-three` ganha `createFirearmInHand` (arma de fogo no corpo em terceira pessoa, coronha no ombro e cano na mira, postura de lado `blade` para a mão de apoio alcançar o guarda-mão) e o `game-characters-three` ganha `createSurvivorBodies`, `MannequinAvatar.setHeld` e `HeldTool.placed`/`blade` (ferramenta posta no corpo, as duas mãos alcançam as empunhaduras por IK). O `game-vehicles-driving` exporta `flyAlong` para voar um `FlightPath` já montado. O tiro visível: `createTracers` sai da sala de testes para o `game-render-three` (a sala e a batalha usam o mesmo, §17). A arma na mão ganha `setView` (em primeira pessoa a arma vai para a linha de visada, as duas mãos nela) e `update(dt, {fired, reloading})` (coice para trás e para cima a cada tiro, mão de apoio no carregador na recarga, braços por IK, §18); `HeldTool.update` repassa o movimento e `createSurvivorBodies` agacha metade dos sobreviventes atrás da barricada e todos na recarga e na pane (`crouchers`). O alcance da mordida do sobrevivente (`SURVIVOR_DEFAULTS.reach`) passa a ser o `attackRange` da horda (1,15 m; era 0,85 m). Horda variada: `HordeLook` ganha `stature`, `build` e `clothes` (cada tipo é um assado e seus lotes, poucas chamadas de desenho por tipo); `MannequinClothes` pinta camisa e calça como regiões de cor da pele do manequim (tronco e braço; pelve e pernas), com rasgos em manchas (`torn`), sem vértice novo. `UNDEAD_MANNEQUIN_LOOKS` passa a ter dez corpos (os dois sexos, estaturas e compleições, nove cortes e cores de cabelo e careca, tons de pele claros a escuros sob a palidez, roupas da paleta dos civis do jogo) e as juntas em tom escuro da própria pele, não mais o vermelho que lia como pulseira. O `game-crowd` ganha `targetBody` (raio do corpo do alvo; 0 por padrão, a horda do jogo original): com ele, nenhum agente fica dentro do corpo do alvo, que deixa de ser empurrado rua abaixo e a câmera em primeira pessoa não entra nas cabeças. `createSurvivors` passa a usar a grade de caminhada da multidão (`crowd.grid`): o sobrevivente nasce, é mandado e anda só em chão livre (corpo de `body` 0,3 m fora de carro, parede e barricada; desliza ao longo do obstáculo) e ganha o membro `manual` (o jogador conduzido pelo host). O sobrevivente que não se aproxima do ponto por `giveUp` segundos (preso contra um carro) desiste dele e luta de onde está. A escolha do alvo gasta no máximo `sightChecks` raios do host por passo (repartidos entre os sobreviventes; quem fica sem continua no passo seguinte de onde parou), sem alocar por escolha.
- 626e134: Aviões e helicópteros da frota voam em cena. O `game-vehicles-driving` ganha `createFlightPath` e `createFlyBy` (sem three.js): caminho por pontos de passagem em curva suave, perfil de velocidade (avião mantém a velocidade; helicóptero acelera, freia até pairar e sai), atitude que decorre dele (avião inclina nas curvas e arfa na subida; helicóptero inclina o nariz ao acelerar e rola nas curvas; pairado, oscila de leve), tudo determinístico por semente, entrando e saindo fora da cena. O `game-vehicles-three` ganha `createAircraftFlight`: aplica a pose ao grupo do veículo com interpolação entre passos fixos, gira rotores e hélices (`context.spin`) pela velocidade de voo usando o `kit.tick`, e ao sair esconde a aeronave (para `restart`) ou a libera (`discardObject3D`). A aeronave em voo não tem pegada de navegação nem é peça parada. O `game-vehicles` ganha `kit.spinners(c)`, a lista tipada das peças que o `tick` gira por conta própria (rotores, hélices; sem rodas nem ganchos). A inclinação sai da guinada suavizada ao longo do caminho (filtro de caixa duplo por `v·0,75 s`), então não pula entre passos; o avião atravessa em linha reta e só balança o que a inclinação máxima permite.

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

## 0.4.11

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0

## 0.4.10

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.4.9

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.4.8

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0

## 0.4.7

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.4.6

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0

## 0.4.5

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.4.4

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.4.3

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.4.2

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.4.1

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.4.0

### Minor Changes

- 9405144: A mão do motorista vai ao comando antes de ele responder. `createDrivingHands().work(mão, comando, segurado?, lugar?)` (`game-player`) leva a mão do
  aro ao comando, `update` devolve o comando alcançado no passo, toques seguidos esperam a vez e a mão fica no mesmo lugar para clicar de novo.
  `controlPlaceOf`, `controlGrip` e `controlHand` (`game-vehicles-three`) dizem onde fica cada comando nos 69 veículos: buzina no volante, as duas
  alavancas e o painel. Rádio de comunicação nas viaturas (`game-vehicles-driving`): comando `comm`, tecla segurada `talk`, estado `comm`, evento
  `transmit`, opção `commRadio` e recusa `no_comm_radio`; sons `comm_key` e `comm_squelch` (`game-audio`).

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.3.13

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.3.12

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.3.11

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

## 0.3.10

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.3.9

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.3.8

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.3.7

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.3.6

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0

## 0.3.5

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.3.4

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0

## 0.3.3

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0

## 0.3.2

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0

## 0.3.1

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0

## 0.3.0

### Minor Changes

- 5aa401f: A frota terrestre inteira fica dentro das faixas do banco de provas no Jolt (T6.2d): o adaptador reparte o torque do motor entre diferenciais e esteiras, mistura o atrito roda-chão pelo produto no pico (só nas rodas do veículo) e a esteira pede torque pleno para girar no lugar; a ficha ganha `physicsTorqueScale` (`PHYSICS_TORQUE_SCALE`), o tanque a potência real de um carro de combate e o ciclista a potência constante; a faixa do giro de esteira começa em 0 e a da bicicleta é a dos ciclistas reais (`accelerationSpanByType`); `FLEET_PHYSICS_SOURCES` guarda as fontes. O fator 1,3 da potência das motos saiu da ficha.

## 0.2.31

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0

## 0.2.30

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0

## 0.2.29

### Patch Changes

- d75f761: Acceleration ratings of cars and SUVs follow the real 0-100 km/h of the model they are inspired by (class bands in the proving ground, sources in the fleet); the gearbox of the physics mapping gets realistic shift times.
- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0

## 0.2.28

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.2.27

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.2.26

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.2.25

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.2.24

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.2.23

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

## 0.2.22

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.2.21

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.2.20

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.2.19

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.2.18

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.2.17

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.2.16

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.2.15

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.2.14

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.2.13

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.2.12

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.2.11

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.2.10

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.2.9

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

## 0.2.8

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0

## 0.2.7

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

## 0.2.6

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.2.5

### Patch Changes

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

- 4ed1cc7: Semissimulação de direção (spec 001, T7.1e): `createSemiSimDriver` com corpo rígido, mola e amortecedor por roda contra o chão, atrito de pneu longitudinal e lateral separados, câmbio automático com RPM, freio de mão que trava as traseiras, o registro de superfícies do documento da Frota (asfalto seco 1,0, molhado 0,75 com aquaplanagem acima de 90 km/h, terra 0,65, grama 0,55, lama 0,4 que atola quem não tem 4x4, sangue 0,5), o acoplamento do dano (pneu furado puxa, suspensão rola mais, motor abaixo de 30% falha), o consumo por RPM, carga e motor, `semiSpecFromStats` e as fórmulas de energia do atropelamento. Não há código do time: os números do documento são os testes.
- 5304161: Novo `@adatechnology/game-vehicles-driving` 0.1.0 (spec 001, T7.1d): `createArcadeDriver` é o carro dirigível do jogo extraído (aceleração, freio, ré, freio de mão, esterço, colisão por oito pontos, dano de batida, barulho, buzina e atropelamento), um passo puro sem three.js e sem jogo, com todos os números como opção e eventos para o anfitrião aplicar. Confere quadro a quadro com o `carUpdate` do jogo.
