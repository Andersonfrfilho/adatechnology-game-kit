# @adatechnology/game-characters-three

## 0.31.0

### Minor Changes

- e66699d: A ferida na mão ou no braço muda o que o corpo segura, no jogador e no boneco, com pistola e revólver. Mão gravemente ferida solta a arma na hora: ela cai da mão até o chão, como objeto, e aquela mão não pega nada até curar; curada, o E pega a arma de volta. Ferida no meio da recarga, a recarga para (`WeaponState.letGo`, comando `let_go` da sala): o que não foi concluído não é dado. Ferida leve na mão só enfraquece a pegada (`DisarmGrip.strength`: a arma agarrada ou golpeada sai mais fácil). Com o braço de apoio ferido a arma fica numa mão só e as teclas de recarregar avisam que faltam as duas mãos; uma recarga já começada vai até o fim. Braço ferido treme a arma em volta do punho, nunca a câmera, e os tiros do jogador abrem com o tremor (`WeaponStance.unsteadyDeg`, em graus). Quem tem escudo decide por mão: a direita solta a pistola, a esquerda o escudo, na hora, e curado pega de volta. O soco e o empurrão nunca saem de um braço que não pode: vai o outro braço, e sem nenhum, um chute (o lutador sem braços acha a distância do seu chute frontal); ferido no meio do golpe, o braço não acerta. O corpo são continua igual. A regra mora em `handsUseOf` (`mannequin-hands.ts`), que também diz numa leitura (`both`) se as duas mãos seguram e os dois braços levantam. O painel ganhou as feridas de mão e braço. Limites: a arma não troca de mão (falta a recarga com uma mão só), e a que caiu da segunda mão se escolhe de novo no painel (a mensagem diz); arma longa ainda não muda com a ferida.

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-characters@0.9.1
  - @adatechnology/game-audio@0.16.13
  - @adatechnology/game-crowd@0.9.4
  - @adatechnology/game-fluids@0.9.4
  - @adatechnology/game-player@0.20.2
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-shapes@0.7.2

## 0.30.1

### Patch Changes

- 6367a86: Qualquer tecla de ataque acerta quem está no chão (desmaiado, caído ou se levantando), sem precisar olhar para baixo. Olhando reto ou para cima, K, Alt+K, Shift+K e K K passavam por cima do caído: agora, sem ninguém de pé no alcance do chute, ele desce no caído, na região da mira ou na mais próxima. A rasteira (J) apertada além dos pés do caído varria o ar porque só media a distância até o meio do corpo: agora vale o corpo que a mira marca, e o mesmo serve para os chutes em quem está se levantando. Com alguém de pé e alguém deitado ao alcance, a mira escolhe, e o chute mirado em quem está de pé não vai mais para o deitado mais perto. Um pedestre da rua à frente conta como alguém de pé, um lutador de lado não tira o chute de quem está deitado na mira, e a região marcada além do pé cai na cabeça ou nas costelas do mesmo corpo.

## 0.30.0

### Minor Changes

- 38f41a9: O corpo ferido anda conforme o lugar da ferida. `createWoundGait` (puro) lê o clipe de andar ou correr do próprio corpo e o que ele ainda consegue fazer (`BodyCapabilities`): manca (menos tempo na perna ferida, passo curto, tronco sobre ela), arrasta a perna e não corre, anda curvado com a mão na barriga ou cambaleia. O pé no chão fica onde pousou, a ferida entra e sai aos poucos e o corpo são continua no clipe, bit a bit. No manequim, `MannequinAvatar.setWounds` liga isso ao corpo, `gaits()` devolve as velocidades reduzidas e `onHit` avisa cada golpe levado. No modo jogar e no estande, tiros, golpes e quedas passam a ferir, no lugar em que acertam e também com o corpo no chão (a rasteira, na canela); golpe só no peito não muda nada; levantar não cura. Com uma perna grave ninguém chuta (o jogador lê o motivo na tela), e o boneco ferido avança, recua e vira mais devagar. Com as duas pernas graves o jogador cai e rasteja, e o boneco fica no chão; derrubado ou nocauteado assim, o jogador passa do chão direto para o rastejo, sem ficar de pé, e uma ação a dois que já começou vai até o fim antes da queda. Limites: o passo de lado não tem manqueira própria (só fica mais lento), e a perna que fica grave quando o jogador já está quase de pé deixa ele terminar de levantar antes de cair. O painel ganhou "Sua ferida", "Ferida do boneco mais perto" e, no modo jogar, o boneco que anda de um lado ao outro.

### Patch Changes

- Updated dependencies [38f41a9]
- Updated dependencies [85de81b]
  - @adatechnology/game-characters@0.9.0
  - @adatechnology/game-characters-people@0.7.6
  - @adatechnology/game-crowd@0.9.3

## 0.29.1

### Patch Changes

- 27b4218: O soco de lado chega à pele quando um dos dois se mexe no contato: o punho acompanha o corpo golpeado, posado depois do jogador no mesmo quadro (`MannequinAvatar.followStruck`), sem passar do alcance do braço nem entrar mais em nenhum dos dois corpos, e o quadro redesenhado não reinicia o movimento das partes moles (`Mannequin.apply` com `frameSeconds` nulo). Quem golpeia ou empurra andando mira a partir da bacia que o passo gira, não da do clipe (o punho ficava até 13 cm fora do alvo, a segunda palma do empurrão até 26 cm); agachado continua como antes.

  Limites que restam: andando para a direita (D) a 0,6 m o punho para a até 2,2 cm da cabeça; com a câmera a 60° e o corpo a 0,5 m, em 1 de 20 fases do movimento do corpo ele para a 2,4 cm, porque o braço chega ao alvo e é recuado para não atravessar os corpos (não há movimento a acompanhar); no empurrão andando a segunda palma ainda pode parar a até 11 cm do peito; agachado, o soco mirado na cabeça pode acertar o tronco, até 6,6 cm fora da pele; o punho que só conta pelo toque (parou antes do alvo) não acompanha o corpo.

## 0.29.0

### Minor Changes

- f1b2da2: Chute na virilha: o chute frontal (K) mirado na virilha de um homem adulto por uma mulher adulta o derruba. Ele se dobra para o lado da perna que o chutou, com as mãos no baixo ventre, desce num joelho e depois no outro, tomba de lado encolhido e levanta mais devagar que de uma queda comum; é uma queda própria (causa `groin`), nunca a de deitar. Pode ser bloqueado, evitado ou só pegar de raspão, e então ele apenas se dobra. Quem pode e em quem é uma regra configurável (`GROIN_KICK_RULE`, opção `groinKick` da área); criança e adolescente nunca chutam nem são alvo, qualquer que seja a regra. A luta entre dois NPCs não usa esse golpe.

  Quem cai por esse chute fica onde caiu, sem ser empurrado para longe pelos quadris de quem chutou. Corrige também um defeito antigo de quem cai por um chute: deitado, deslizava 18 cm pelo chão por causa das pernas de quem o derrubou e já tinha saído dali.

### Patch Changes

- Updated dependencies [f1b2da2]
  - @adatechnology/game-characters@0.8.0
  - @adatechnology/game-characters-people@0.7.5
  - @adatechnology/game-crowd@0.9.2

## 0.28.2

### Patch Changes

- 1b13195: O empurrão em quem está no chão ou se levanta conta também quando o jogo engasga (até uns 15 quadros por segundo): a palma que estava na pele no quadro logo antes do contato vale como contato.

## 0.28.1

### Patch Changes

- e31d4b9: O empurrão que encosta em quem se levanta de bruços conta: o contato é medido na palma inteira, dos nós dos dedos à base da mão, e não só no meio dela.
- Updated dependencies [e31d4b9]
  - @adatechnology/game-characters@0.7.1

## 0.28.0

### Minor Changes

- 08898ee: Chutes, rasteira e empurrão vão para a região mirada: `skeleton.createPlantedKick` leva o corpo inteiro do chute à pele da região com o pé de apoio parado e a perna fora do outro corpo, `skeleton.KICK_REGIONS` diz o que cada chute alcança, `skeleton.createPalmPush` põe as duas palmas nos ombros, no peito ou na barriga, e `skeleton.createBodySkin` mede a distância até a pele. Na sala, o golpe só conta com o pé ou as palmas a até 3 cm da pele; `play.fight.kick` e `play.fight.shove` mostram a região e a distância.
- 0446abb: O golpe sai na mira do olho no momento do impacto. Em primeira pessoa o corpo leva o olho durante o golpe e a sala acerta de onde ele está no impacto, mas a arma era desenhada na linha do clique, 22 a 27 cm ao lado do que acertava. Uma vista pedida por roteiro (`room.look`) acompanha os olhos do corpo durante o golpe em primeira pessoa e volta depois (`RoomAvatar.striking`, opcional: sem ele a vista fica parada como antes). O olho previsto olhando para baixo já não sai 4 cm alto, e a subida da arma não dobra mais o cotovelo além de 125 graus.
- d732b1b: O golpe de duas mãos mantém as duas no cabo e a ferramenta fora do corpo ao mesmo tempo: a subida e a volta são varridas junta a junta, sem trocar o ramo do braço, pelo caminho mais barato entre corpo, mão de apoio e vista (`sweepOver`). A mão de apoio escorrega na linha do cabo (`HandPathSlide.haft` e `aside`), não na linha da pegada ao fio, e não entra na dobra do cotovelo. Em 1ª pessoa o braço alcança com a escápula do corpo, a mão de apoio gira em volta do cabo redondo como a do corpo, e a mão que bate fica na vista, com o olho do momento (`ReachTrial.eye`). Também `armSwivelBetween` e `segmentsApart`.
- 1d37748: O jogador que se levanta (ou está no chão) leva golpe e empurrão, pelas mesmas regras de quem se levanta entre os NPCs: o golpe acerta o corpo como ele está desenhado, na região, com o som e o dano de quem está de pé. Com o quadril abaixo de 75% da altura de pé ele volta ao chão a partir da pose em que está; acima disso fica de pé onde está e reage (balança, tropeça). Deitado, leva a reação na região sem se levantar por isso. A vista em primeira pessoa segue o olho do corpo o tempo todo. O jogador não fica preso no chão: cada queda tem no máximo uma recaída, e depois dela nenhum NPC começa golpe até ele estar de pé, quando a espera de sempre entre os ataques recomeça. `TestRoom.standPlayer` e `MannequinPlayerSlot.stood` acabam com o nocaute da sala antes da hora; `MannequinPlay.blowFrom` e `playerStruck` são dos testes. Limite conhecido: no começo do levantar (cabeça ainda no chão) o soco dado de pé não alcança e erra; o chute alcança.
- 7ef05b4: Ao socar quem está no chão, as pernas do jogador desviam do corpo deitado: `skeleton.createLegsClear` leva os pés, o giro e o corpo para fora da pele dele (`BodySkin`), quadro a quadro. O corpo anda sobre o chão pelo que falta ao braço, para o punho chegar, e com a mira fora do braço o golpe só vai a um braço deitado quando nada mais está ao alcance.

  O quadro do aperto custa bem menos: o plano do agachamento (`StrikeStoop`) não refaz o que não mudou, um golpe já planejado começa do plano feito (`StoopRequest.planned`), e o lugar dos pés é procurado aos poucos nos quadros do agachamento.

- 8ed9efa: Pulo para trás na sala: o oponente e os lutadores da luta do Shift+L, colados, saltam para trás até o alcance e continuam (`npcOf(id).hopping`, `hopping` do lutador na vista da luta). `Bout.hop` novo em `game-characters`: o lutador em guarda salta e não escolhe nada até pousar.
  Queda, nocaute ou empurrão no meio do salto descem da altura em que o corpo está, sem estalar para o chão. O espaço atrás conta paredes, o jogador, o par e o corpo deitado onde ele aparece. Com parede atrás, o lutador apertado dá o passo para trás como antes.
- 3883793: De perto, a rasteira e os chutes não atravessam mais o outro corpo: o jogador abre a distância que o golpe pede com um passo para trás antes da perna sair (`skeleton.strikeRoomStepOf`, `skeleton.kickRoomOf`), pelas regras de movimento da sala. Sem espaço atrás, a rasteira sai com a perna da frente, que deixa o tronco atrás. O pé inteiro (bordas e dedos), o joelho, a panturrilha e o tronco ficam fora do outro corpo, também quando ele cai por cima da perna (`PlantedKick.keepTrunkOut`). Em quem está no chão, a tecla da rasteira vira o chute no chão, e o pisão e o chute baixo param na pele, com o pé de apoio fora do corpo caído. O pé que chuta não puxa mais o corpo para baixo do piso no chute baixo (o quadril saltava mais de 20 cm num quadro), e o pé de apoio chega ao lugar antes de o outro sair do chão (`StepFeet.begin(..., within)`).
- 318ffc6: Golpe na perna aparece em quem leva: `createLegBlowLayer` (`LEG_BLOW`, `legBlowShareOf`, `legHurtPlaceOf`) faz a coxa ceder de verdade (o joelho dobra, o quadril desce com os dois pés no chão, o tronco se inclina, a mão vai à coxa e a pessoa manca) e a canela ser varrida para trás com o apoio perdido por um instante. Antes o quadril não descia nada e o tronco mexia 7,8 graus. O soco na perna mostra menos que o chute, e quem luta mostra menos que quem não luta.
- 6b95854: Chute no tronco joga o corpo para onde o golpe vai: `createTrunkKickLayer` (`TRUNK_KICK`, `trunkKickOf`, `trunkKickStepOf`). No peito e nas costelas os ombros vão para trás, a cabeça chega depois e os braços se abrem à frente; na barriga o quadril recua, o tronco dobra e as mãos vêm ao abdômen; o chute circular leva o corpo para o lado. Nos três a pessoa dá um passo com o golpe. Antes todos se curvavam para quem chutou, com os braços atrás do corpo. Quem leva o chute girando para o jogador, ou na base de luta em que o giro o deixou, dá o passo a partir de onde os pés estão (`standingFeetOf`, terceiro parâmetro de `trunkKickStepOf`).

### Patch Changes

- d451f5f: Na primeira pessoa, o tronco do próprio jogador deixa de ficar aberto na base do pescoço: inclinado num chute (rasteira, dois chutes, joelhada de perto) a vista descia pela abertura até o disco escuro da junta. Uma tampa de pele sobre o último anel fecha a abertura; a terceira pessoa não muda.
- d1d37a8: O golpe planeja os dois braços inteiros, não só a mão que segura a arma: o antebraço e o braço ficam fora da cabeça num golpe mirado para cima, o ombro não vai além de 60° para trás do corpo, e o braço de apoio é marchado pelo golpe todo com o limite de velocidade do outro, sem atravessar o tronco nem dar a volta na cabeça num quadro.

  Em primeira pessoa, os dois braços e a arma entram no golpe e voltam dele em 0,16 s, em vez de saltar no primeiro e no último quadro.

  `HandStrikeTrack` ganha `support` (`HandStrikeArm`), o braço de apoio do golpe, e `game-characters` ganha `armThread`, `armEasiest` e `armLay`.

- 66f40a9: O soco mirado na cabeça de quem está no chão chega à cabeça de qualquer lado do corpo, também de trás dos quadris: a volta não é mais cortada no primeiro quadro por sair da linha reta, o lugar é escolhido com o corpo virado como ele fica de fato no golpe, a volta pode ir até 0,75 m e o passo reto guarda uma folga do alcance do braço. A região seguinte à mirada também é procurada em volta do corpo antes de passar para outra mais longe. Socos em quem está de pé e chutes não mudam.
- 85433ef: Um corpo no chão não começa a se levantar enquanto o soco, o chute ou o empurrão do jogador já lançado contra ele não chega (no máximo 1 s somado): o golpe não para mais no ar porque o alvo saiu do lugar. Golpe interrompido, jogador derrubado ou outro alvo soltam o corpo na hora.
- 142c918: Chute circular no peito: de perto demais o corpo dá um passo para trás antes, e o pé chega no peito (caía na coxa ou na pelve).
- 4cc67e7: O chute procura mais longe da postura do clipe a região sob a mira antes de passar para a vizinha (`PlantedKick.farther`, `PlantedKickConfig.fartherRest`): o circular na costela e o lateral no peito, de perto, vão à região marcada.
- 8247bd4: Chutes: o K em quem está no chão vai à região marcada na hora da tecla (cabeça, peito, barriga...), a perna varrida cede para longe da perna que varreu, e quem dá a rasteira abre espaço para o corpo que cai, sem uma perna entrar na outra.
- fb023df: O golpe decidido no clique, sem mira segurada, faz de 58% a 70% menos contas e escolhe exatamente o mesmo golpe: a busca do braço guarda os momentos que não mudaram, larga cedo o que já custa mais que o melhor, não recalcula a linha do braço a cada cotovelo tentado nem reposiciona a arma inteira a cada pegada perguntada, e a pose do tronco é tentada sem resolver os braços.

  A vista roteirizada em primeira pessoa chega de volta ao ponto pedido depois de um golpe, em vez de só se aproximar dele: o golpe seguinte não é mais decidido de novo a cada quadro.

- c4244b7: O empurrão com as duas mãos funciona colado e em quem está no chão: as palmas param na pele de quem cai, a segunda mão vai à pele do tronco, a cabeça de quem empurra guarda distância da do outro e a marca não muda durante o golpe. Com alguém deitado ao alcance, o corpo abaixa e o empurrão pega na região marcada, que reage e desliza um pouco, sem tirar vida. A segunda mão encosta no tronco de quem está deitado ou, sem alcance, descansa ao lado do próprio joelho. `StoopRequest.bent` diz quanto o braço do golpe é mais curto que o esticado (palma dobrada no punho), e `FightArms.aim` aceita `beside`, que leva a outra mão ao lugar dela. O braço que mira fica com a melhor das tentativas do quadro, sem saltar perto do alcance máximo.
- a7a2af1: O empurrão em quem está deitado ou se levantando não põe mais a mão dentro do corpo: quem acabou de ficar em pé com as pernas ainda dobradas cai da altura em que está (antes subia 20 cm em três quadros contra as palmas), a borda da mão do lado do dedo mínimo também fica fora do corpo, e em primeira pessoa a guarda da vista não puxa mais a mão que já está no caminho das palmas.
- 694cb53: Empurrão em quem está no chão: as mãos passam por fora das coxas e canelas de quem empurra, pousam na pele como ela está no quadro do contato e saem dela logo depois, e a guarda da vista e a folga dos braços não puxam mais a mão para dentro do corpo. Em pé, a cabeça de quem empurra fica 3 cm mais longe da de quem é empurrado. `createBodySkin` aceita as regiões que lê e `HeadRoom.lay`, uma folga a mais.
- 5944b64: O empurrão em quem está deitado, sentando ou se levantando conta com ao menos uma palma na pele (até 3 cm), a outra o mais perto que der: o jogador se abaixa até o corpo, as palmas vão para onde ele estará no contato (`PalmPush.press`), e quem fica de pé no meio do empurrão é seguido até lá. Antes contava com as palmas de 6 a 40 cm da pele. Num corpo de lado, em cuja beirada as duas descidas não acham pele, as palmas passam do ponto ou vão à pele mais próxima, em vez de o jogador empurrar o ar.

  O empurrão dado no fim de uma corrida, com o clipe dela ainda se desfazendo, também dá o passo e se abaixa: antes o jogador ficava de pé e as palmas paravam a 18–20 cm do corpo. As mãos vão para onde o corpo estará no quadro do contato, já com a reação dele, e a volta delas não atravessa mais o corpo em linha reta.

- 781b5b1: Um golpe guardado atrás de outro também segura no chão quem ele vai acertar, com o mesmo teto de 1 s (`Fight.waiting` diz qual é).
- af273df: O golpe foi redesenhado: o tronco fica de frente para o alvo e a face que bate vai à frente. O giro do corpo somava por cima do giro do clipe, desfazia a subida e dobrava depois do impacto (o taco terminava com o peito 180 graus virado e as mãos atrás das costas). Agora ele só cresce na batida, quadril e peito não passam da própria amplitude, e cada ataque diz quanto dele usa (`BodyCommit.turnShare`, obrigatório). A batida e o acompanhamento são uma varredura só das juntas do braço pelo ponto mirado, e o tronco só se curva quando a mira está abaixo do ombro: o taco no nível não passa mais por cima da cabeça. Também `ReachTrial.head` (opcional).
- 68ef5b0: Golpes em quem se levanta: o chute segue a parte do corpo até o contato (um braço que cruzava o caminho desviava o pé em até 28 cm), o empurrão não passa as mãos por dentro do corpo, quem leva um chute pelas costas não leva a mão à barriga, e a reação e a queda da rasteira não dão salto de um quadro para outro. A rasteira com alguém logo atrás do jogador volta a acertar, e o pé de apoio dela não pula depois do contato.
- e7cbaa6: Na primeira pessoa, a mão que o jogador leva ao rosto ao apanhar e os braços da queda que recomeça durante o levantar não vêm mais colados na câmera (apareciam cortados, ocos, no meio da tela): são desenhados abertos, nos cantos da vista. Só a vista muda; as regras de golpe leem a pose verdadeira e a terceira pessoa é a mesma.
- f5a5a9c: O pé que chutou a canela recua com a pele que vem por cima dele quando a perna atingida cede, e a perna que passa por cima de quem caiu na rasteira desvia do corpo no chão.
- 8e2d031: Pisão em quem está no chão: a perna de apoio fica a 6 cm do corpo, e o joelho que cede no golpe não entra mais no flanco (4,5 para 1,8 cm).
- b6f02fe: Na primeira pessoa, o punho de quem acerta o rosto não é mais cortado pela lente: enquanto a mão, o antebraço ou o pé de outro corpo está chegando ao plano próximo, a vista recua para dentro da cabeça (no máximo 16 cm, 2 cm por quadro) e volta depois. Os olhos que as regras leem, o contato, o dano e a terceira pessoa não mudam.
- 55d0d70: A tecla da rasteira mirada em quem está no chão chuta quem está no chão, mesmo com outra pessoa em pé por perto. Antes ela ia em quem estava em pé e a perna atravessava o caído.
- 8fd5fc4: Rasteira: quem cai desvia das pernas e dos cotovelos de quem o derrubou pelo caminho mais curto, também com uma parede atrás do jogador (até 3 cm, antes 5).
- 816c24d: Chute no caído: a perna que dá o passo não atravessa mais o braço dele, e o passo se apressa quando ele está para se levantar. Um soco logo depois da rasteira leva o quadril de volta ao lugar sem salto.
  A saída do corpo caído não é procurada de novo enquanto nenhum dos dois se mexe.
- 7392419: Golpes seguidos do jogador (revisão dos golpes completos).

  - Chute ou empurrão com outro golpe apertado antes do contato: o quadro do contato é desenhado antes de o golpe guardado começar, e o primeiro é respondido por onde o pé ou as palmas chegaram. O empurrão deixou de sumir, e o chute deixou de errar conforme o momento do quadro.
  - O corpo afastado de quem caiu nas pernas dele (`MannequinAvatar.pushed`) volta ao lugar aos poucos com qualquer golpe seguinte, e não sobra nada depois de uma queda.
  - Chute em quem está caído: o quadro do aperto procura a região uma vez só, e não de cada lugar em volta do corpo (os lugares escolhidos são os mesmos).

- b4d9983: O chute lateral do K K acerta a região mirada em quem está a um braço de distância: o corpo dá o passo para trás de que a perna precisa venha quando vier a segunda tecla, a postura é procurada para o lado que o corpo vai olhar no contato, e o calcanhar entra de frente, com os dedos fora do corpo.
- 6a381fe: O soco em quem está no chão não entra no corpo que se encolhe em volta do punho, e em primeira pessoa o jab que ficaria fora da vista sai como direto, se este tiver lugar à vista. O empurrão para o lado leva as duas palmas a cada lado da mira, sem passar do alcance do ombro.
- bf00b24: Quem soca um corpo deitado escolhe antes um lugar ao lado dele, de onde a mão chega na região mirada e as próprias pernas ficam fora do corpo, e o golpe espera o passo até lá. `LegsClear.depths` mede as pernas de uma pose em vários lugares de uma vez; `MannequinAvatar.groundPoseOf` dá a pose do soco já abaixado e `StrikeAim.least` o tempo mínimo até o contato.
- ebe40bd: In the first person the wide guard is only the view's: a blow the held guard stops is read against the guard where it really is, and the arms come back to meet it.
- 29462dc: Na primeira pessoa, os braços de guarda (os que não golpeiam) ficam abertos nos cantos inferiores e laterais da vista, olhando reto ou para baixo, parado, chutando ou depois de um soco no caído; não tampam mais quem se bate. A terceira pessoa e o braço que golpeia até o contato não mudam.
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
  - @adatechnology/game-characters-people@0.7.4
  - @adatechnology/game-crowd@0.9.1
  - @adatechnology/game-audio@0.16.12
  - @adatechnology/game-fluids@0.9.3
  - @adatechnology/game-player@0.20.1
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-shapes@0.7.1

## 0.27.2

### Patch Changes

- de7e9aa: Recarregar, puxar o ferrolho, conferir ou mexer num acessório correndo: a mão de apoio volta à arma e fica nela até a ação acabar (antes a corrida a devolvia ao balanço, e a pistola vazia não tinha o ferrolho puxado). `FirearmInHand` ganha `takesBothHands(action)`.

## 0.27.1

### Patch Changes

- 19cbf84: Com alguém à frente, ao alcance dos braços, a pistola sobe para a guarda alta nas duas mãos antes de chegar lá (`createMannequinGunner`, `nearest`): correndo até encostar, a mão livre entrava no peito da pessoa e a arma apontada a atravessava. Um tiro ainda leva a arma à mira.
- 141d075: A meia-volta com uma mão, com duas pistolas ou atrás do escudo volta a manter o cano erguido e a arma à vista em primeira pessoa, e a pistola apanhada do chão sai dele na mão. O golpe em quem volta a cair mira onde o corpo vai estar: a previsão (`FallAgain.foresee`, `createRisenAt`) segue a queda passo a passo e conta a reação ao golpe anterior.

  O braço recolhido para desviar de um corpo que cai é solto no tempo que resta até o contato: o soco guardado parava até 6 cm antes da pele, porque a volta tinha velocidade fixa.

  A meia-volta não aloca mais conforme o V8 embute ou não uma função: `about-face-alloc` ficava vermelho em cerca de metade das execuções.

- de7bede: Quem é golpeado enquanto se levanta volta a cair sem que nenhuma junta gire mais rápido do que na mesma queda tomada de pé (`FALL_AGAIN.blend`), e o passo que antecede o chute conta no encontro do golpe com quem está subindo.
- Updated dependencies [141d075]
- Updated dependencies [de7bede]
  - @adatechnology/game-characters@0.6.1

## 0.27.0

### Minor Changes

- be54dff: O alcance das juntas sai do quadro principal (§14): categoria `characters.joint-reach` (`WORKER_KIND_ID.CHARACTER_JOINT_REACH`, `skeleton.jointReachKind`, também no worker do `game-kit-defaults`), com `skeleton.jointReachOf`, `skeleton.restReachOf` e `skeleton.provisionalReachOf`. A área do manequim abre com a fileira espaçada por um alcance provisório pela estatura e a reespaça uma vez, quando todos os alcances chegam; `ready()` da área espera por eles, `play.ready()` não.
- 51f9b75: Adiciona o perfil Elevados e o controle da curva inferior do peito à bancada de manequins. Inclui aréolas na pele dos manequins adultos, melhora a separação dos glúteos e aplica movimento secundário à caminhada, à corrida e aos passos laterais e agachados.
- 5e5b16e: Chutes com as duas pernas e rasteira: chute frontal, lateral e circular e a rasteira em pé, de qualquer perna e guarda, feitos para o esqueleto de cada corpo e medidos em captura de movimento (CMU, 100STYLE, ACCAD: tempos, alturas, alcance, velocidade do pé, pé de apoio girando no circular, pelve sobre o pé de apoio). Os chutes são resolvidos fora do quadro (`characters.kick-keys` no worker do kit), mirados com a cinemática inversa da perna (`createKickLeg`), defendidos com antebraço, canela, passo atrás ou para o lado e pé levantado; o corpo atingido é empurrado e dobra, curva sobre a costela ou a perna cede; a rasteira derruba (pelve abaixo de 45 % da estatura em cerca de 0,27 s) ou faz tropeçar, e o corpo levanta pelos clipes de chão. No modo jogar do boneco: K, K K, Shift+K, J e Alt para a perna da frente; os lutadores também chutam o jogador.

  A queda e o tropeço ficam genéricos no SDK (`fallOf`, `staggerOf`, `FALL_MEASURED`): o contrato já tem as causas `shove`, `knockout` e `bump` documentadas; só `sweep` está feita.

- 4e8fee2: Lutadores destros e canhotos de verdade: `handedness.ts` no `game-characters` (`Handedness`, `leadOfHandedness`, `handednessOfSeed` com `LEFT_HANDED_SHARE` de 11 %, `handedAnimationOf`, `mirrorKeysOf`): a guarda, os socos, o empurrão e o chute frontal do catálogo são feitos uma vez, ortodoxos, e o canhoto (pé e punho direitos à frente) toca o espelho do clipe, com o mesmo id (esquerda e direita trocam, o giro e a flexão lateral das juntas centrais e o deslocamento lateral da raiz trocam de sinal; o espelho do espelho é o clipe), então tudo o que lê o clipe lê o braço do canhoto: a mão que bate, o cone da mira, a defesa que a encontra. `duelInteraction` e `InteractionRef` recebem a ponta de cada lutador (`leads`). Sala do boneco: o NPC é sorteado canhoto por semente estável (cerca de 11 %, configurável em `castingOf`), `play.cast(id, temperamento, estilo, mão)`; o jogador escolhe a mão em Shift+H ou no botão da bancada (`play.setHandedness`), com chutes, golpes e encenações do lado certo; a luta entre NPCs usa a mão de cada um. Novo `examples/characters-test-area/canhoto.mjs` com os prints.

  Correção que vale também para quem é destro: `frontProfile` (`shell.ts`) lia as cápsulas do braço de 3 em 3 números quando cada uma tem 4, então o perfil de frente dos braços era lixo. Os duelos com guarda (block e dodge) passam a ficar a 0,930 m em vez de 0,838 m, e as falhas da grade do duelo orto×orto vão de 23 para 22.

- 0b1a3ea: Duelo entre dois bonecos nas interações: um ataca (jab, direto, gancho, uppercut, empurrão com as duas mãos) e o outro recebe, bloqueia ou esquiva (ou `auto`, pelo tempo de reação).

  - `duelInteraction(ataque, defesa, habilidade)` e `DUEL_INTERACTIONS` no `game-characters`: o golpe é um contato novo (`strike`), solucionado contra o corpo do parceiro (os nós dos dedos no rosto, na mandíbula, no queixo ou no tronco; a palma no peito no empurrão). A defesa recebe (recuo pela energia do golpe e pela razão das massas, passo de desequilíbrio), bloqueia (luva ou antebraço no caminho, no tempo do contato) ou esquiva (de lado no direto, por baixo no gancho, para trás no uppercut e no empurrão), começando um tempo de reação citado depois da preparação do golpe.
  - A distância vem do alcance de cada corpo; os pés ficam plantados (IK das pernas, o peso sobre as solas plantadas) ou dão os passos declarados.
  - A verificação das interações ganhou `guard`, `miss` e `step`; o aceno agora sobe a mão acima da junta do ombro do esqueleto (o centro glenoumeral), não da altura medida do acrômio.
  - Na sala de personagens: interações → "Luta", com seletores de ataque e defesa; habilidade e velocidade reaproveitam os controles do boneco.

- 71ae019: Empurrão: `fallOf`/`staggerOf` com causa `shove` (limiar por energia, base, direção e fôlego em `SHOVE_RULES`, números escolhidos): empurrão fraco faz o corpo cambalear em 1 a 3 passos reais com os braços abrindo e o tronco voltando, o forte derruba sentado, de costas ou de lado com as mãos amortecendo; guarda resiste ao fraco. Clips `shove_fall_*` e `shove_get_up_*`, reação do peito do duelo melhorada, `npcWantsShove` (NPC lutador encostado empurra o jogador). Área de personagens: Shift + botão esquerdo empurra, o jogador também toma o empurrão (corpo em 3ª pessoa, câmera recuando e balançando em 1ª) via `room.shovePlayer`.
- ef6ce5a: Esbarrões: causa `bump` em `fallOf`/`staggerOf` (`bumpOf`: impulso inelástico entre os dois corpos pelas massas, velocidade de fechamento, ângulo do contato e base de cada um; quem esbarra também sente; números escolhidos em `BUMP_RULES`): ombro raspado andando é um tranco do tronco que o corpo atravessa andando, esbarrão mais forte reusa o limiar e os passos do empurrão (1 a 3 passos) ou a queda dele. `createPedestrianFlow` no game-crowd: pedestres com destinos cruzados numa rua, olhar à frente e desvio (separação da horda), lapsos de atenção que geram esbarrões, quem levou olha e às vezes encara; `kinds` e `behaviour` são o ponto de extensão para hordas, tipos de zumbi e correria. Novo tipo de worker `characters.stepping-keys` (passos de cambaleio fora do quadro). Sala do boneco: bancada "Rua: pedestres (esbarrões)" 10/30/60 no modo jogar, o jogador atravessa andando ou correndo (`play.pushPlayer`), medição 10/30/60 em `docs/desempenho-pedestres-esbarroes.md`.
- 1a90353: Golpes por baixo no modo jogar do boneco. O lutador lê a guarda do jogador: contra a guarda alta, ele testa com um soco no rosto e, depois que a guarda o para (ou depois de dois socos no rosto bloqueados), mira o estômago ou as costelas (o lado aberto), alternando os dois, e emenda a combinação: corpo e depois rosto. Com o botão direito e o olhar para baixo, o jogador baixa a guarda: os antebraços cobrem o tronco, e o golpe baixo para no antebraço. Olhando para baixo, o jogador também soca o estômago ou as costelas do corpo, e o lutador baixa o cotovelo quando lê o golpe. As reações: no golpe no estômago o tronco dobra para a frente e a mão vai à barriga; no golpe nas costelas o tronco inclina para o lado atingido. Em primeira pessoa, a vista dá um tranco para baixo no golpe no estômago (`RoomBodyHit.fold`, `blowJoltOf`). A lógica fica em `game-characters`: `guardLevelOf`, `blowHeightFor`, `bodyComboOf`, `lowGuardPoseOf`, `lowBlockPointOf` e `createBodyBlowLayer`.
- ee9b053: Nível de músculos no boneco anatômico (spec 027).

  - 74 músculos do BodyParts3D (CC BY 4.0): a árvore IS-A da 4.0 e, para o grande dorsal, o reto do abdome, o masseter e o temporal (que a 4.0 não tem), a 3.0 alinhada à 4.0.
  - Cada vértice se move entre os dois grupos de ossos mais próximos da cadeia do músculo, pelas juntas posadas do esqueleto (uma malha, CPU, zero alocação por quadro).
  - `muscleScaleOf` e `muscleLeftAt` em `game-characters`: espessura do músculo por sexo (Janssen 2000), idade (Mitchell 2012) e musculatura.

- d6823d7: Nocaute e luta até o desmaio: saúde, fôlego e atordoamento numa luta (`createFightVitals` no `game-player`, dano por zona e força, bloqueio que absorve quase tudo, golpes e defesas gastando fôlego, guarda caindo e golpes lentos com cansaço, atordoamento acumulado por golpes seguidos na cabeça, nocaute por atordoamento ou saúde zerada, números escolhidos em `FIGHT_VITALS_DEFAULTS` com as referências). A queda do nocaute fica no SDK (`fallOf` com a causa `knockout`): mole, para trás ou para o lado do golpe, alguns segundos no chão e levantar devagar em 3,7 a 3,8 s; o levantar da rasteira (`get_up`) cai de 6,5 s para 4,0 s. Uma luta pura e com semente entre dois corpos (`createBout`), e no modo jogar do boneco Shift+L (ou o botão da bancada) põe dois bonecos para lutar sério até um cair desmaiado, com as barras de saúde, fôlego e atordoamento na tela. O jogador também tem os mesmos dados: nocauteia um NPC e pode ser nocauteado (tela escurece e a vista vai ao chão em primeira pessoa, `TestRoom.knockOutPlayer`; o corpo cai em terceira pessoa).
- c110922: Nível de órgãos no boneco anatômico (spec 027, PR 3).

  - Órgãos do BodyParts3D (CC BY 4.0): encéfalo, coração, os cinco lobos dos pulmões, traqueia e brônquios principais, esôfago, diafragma, fígado, estômago, baço, pâncreas, rins, duodeno, jejuno, íleo, cólons, reto, bexiga e próstata; a 3.0 alinhada à 4.0 pelos ossos axiais onde a 4.0 não tem superfície fechada.
  - Cada órgão escalado à massa de referência da ICRP 89 (Tabela 2.8, sexo e idade; `organMassOf` em `game-characters`), na densidade do tecido, e preso à coluna, à pelve e à caixa torácica como os músculos: uma malha, uma chamada de desenho.
  - Nível "Órgãos (e ossos)" com a chave "Músculos sobre os órgãos"; `setBreath` expõe a respiração (diafragma e pulmões) sem animar.
  - O perfil da pele do tronco é medido sem os braços (`armFree` em `tools/anatomy-asset`): o registro do tórax deixa de contar os braços encostados como largura do tronco.

- f1d3cc5: Manequim: `mannequin.shot.ray` acerta a pele desenhada na pose atual e devolve entrada, saída e âncora de pele; `mannequin.shot.resolve` acompanha a âncora em qualquer pose. `mannequin.holes` desenha os furos de bala pelo shader da pele (16 por corpo), sem cortar geometria; a área de personagens ganha 'Atirar 9 mm'. Os programas de shader dos furos são ligados no aquecimento da cena (o corpo leva as sondas), não no primeiro tiro.
- 64cc021: O boneco vira peça de runtime: `createPlayerMannequin` (o corpo do jogador sem sala de teste), `createMannequinHorde` (a horda do `game-crowd` desenhada como bonecos na GPU, com corrida, golpe ao alcance e a queda do nocaute ao morrer) e `createOffFrame` saem de `./testing`/`test-area`; `CrowdLook.colors` leva o tom de pele ao bake. `game-crowd` ganha `CrowdOptions.hunt` (`always`: a horda caça o alvo onde ele estiver; `minChaseSpeed`: corre). `game-characters-undead` ganha `UNDEAD_MANNEQUIN_LOOKS` (cores do morto-vivo por sexo).
- ac0e219: Tiro na horda e sobreviventes armados. O `game-crowd` ganha `rayHitCrowd`/`shootCrowd`/`shootThrough`: o raio do tiro para no primeiro corpo da multidão antes do mundo (cilindro em pé ou deitado, região pela altura do acerto), o dano vem da energia do calibre na distância (`pointsFromEnergy`) e o corpo morto cai e fica no chão; sem corpo no caminho, o tiro segue para `world.shoot` da destruição. `createSurvivors` faz o NPC armado: escolhe o zumbi vivo mais perto no alcance e na linha de visada, mira, atira com a arma do `game-weapons` (cadência, rajada, recarga, munição) pelo mesmo caminho do tiro do jogador, recua sob ordem, limpa a pane da arma (`clearFault`), atira também no zumbi parado logo além do alcance (`stalledMargin`) e morre mordido. O monte de mortos ganha ângulo de repouso: o morto empilhado mais de 0,3 m acima de uma célula vizinha escorrega para ela, e a fila de mortos de uma horda vira rampa que se sobe, não uma crista de 1,6 m que segurava a horda atrás dela (dois hashes fixados de `game-crowd` mudam por isso). O `game-weapons-three` ganha `createFirearmInHand` (arma de fogo no corpo em terceira pessoa, coronha no ombro e cano na mira, postura de lado `blade` para a mão de apoio alcançar o guarda-mão) e o `game-characters-three` ganha `createSurvivorBodies`, `MannequinAvatar.setHeld` e `HeldTool.placed`/`blade` (ferramenta posta no corpo, as duas mãos alcançam as empunhaduras por IK). O `game-vehicles-driving` exporta `flyAlong` para voar um `FlightPath` já montado. O tiro visível: `createTracers` sai da sala de testes para o `game-render-three` (a sala e a batalha usam o mesmo, §17). A arma na mão ganha `setView` (em primeira pessoa a arma vai para a linha de visada, as duas mãos nela) e `update(dt, {fired, reloading})` (coice para trás e para cima a cada tiro, mão de apoio no carregador na recarga, braços por IK, §18); `HeldTool.update` repassa o movimento e `createSurvivorBodies` agacha metade dos sobreviventes atrás da barricada e todos na recarga e na pane (`crouchers`). O alcance da mordida do sobrevivente (`SURVIVOR_DEFAULTS.reach`) passa a ser o `attackRange` da horda (1,15 m; era 0,85 m). Horda variada: `HordeLook` ganha `stature`, `build` e `clothes` (cada tipo é um assado e seus lotes, poucas chamadas de desenho por tipo); `MannequinClothes` pinta camisa e calça como regiões de cor da pele do manequim (tronco e braço; pelve e pernas), com rasgos em manchas (`torn`), sem vértice novo. `UNDEAD_MANNEQUIN_LOOKS` passa a ter dez corpos (os dois sexos, estaturas e compleições, nove cortes e cores de cabelo e careca, tons de pele claros a escuros sob a palidez, roupas da paleta dos civis do jogo) e as juntas em tom escuro da própria pele, não mais o vermelho que lia como pulseira. O `game-crowd` ganha `targetBody` (raio do corpo do alvo; 0 por padrão, a horda do jogo original): com ele, nenhum agente fica dentro do corpo do alvo, que deixa de ser empurrado rua abaixo e a câmera em primeira pessoa não entra nas cabeças. `createSurvivors` passa a usar a grade de caminhada da multidão (`crowd.grid`): o sobrevivente nasce, é mandado e anda só em chão livre (corpo de `body` 0,3 m fora de carro, parede e barricada; desliza ao longo do obstáculo) e ganha o membro `manual` (o jogador conduzido pelo host). O sobrevivente que não se aproxima do ponto por `giveUp` segundos (preso contra um carro) desiste dele e luta de onde está. A escolha do alvo gasta no máximo `sightChecks` raios do host por passo (repartidos entre os sobreviventes; quem fica sem continua no passo seguinte de onde parou), sem alocar por escolha.
- 3de5b97: Cliques seguidos encadeiam o combo do jogador. `createStrikeChain` (game-player) guarda o clique dado durante um golpe e solta o próximo golpe na janela do atual (o contato, `STRIKE_CHAIN_DEFAULTS` e `opensAtOf`), um só: o excesso é descartado; uma pausa maior que o `reset` do combo depois da volta à guarda recomeça a cadeia. A sala de teste usa a fila no soco de mãos nuas e nas ferramentas de soco e do combo (`fists`; antes o clique antes do impacto se perdia), larga o clique guardado com o jogador caído, sentado ou na escada, e conta os passos do combo por ela; um corpo canhoto (`RoomAvatar.lead` 'R') joga os passos com as mãos trocadas, o jab sempre na mão da frente. `BlowPhases` ganha `end` (o corpo de volta à guarda), dado pelo boneco e pelo corpo do jogador. A página da sala começa com o combo ligado (`?combo=0` desliga). A camada de luta do boneco segue a mesma regra (`opensAtOf`) e o golpe encadeado começa do `drive` (a preparação na guarda é pulada): um soco a cada 0,23 a 0,27 s, com a mistura de 0,15 s (`FIGHT_BLEND_CHAIN`) acabando antes do lançamento do próximo. O boneco diz o lado que lidera a guarda (`lead()`).
- 8b48faf: Coronhada em toda pistola e revólver de `HANDGUNS`: `whipOf` (tempos, velocidade e energia pelo peso da arma), ação `whip` da arma na mão, com som, e na sala de tiro a tecla G, que bate na região do corpo sob a mira, dá o passo que falta e recua depois. Marca de golpe contundente na pele do manequim: `bluntWoundOf` (`game-characters`) e `mannequin.holes.addBlow` desenham o hematoma, que passa de vermelho a roxo, e, sobre o crânio, o corte que sangra. Corrigido: ao trocar de clipe, a mistura partia de uma pose que já tinha a inclinação do olhar e a do golpe, e o tronco mergulhava ao começar ou parar de andar olhando para baixo. A mão que solta a arma desce e volta dobrada (`HeldTool.released.folded`), e quem bate firma os pés (`RoomPlayerShove.planted`): com W apertado o corpo entrava em quem apanhava.
- 3e41802: O escudo balístico entra no menu de armas: Shift+J, segurar J e o número, ou E ao lado dele, para pegar e largar. Largado, cai no chão, e a mão apanha o mesmo escudo de lá (`addObject().takeUp`, `ShieldInHand.lift`, `standByShield`). A pancada para no primeiro corpo ou escudo à frente (`against`), só conta no contato, e quem a leva recua em passos (`bashImpulse`, `shoved` em newton-segundo). Escudo contra escudo tem som próprio (`shield_clash`).
- f1d3cc5: A standing mannequin is a body of a destruction world (`createMannequinDestructible`: the world's rounds meet the drawn skin and leave entry and exit holes) and the test area has a shooting range (`createMannequinRangeModule`: targets at 3, 7 and 9.5 m). The bench's 9 mm (key `.`) now answers a press that misses with a knock, a puff and a line in the log.
- 4fab11a: Quem está se levantando leva golpe: soco, chute, rasteira e empurrão acertam o corpo como ele está desenhado, na região que a mira escolhe entre as expostas. Com o quadril abaixo de 75% da altura de pé (`FALL_AGAIN.stands`) ele volta ao chão a partir da pose em que está, sem salto (`fallAgainOf`), e se levanta de novo; acima disso reage como quem está de pé. Nocauteado no meio do levantar, fica no chão. O passo de quem recua ou se vira saindo da base de luta não troca mais as pernas num quadro só (o joelho girava cerca de 49 graus): a base sai enquanto as pernas do passo entram. O chute apertado durante outro golpe acerta quem levanta ou está no chão quando chega a vez dele, e o chute sai mesmo com o clipe de algum pé ainda por compilar. De joelho, com o tronco erguido (`isRaised`), o soco e o empurrão vão ao tronco que está sob a mira, e as mãos não atravessam mais o corpo no caminho. A rasteira mira onde a perna vai estar no contato (`MannequinAvatar.kickReachTo`). Quem volta ao chão não cai mais por dentro do jogador, que recua. O soco em quem se levanta escolhe a região e o ponto pela pose que a pessoa terá no contato (`risingPunchOf`); o soco guardado pega também em quem voltou a cair, e a mão não entra no corpo de quem se levanta; o chute só acerta se o pé chega (quem já saiu não leva). De frente, de lado, redondo e rasteira pegam em quem está de pé até 1,4 m com a mira até 22 graus para o lado. A volta em quem está deitado consulta a sala (`RoomViewControl.wayOf`: onde `moveBy` pararia, sem mover ninguém) e, sem lugar, o golpe vai à região seguinte. Limite conhecido: a cabeça de uma mulher deitada, a 0,72 m ou mais do peito dela, em terceira pessoa: o soco vai ao peito.
- 681251c: Níveis de detalhe e envio parcial dos ossos no manequim da GPU (multidões e hordas).

  - O assado termina com 3 níveis de detalhe (`MANNEQUIN_LEVELS`, um por fatia): os mesmos vértices agrupados em células de 4,5, 6 e 12 cm dentro das regiões dos ossos (os dedos se juntam à mão), sem misturar cores (cabelo e couro cabeludo, olhos e rosto, roupa e pele) nem, no nível 1, os dois lados de uma casca fina; cada grupo desenhado por um dos próprios vértices, então o nível mantém os ossos e os pesos do ajuste; as dobras que o colapso deixa (dois triângulos no mesmo plano, um sobre o outro) saem pela guarda de z-fighting do kit, e os triângulos sem área também. Homem médio: 54.028 triângulos cheio, 4.976, 1.553 e 501.
  - O lote desenha cada corpo no nível da sua distância à câmera (`commit(count, view)`; cheio até 8 m, depois 20 e 50 m, faixa de 10 % para não piscar na borda), uma chamada por superfície e nível com corpos; só os 20 corpos em movimento mais perto ficam no nível cheio (`fullBudget`, contado na multidão inteira, com faixa de um quarto para não trocar), os outros no nível 1; cadáver (`setStill`) um nível abaixo; `createMannequinCrowd().commit(view)`, a horda e a rua passam a câmera.
  - A textura de ossos sobe só nas linhas escritas entre os corpos desenhados (um `texSubImage2D`), nada quando nada mexeu; antes subia inteira a cada quadro (5,8 MB por lote).

- 54f4a66: A morte na horda. Quem morre já caído continua no chão, e quem morre levantando desaba da pose em que estava e no rumo em que estava, sem se erguer antes nem girar no chão. O morto de uma explosão é desenhado do estouro ao pouso (os corpos de `crowd.thrown`, vivos ou mortos) e chega ao chão já deitado. O lado da queda é escolhido uma vez pela multidão (`store.fallSide`, `Corpse.side`) e o cadáver é o mesmo depois que a câmera vira e volta.

  Novos: `fallSideOf`, `FALL_SIDE`, `FREE_SLOT` e `CARRIED_BODY` em `game-crowd` (`fallSideOf` segue exportado por `game-characters-three`); `identity`, `side`, `balance` e `balanceSeconds` em `Corpse`; `fallSide` e `landed` no store; `skeleton.tumblePose`, `skeleton.liftPose`, `skeleton.facePose`, `skeleton.tiltBetween` e o parâmetro `rootWeight` de `skeleton.mixPoses` em `game-characters`; `HordeCrowd.thrown` e `MannequinHorde.flightPoseOf`.

- c52a242: A mão e a pistola não tremem mais andando nem correndo, nas duas câmeras. A corrida tem a fase aérea que faltava (`DemoSequence.push`, `RUN_PUSH`): o corpo troca de pé sem o tranco de 9 g de um quadro. A vista pelos olhos do corpo não bate mais num limite seco, e o que está nas mãos é posto no olho do mesmo quadro (`MannequinAvatar.steadiedEye`), não no do anterior. Correndo, a arma baixa pende de um braço que cede ao sobe e desce do tronco, numa inclinação que o punho alcança.
- 9974b98: A marca da mira na tela e o soco saem da mesma escolha (corpo e região), nas duas câmeras, e a marca fica na região mirada até o fim do golpe. A marca mostra também o alvo mantido entre dois socos, e o solta quando ele cai, é nocauteado, some, quando o jogador troca de corpo ou quando o modo fecha. Mão erguida na guarda não põe mais ninguém ao alcance. O braço que bate, dobrado no caminho, chega estendido ao contato (`strikeUnfoldRate`). O golpe curto mede espaço e encurtamento no ombro e no punho com o corpo já abaixado.
- 1958995: Meia-volta mirando: com a pistola na mira, S duas vezes rápido vira o corpo 180° (S segurado continua recuando de frente para o alvo). A arma recolhe à guarda, a cabeça vira primeiro, depois o tronco e o quadril, os pés dão a volta em passos sem deslizar, e a arma volta à mira olhando para trás, em cerca de um segundo, à vista o tempo todo em primeira pessoa (`FirearmInHand.lead`); a câmera gira junto nas duas visões, somada ao mouse, e nenhum tiro sai no caminho. Vale com uma mão, duas, par de pistolas ou escudo, de pé, andando para a frente ou de costas, agachado ou ajoelhado (levanta ao agachado, gira e volta ao joelho); sentado no calcanhar e deitado não. Em primeira pessoa, com o tronco inclinado, a pistola fica mais ao centro e a mão de apoio alcança o cabo. A regra e a pose são genéricas (`skeleton.createAboutFace`, `skeleton.createAboutFaceBody`, números em `ABOUT_FACE`) e servem a outra arma trocando só a guarda; a ligação ao boneco é `createAboutFaceTurn`, e o estande recebe `player.turnView`.
- c402610: O golpe do jogador dá o passo que falta para chegar: soco, chute, rasteira e empurrão em alguém além do braço ou da perna levam o corpo até lá (`STRIKE_STEP.max`, 0,60 m, ou `strikeStep`), com os pés pisando de verdade, pelas regras de movimento da sala; andar para trás cancela. Quem levou o último soco continua sendo o alvo por 2,5 s: se recuou para fora do alcance, o soco vai atrás com o passo inteiro e o seguinte encosta. Núcleo genérico em `skeleton.strikeStepOf`, `createStrikeStep` e `createStepFeet`, com o alcance vindo como parâmetro (serve às armas brancas).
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

- e8165ee: O corpo da multidão reage ao tiro onde foi acertado. Antes o acerto só tirava vida: `damageWith` conhecia a região, mas não o ponto, a direção nem a força, então nada chegava ao desenho nem ao equilíbrio. Agora `shootCrowd` passa o impacto (`CrowdHit.impact`) e: a cabeça, o tronco, o braço ou a perna leva um tranco no sentido do tiro, somado ao clipe em curso e amortecido em menos de um segundo (`skeleton.flinchPose`), com a rajada limitada ao alcance das juntas; a força sai da energia e do momento do projétil, e nenhum corpo ganha velocidade com a bala; tiro pesado ou vários em pouco tempo fazem cambalear, perder ritmo ou cair (`FALL_CAUSE.SHOT`), e o tiro na perna derruba mais fácil; quem morre cai a partir da pose em que estava, para o lado do tiro. Liga por padrão só para acerto com `impact`; `createCrowd({ hitReaction: false })` desliga e `CrowdType.hitReaction` ajusta por tipo. O tranco é um exagero de leitura, para se ver a 20 m de frente, e não a física da bala (um projétil quase não move 75 kg): a força entre calibres segue a energia e o momento, o tamanho é escolha de desenho. Os pés ficam onde o clipe os tem; é a bacia que desce, só sobre a perna que carrega o corpo; quem está caído não cede a perna, encolhe para fora do chão.

  Muda o comportamento de quem já usa a multidão: para quem pode cambalear (`balance` ligado e `canFall`), um tiro com `impact` troca o atordoamento antigo (`hitStun`, parado) pelo cambalear, que começa parado pelo mesmo tempo e segue em `staggerSpeed` (que já não depende de `pressure`), e interrompe o golpe e a chamada; quem não pode cambalear (rastejante, tipo com `canFall: false`, multidão sem `balance`) continua com o atordoamento. Para voltar ao antigo: `createCrowd({ hitReaction: false })`.

  O formato do snapshot da multidão (`writeHordeSnapshot`/`readHordeSnapshot`) mudou: campos `hit*` e `flinch`, de 288 para 441 bytes por agente. Quem escreve e quem lê precisam ser da mesma versão; um snapshot gravado antes não serve.

  O efeito `impact_flesh` aceita a idade da infecção em `param`.

- 636b05b: `skeleton.createRegionAim()`: a linha da mira escolhe o corpo ao alcance, a região (cabeça, pescoço, peito, costelas, barriga, quadril, braços, pernas) e o ponto de contato na pele dela, com a normal e o `SegmentId`. Genérico (não conhece punho nem arma), estável na divisa e sem alocar por quadro. `skeleton.SEGMENT_OF_JOINT` diz o `SegmentId` de cada junta do esqueleto. Na sala de personagens, `?mira=1` (`aimReadout`) escreve a região sob a mira e marca o ponto de contato.
- 593a59f: Golpes de perto: abaixo da distância em que o golpe cabe, ele sai na variante curta do mesmo golpe (cotovelo dobrado, giro do tronco, menos força), e os braços param na superfície do corpo à frente em vez de atravessar (`createFightArms`, `createArmClearance`, `CLOSE_STRIKE_DEFAULTS`). Vale para o jogador, os NPCs e a luta entre dois corpos (Shift+L); nesta última a força do golpe não cai com o espaço. As três são só para o punho.

  A mão desenhada tem um teto único de velocidade em metros por segundo (`handSpeed`), igual a 30 e a 60 quadros por segundo: ela não salta ao recolher, ao dobrar, na troca de alvo nem na troca do braço que cede; e os braços desviam de onde a cabeça e o tronco do outro corpo estão indo (`ClearanceBody.late`).

- 1df776f: Soco em quem está no chão: vai para a região descoberta mais perto da mira que o punho alcança (cabeça, peito, barriga, lado, braço, perna), o corpo abaixa e avança para ela, e a região recebe o dano e a reação (`createGroundPunchAim`). O punho que para sobre o corpo, antes do ponto mirado, também conta (`createStrikeTouch`). Quadril, braço e perna do caído têm reação própria (`GroundBlowRegion`: o quadril torce, o membro atingido recolhe) e o corpo não é mais jogado para o lado quando a reação acaba. O gancho de baixo (uppercut) no tronco de alguém pequeno abaixa o corpo de quem bate.
- 9ed1423: Os socos do jogador vão para a região do corpo que a mira aponta: o corpo e a região são escolhidos quando o golpe é pressionado e valem até o contato; cada golpe tem as regiões que alcança de forma natural (`PUNCH_PLACES`), e reação, som, dano e defesa são os da região atingida. Mirado no quadril ou numa perna, o soco abaixa o corpo do jogador (virando para o alvo de lado) e acerta lá.
- 78a0fbf: O golpe que acerta um boneco soa. Porta nova `ModuleHost.bodySounds` (`HostBodySounds`: `swing` e `hit`) e `blockedSoundId`; `TestRoom.bodySoundsPlayed`. Na área dos bonecos soam jogador → boneco, boneco → jogador e boneco → boneco (dupla e luta), com som próprio no golpe defendido; nas lutas entre outros, os impactos dividem o grupo de vozes `body_blow` e os movimentos, o `body_swing`. O soco no rosto e o empurrão ficam mais altos, e o movimento do soco e do chute, mais baixo.

### Patch Changes

- 00cabcb: A primeira abertura do modo jogar da área do manequim fica jogável em ~2 s (antes ~6,5 s): os clipes do jogador além do andar e do correr compilam depois de os corpos estarem postos, e a resposta da encenação (`characters.stage-interaction`) traz as chaves do gesto, de modo que a thread principal não as resolve de novo ao chegar (8,8 s a menos). O alcance das juntas da fileira é lembrado por esqueleto.
- 2963d98: Sem coordenador de workers, reabrir a área dos bonecos antes de a conta do alcance terminar não refaz a conta de quem já tem resposta: cada repetição segurava o quadro por 2 a 3 s.
- d9eca86: Os músculos e órgãos do manequim têm de novo o volume deles: o diafragma, o romboide maior e o iliocostal torácico estavam do avesso, e o redondo maior, o iliocostal lombar e a parte abdominal do peitoral, achatados, porque o gerador do asset afastava as faces rentes sem olhar a espessura da peça. Agora a lâmina fina anda inteira, o grande dorsal é um sólido só (eram três cascas empilhadas) e as dobras da redução são desfeitas. As faces que piscavam entre os órgãos caem de 12 a 17 por corpo para nenhuma em repouso e até duas no andar. Um teste do kit reprova peça do avesso ou achatada no asset.
- e2d3525: Um buraco que chega à ponta de um tubo leva a ponta junto (o anel ficava desenhado no ar). O bloco arrancado de um poste tira do corpo só a largura dele. O gerador portátil é uma peça só. O bloqueio desce a luva ao tronco quando o soco não alcança o rosto, e o passo lateral abre os braços. O avatar do manequim mora em `src/avatar`. As pistolas montam em um terço do tempo: cilindros, guarda-matos e medidas são feitos uma vez e reusados.
- b2f2845: Boca do manequim: o fundo escuro ganha paredes que entram retas a partir das bordas dos lábios e se encontram nos cantos; olhando de lado com a boca aberta já não se vê através da cabeça. De boca fechada nada muda.
- c881193: O aceno mira a mão num ponto que é fração do braço do próprio corpo (a criança de braço curto deixava de alcançar o alvo fixo em metros), e a fileira e o palco da sala do boneco reservam para cada corpo o volume que os clipes de chão (rolamentos) percorrem, não só o raio das juntas em pé.
- f41a788: Andar e correr agachado e rolamentos do boneco.

  - `crouch_walk` e `crouch_run` (categoria locomotion): saem do mesmo gerador de marcha do andar e do correr, com a pelve mais baixa, joelhos e quadris flexionados e tronco inclinado (Steele, van der Krogt, Schwartz e Delp, J Biomech 2012, doi:10.1016/j.jbiomech.2012.07.028; tempos de Perry e Burnfield 2010). Pé plantado no apoio do andar para toda a fileira de corpos. Profundidade, alcance e passo são escolhas de projeto declaradas no código.
  - `roll_forward`, `roll_backward` e `roll_log` (categoria ground): rolamento para frente e para trás sobre o ombro e as costas (Lockhart et al., Int J Environ Res Public Health 2022, doi:10.3390/ijerph19074259; sem ângulos nem tempos na fonte, declarados no código) e giro lateral deitado no chão. O corpo avança pelo contato com o chão (sem deslizar) e volta à marca no fim do laço.
  - Faixa da pelve nas três direções passou de 180 para 540 graus (um rolamento gira o corpo todo, um ângulo contínuo). Nova checagem `support` no chão para trechos dinâmicos.

- 6fe61d9: Cabelo do boneco: a pele do couro cabeludo não aparece mais por dentro da casca (duas gotas claras no alto da cabeça da criança).

  - Causa: as linhas da casca eram uma fração do comprimento de cada coluna até a linha do cabelo, e a linha do cabelo caía 60 mm do alto da testa até a costeleta dentro de uma só coluna. Uma face reta entre duas colunas vizinhas virava uma corda por baixo do crânio redondo (até 9 mm), mais fundo que a casca de 4 mm.
  - Toda face da casca que cairia sob o crânio tem os cantos levados para fora pelas normais até ficar a pelo menos o vão do crânio (lido na normal do próprio crânio no ponto da face, não na média das normais dos cantos); abaixo das sobrancelhas o canto não passa do plano dos olhos.
  - Teste novo `mannequin-hair-skull.test.ts`: todo ponto de toda face de todo corte, em corpos de criança e adulto e em várias poses da cabeça, fica fora da pele.

- 63df1ae: Chute baixo e pisão em quem está caído (`chute-no-chao`).

  - `game-characters`: `KickKind` ganha `low` (peito do pé) e `stomp` (calcanhar); `GROUND_KICK`, `GROUND_KICK_REGIONS`, `groundKickKindOf`, `groundKickRegionOf`, `groundKickPointsOf`, `groundKickAimOf`, `groundKickReactionWeightOf` e `layGroundKickReaction` (a reação do corpo no chão: cabeça vira, costelas encolhem).
  - `game-characters-three` (sala de teste): olhando para baixo perto de um corpo no chão, a tecla de chute vira pisão ou chute baixo na cabeça ou nas costelas; olhando reto ou para cima sai o chute normal. O dano é o `FightVitals` dos outros golpes (limitado a 0); corpo nocauteado pelo chute acorda ao levantar; corpo já apagado só reage.

- ac535d7: Na luta o corpo vira de frente para o oponente na hora: `fightPivotOf(ângulo, quadril, lead)` é o pivô de lutador (0,3 s para um quarto de volta, tempo escolhido, não medido). Ele gira em torno do meio da base: a pelve anda 8,6 cm num giro de 90° e a distância ao oponente se mantém. Os pés trocam um de cada vez: um gira sobre a bola do pé (`FootMove.about: 'ball'`, a bola fica parada e o calcanhar descreve um arco) enquanto o outro dá o passo. Girando para o lado do pé da frente, o pé de trás passa primeiro; girando para o outro lado, o da frente. O `Stepping` começa na base, com `pelvis.held` (a pelve presa na altura da guarda do primeiro ao último quadro) e `pelvis.angles` (a inclinação da pelve na guarda), e aceita `rate`, as amostras por segundo; passos de duração zero colocam os pés na base. Sempre que um passo começa ou termina, há uma amostra nesse instante. O pé apoiado na bola dobra os dedos para cima.

  Na sala de personagens, o NPC atacado, em guarda ou em luta pivota assim que o jogador passa de 15° da sua frente. Antes, ele só girava devagar, com a cabeça primeiro, e só depois dos 72°. Um golpe lançado a até 1,5 m, fora do campo de visão, também é ouvido: o NPC começa a virar 0,25 s depois (`HEAR_REACTION`, tempo escolhido). Esse golpe ainda acerta, porque o corpo não viu o golpe ser armado e a guarda que levanta enquanto vira chega tarde. Os clipes de pivô ficam para depois dos clipes que a sala precisa para começar (`StepClips.later`); se um pivô for pedido antes de ficar pronto, ele passa à frente da fila. As pernas do clipe entram em 0,1 s sobre as que o corpo tinha (sem o salto de 8 cm da pelve no primeiro quadro), e a base em que o pivô termina fica nas pernas enquanto o corpo está na luta; o próximo pivô começa nela. Fora da luta, a base volta às pernas de repouso em 0,4 s. Fora da luta nada mais muda.

- d47fc7d: Guarda de luta, empurrão com a mão aberta e tempo dos golpes do boneco.

  - Guarda: cotovelos fechados junto às costelas (um de cada lado da linha média), antebraços quase verticais, punhos na altura da bochecha; base escalonada com o pé de trás girado para fora, joelhos flexionados, ombros a 30 a 45 graus da linha do adversário. Soco direto, uppercut, jab e gancho partem dela e voltam para ela (jab e gancho do corpo antigo eram a imagem espelhada da guarda e foram espelhados).
  - Empurrão: parte da pose pronta (mãos no peito), punho em extensão (62 graus, Ryu 1991 e o limite de 70 da junta), palma para a frente, dedos para cima, mãos na altura do ombro, pé de trás empurrando.
  - Tempo: golpe toca o ciclo inteiro (guarda parada, golpe, volta, guarda parada, 0,8 a 1,2 s) e as fases de arremesso, contato e retração seguem o nível de habilidade (`SkillLevel`, padrão `untrained`; Sensors 2021, 21(23), 7882). Seletor "Habilidade" na sala do boneco.
  - Dados em `src/skeleton/clips/stances.json` e `strike-timing.json`; `tools/body-clips/port-attack-clips.mjs` os aplica. Braço pendurado fica a pelo menos 10 graus do tronco (o uppercut e o chute frontal atravessavam costelas, pelve e coxa).

- 3623e5c: O boneco levanta do chão com o joelho da mão dominante primeiro. Sentado depois de um empurrão para trás, ele não rola mais de lado: o calcanhar dominante desliza no chão até o joelho subir, a outra perna fica estendida e a mão oposta vai ao chão, depois vem o outro joelho e a outra mão, o peso passa para cima dos pés e ele sobe de cócoras (firme) ou um pé de cada vez com o dominante à frente (cansado, às vezes bambeando). De bruços, e em toda subida que rola para a barriga (de costas, de lado, do quadril), o joelho dominante vem para baixo do quadril com a outra perna estendida, depois o outro, nunca os dois juntos. API nova no `game-characters` (`skeleton.ground`): `SEAT_RISE`, `seatRiseIdOf` e `firmRiseIdOf` (a subida firme de cada mão: o id sem mão é a forma do lado que ele já traz primeiro, a outra é `<id>_firm_<lado>`), e o `fallOf` com a mão escolhe a forma firme dela. No `game-characters-three`, o jogador pede ao entrar no modo as subidas da sua mão e pede de novo quando troca de mão (o canhoto não caía na sala).
- 1e253c8: O ciclo de caminhada do boneco deixa de dar pulinho.

  - Causa: o corpo se apoia no pé mais baixo (`poseSkeleton`), então a altura da pelve era a da perna de apoio, que encurtava 4,5 cm em 80 ms na saída do pé (o joelho dobrava antes de a outra perna receber a carga: o ciclo tirava o pé aos 50% e a literatura aos 60%) e a pelve subia e descia de 3 a 4 vezes por meio passo (cada junta parava a cada uma das 8 chaves, `smoothstep`).
  - `game-characters`: `plantStance` resolve quadril, joelho e tornozelo das pernas em apoio para a pelve seguir a trajetória de quem anda (duas subidas por passada, pico no apoio médio aos 30%, excursão de 4,8% da altura do quadril, mínimo no meio do duplo apoio) com o pé no chão, para qualquer corpo, e dobra mais o joelho do pé em balanço onde as chaves o raspariam no chão (folga de 1,4% da altura do quadril). `DemoSequence.cyclic` junta as chaves por um cúbico periódico monotônico (sem parar em cada chave, sem degrau na emenda; 50 chaves por ciclo); `lowestSupport` passa a aceitar um lado. As linhas do ciclo seguem Perry & Burnfield (saída do pé aos 60%, joelho 17 graus na carga e 57 no pico do balanço, quadril 28 no contato). Fontes em `walk-gait.json`. A corrida só ganha a interpolação contínua (ainda sem fase aérea).
  - `game-characters-three`: a guarda da virilha ganha 2 entradas de dívida (`full_f walk`, `strong_f walk`: 1 triângulo; a flexão do quadril no contato do calcanhar é agora 32 graus, antes 28).

- 5ce6acd: Os músculos da pelve e da coxa do boneco (nível anatômico) não saem mais da pele com o quadril flexionado fundo.

  - Causa: a pele sobre a pelve não mistura duas juntas, ela dobra (`skinLower` em `mannequin.ts`: setores girados, comprimidos e esticados em torno do eixo lateral dos quadris), e a camada de músculos misturava a pelve e o quadril linearmente, sem a dobra. Com o quadril a 110 graus o tensor da fáscia lata saía 25 mm, o glúteo médio 23 mm, o ilíaco 22 mm, o sartório 19 mm e o glúteo mínimo 14 mm; as origens dos isquiotibiais 6 mm a 30 e 70 graus.
  - Correção: os pontos dos músculos presos à pelve ou ao quadril passam pelos mesmos estágios da pele (`flexStage`, `hipStage`, `waistStage`, repartidos em preparar e aplicar; os mesmos `share` de `pelvis.ts` e `shareGroin`), sem segunda implementação (`anatomy/fold.ts`, `lowerFold`). Depois: tensor 9 mm, ilíaco 4,4 mm, sartório 4,4 mm, glúteo médio 2,7 mm, glúteo mínimo e isquiotibiais abaixo de 1,5 mm. Restam o joelho (a pele dele não dobra) e as quinas do setor da dobra, com teto declarado em `anatomy-muscles-hip-fold.test.ts`.

- d3ddb83: Os bonecos da área socam o jogador, e o jogador sente e se defende.

  - `createStrikeArm` (SDK): o braço de um golpe levado do clipe até a mira pela cinemática inversa do braço, um só para o soco do jogador e os dos bonecos.
  - Lutador ataca primeiro um jogador em guarda perto dele (alcance do golpe e mais um passo) a cada 1,5 a 3 s (sorteio fixo por corpo), jab ou direto pela distância; dá no máximo um passo, nunca persegue. Defensivo só quando encurralado (jogador ao alcance do braço por mais de 2 s enquanto bloqueia); destreinado nunca. Andar até um corpo continua pacífico. O contra-ataque também passou a ser mirado.
  - O punho segue o rosto do jogador até 0,15 s antes do contato e acerta só se chegar a 3 cm dele; quem sai na hora (S, A/D) leva um erro.
  - Sala: `strikePlayer` (tranco da vista de 3 a 6 graus na 1ª pessoa, volta em 0,25 s; borda da tela pisca; `RoomAvatar.hitBy` faz o corpo reagir; `playerHits`), `RoomAvatar.guard` (botão direito com as mãos livres levanta a guarda; com algo na mão continua arremessando) e `addKeyHelp` (teclas da página na ajuda F1).

- e81d915: Pescoço do boneco pela secção medida, trapézio em rampa.

  - `neckSectionOf` e `NECK_SECTION_STATION` (`game-characters`): a secção do pescoço por altura medida no BodyParts3D (CC BY 4.0, `tools/anatomy-asset/src/neck-sections.ts`), entre os marcos do corpo (fúrcula e queixo na frente, C7 e a base do crânio atrás), sobre a largura e a profundidade do pescoço da ANSUR de cada corpo.
  - O boneco desenha o pescoço por essa secção (esternocleidomastoideos na frente, nuca até o crânio atrás, o pescoço sob o queixo indo até o queixo desta cabeça) em vez de um tubo de 56 % da largura medida.
  - O tronco sobe dos ombros ao pescoço por uma curva por direção (o trapézio), saindo pela inclinação do próprio tronco e chegando ao pescoço por ele: sem a placa larga até C7 com degrau.

- 3e41802: Tiro no ombro ou no braço não levanta mais o ombro: ele vai para trás e para baixo com o giro do tronco, o braço ferido pende e a outra mão segura o ombro (`createArmHitLayer`, lugares `armL`/`armR` do `hitBy`). A mão que segura o ombro não levanta a própria clavícula.
- e086614: As vértebras do pescoço voltam a seguir a base medida (C7 atrás da cervical): o acerto do registro dos ossos tinha saído junto com a restauração do rosto (#923). A pele não muda.
- 985ed11: O corpo que se dobra com um golpe não leva mais a cabeça para dentro de quem bateu: `skeleton.createHeadRoom` recua o quadril, com os pés no lugar, só o que falta de espaço entre a cabeça dele e o olho e a cabeça do outro (`skeleton.HEAD_ROOM`: folgas, limite e tempos). Na sala de teste, a meio metro, o soco na barriga deixa de abrir a cabeça do alvo na câmera em primeira pessoa, e a dobra continua inteira. A folga vale também antes do golpe: o alvo inclinado na guarda recua devagar enquanto o punho vem (`HEAD_ROOM.near`), e o queixo não aparece mais aberto no quadro do contato.

  Limite conhecido (`it.fails` "KNOWN LIMIT" em `mannequin-head-room-approach.test.ts`): o segundo soco no quadril de quem já está dobrado sobre o jogador ainda leva a cabeça do alvo para dentro da do jogador (3,9 a 5,7 cm) e a 3,9–6,8 cm do olho; o quadril já recuou o máximo.

- 26707df: O cabelo volta a assentar no contorno desenhado da cabeça (`outline` dos anéis): a restauração do rosto (#923) levou junto o suporte do `hair.ts` e a casca passava por baixo da pele na têmpora. Rosto e pescoço não mudam.
- 8682300: Em 1ª pessoa, com o corpo do jogador caído (queda, deitado, subida), a câmera dele não desenha o próprio tronco nem o pescoço aberto: a vista fica no olho da cabeça caída; ficam as pernas enquanto o quadril está fora do quadro, e cada antebraço com a mão enquanto o cotovelo está fora dele (a ponta aberta do braço nunca aparece). Sombra, espelho e 3ª pessoa seguem com o corpo inteiro.
- c8ea7c3: A vista de 1ª pessoa acompanha a cabeça do corpo em toda queda (`RoomAvatar.headElevation` e `RoomAvatar.falling`), inclusive a que termina de bruços (empurrão pelas costas): no máximo 25° para cima (o horizonte fica na tela) e 60° para baixo, sem estalo (antes ia a 60° em cerca de 50 ms) e sem o mouse passar desses limites durante a queda. Um corpo que não diz `headElevation` continua indo a 60° para cima, como antes. Na rasteira, a vista só volta ao olhar quando o corpo termina de levantar.
- 04548c5: `corpsePlaceAt`: o corpo de quem morre correndo aparece (desenho e física) onde morreu e vai até onde o registro diz que ele fica.
- d3378a1: O jogador não entra mais no corpo de ninguém: fora da borda da arena o andar passa a respeitar o que está no caminho, a trava de um módulo (`addBlocker`) recebe `from`, de onde o jogador parte, e só barra o passo que aprofunda; quem cai, está no chão ou se levanta barra onde é desenhado, e o jogador em cima de quem se levanta recua.
- 6251437: Na primeira pessoa, o direto dado abaixado arma o punho por baixo do olho, e não rente a ele: a mão que bate passa a pelo menos 6,5 cm da câmera (passava a 5,0, e aparecia cortada).
- d19d3e4: Estaciona o golpe na mira (`specs/golpe-na-mira-design.md` §13.10): o golpe de arma branca volta a ser desenhado pelo movimento escrito, com a ferramenta presa na mão. Saem `armPinAt`, `WeaponFx.blowDecisions` e as métricas `blows_prepared`, `blows_decided_late` e `blow_begin_ms`.
- 0828bf6: Quem levanta na horda fica de pé onde o levantar o deixou, virado para onde ficou, e só então se vira para o alvo pelo giro da multidão: antes o desenho desfazia o giro (180 graus de costas, 90 de lado) e o deslocamento (até 0,5 m) em 0,2 s, e um osso saltava até 1,3 m num quadro.

  Novos: `skeleton.KNOCKOUT_RISE_EXITS`, `skeleton.RiseExit` e `skeleton.movePose` em `game-characters`; a opção `balance.getUpExits` (padrão `KNOCKOUT_RISE_EXITS`; o agente para antes de uma célula bloqueada) e o evento `stand` em `game-crowd`. Quem desenha a horda com um levantar que termina no lugar passa as saídas zeradas.

- bd5fd93: O jogador e os corpos da sala voltam a cair no empurrão e no esbarrão: a queda não é mais recusada enquanto as levantadas cansadas não chegaram (cai na forma firme), a forma do levantar é escolhida na hora de levantar, e um corpo que está girando no lugar leva o esbarrão em vez de ser atravessado.
- 96414e0: Quem está junto de um corpo que se levanta recua tão depressa quanto a bacia dele vem: antes recuava sempre a 0,8 m/s e a bacia, que chega a 1,65 m/s, entrava até 17 cm na distância entre os dois. `fallNpc` derruba um corpo da sala escolhendo o jeito de levantar, para as conferências.
- 6215d9a: Levantar do chão sem paradas e girar no chão como quem rola. O corpo que vira de costas ou de lado para a barriga mantém a cabeça apontada para onde estava (antes girava 90 a 180 graus sobre o chão, como um ponteiro) e por isso levanta olhando para outro lado: quem põe o corpo de pé depois de um `*_get_up_*` soma `ground.endHeadingOf(animação)` ao giro do corpo. O jogador em terceira pessoa, os bonecos, a luta e os pedestres da sala já fazem isso.

  Novos: `ground.endHeadingOf`, `ground.turnBody`, `ground.axisOf`, `heading`/`axis` nas chaves de chão, a postura `fours_back`, `RISE_ONSET`, `RISE_PUSH_CARRY`, `FreeWalk.turned`; em `game-crowd`, `moveBy` recebe o giro (opcional).

  Em primeira pessoa (ou com a arma na mão) a vista gira junto com o corpo durante o giro no chão, em vez de ficar olhando para dentro do tronco, e volta suavemente no trecho final da subida, com o corpo virando junto: o jogador termina olhando para onde olhava antes da queda (somado o que o mouse mexeu). `createRiseView().step` recebe o `dt` do quadro.

  O pedestre que levanta virado só anda depois de estar a menos de 60 graus do caminho, e quem para para reclamar só se vira depois de de pé. `FreeWalk.turned` passa a não devolver nada e a partir da vista atual quando o corpo a seguia. `Player.update` da sala aceita o tempo do tombo à parte (parado na pausa). A rasteira em primeira pessoa só levanta a vista no fim da subida.

  Ao levantar, o lugar do jogador vai até onde o quadril ficou (`RoomViewControl.moveBy`, novo: anda pelo chão e para no que está no caminho) antes de o corpo voltar ao rumo, então ele fica de pé onde levantou, sem o salto de até 1 m nem o escorregão. Se uma parede segura o jogador, o corpo volta para o lado livre aos poucos. Funciona também nas áreas fora da borda da arena, numa sala com motor de física. Sala sem `moveBy` mantém o comportamento antigo. O pedestre virado por ter levantado continua virando antes de andar mesmo que os outros o segurem no meio do giro.

  Dívida conhecida: no empurrão de lado o ponto mais arrastado do corpo ainda soma 33,5 cm no giro (homem de 1,76 m; a meta era 30).

- f51f57b: A área do manequim reaproveita esqueletos e encenações já resolvidos ao ser aberta de novo (também com workers); a primeira abertura não mudou.
- c34fda5: Na primeira pessoa, abaixado para socar baixo, a mão de trás da guarda espera embaixo, fora do plano próximo da câmera: ela e a mão que bate não aparecem mais cortadas e abertas. A terceira pessoa e os socos de pé ficam iguais.
- b504a8b: A mão de quem leva golpes seguidos não salta mais no quadro depois do contato: a pose que o corpo tinha entra na nova antes de os braços serem afastados do jogador, e não depois.
- 8465871: Soco em quem está caído: as mãos do jogador não atravessam mais o corpo deitado, na ida nem na volta. Os braços passam a desviar também de quem está deitado (antes, só de quem estava em pé), a mão livre volta mais alta para a guarda baixa, e o uppercut desce sobre o corpo em vez de subir por dentro dele.
- ae42e54: perf(characters): the muscle layer builds in about a third of the time (flush-sheet parting looks again only at the faces a pass changed, numeric grid keys; the settling under the skin gathers each cell's triangles once and skips the ones past the nearest point), byte for byte the same layers
- 6e0de44: A camada de músculos do boneco volta a ficar verde na main (`anatomy-muscles.test.ts`), e o peito do pé deixa de ser rampa.

  - Causa: o registro do pé (`register.ts`) levava a altura do peito do pé do tornozelo ao nó de 0,4 da linha tornozelo-bola em rampa reta; no corpo magro o peito real da pele fica abaixo da rampa e os tendões do tibial anterior e do extensor longo dos dedos saíam da pele (15 mm em repouso, no corpo magro). O teste mede só 14 vértices extremos por peça, então a marcha nova (#898) mudou quais vértices eram medidos e expôs a dívida.
  - Correção: nós a cada 0,1 da linha (0,1, 0,2, 0,3) acompanhando o topo dos anéis da sola; tibial anterior 9 para 5,5 mm, extensor longo dos dedos de 15 para 6 mm, navicular 9 para 6 e tálus 11 para 8 no livro-razão dos ossos.
  - Livro-razão dos músculos regravado com a medida: o ombro do #894 (centro glenoumeral mais baixo) baixou dezenas de entradas que não tinham sido regravadas; duas subiram (triceps_long 30,5 para 37,5 mm, trapezius_descending 14 para 15,5 mm) e as faces coincidentes da marcha (§13) de 1 para 5 em average_m e 0 para 1 em full_f, com a causa registrada no próprio livro-razão.
  - Pesos do asset: a cabeça longa do tríceps, que o asset pesava meio escápula, meio úmero no meio do braço, agora vai com o úmero ao longo da fibra (`ON_THE_SHAFT` em `tools/anatomy-asset/src/pack.ts`, asset regerado pelo gerador oficial): triceps_long 37,5 para 1,5 mm.
  - Camada assentada sob a pele (`settle.ts`, `rest-skin.ts`): onde a pele existente é mais rasa que a anatomia medida (nuca, dorso, mão, perna), a camada assenta abaixo dela, pela distância à pele (folga declarada de 2 mm, espalhada pelos vizinhos que se movem juntos); vale para todo músculo e todo corpo, sem depender do pescoço (#911). O boneco só guarda a pele em repouso (`skinAtRest`) ao fim de `createMannequin`. Livro-razão: de 35 entradas para 15; trapezius_descending sai do livro (era 15,5 mm); extensor_carpi_ulnaris sobe de 4 para 7,5 mm; faces coincidentes na marcha: average_m 4 para 3, full_f 1, child 0 para 2 (dívida aberta nos pesos de cada camada).
  - Rodada 4: a torção do antebraço só bloqueia a pele abaixo dela (a do quadril não); tendões que só têm pele de torção por perto assentam pela metade (extensor_carpi_ulnaris volta a 4 mm). Pesos do asset: coracobraquial vai com a diáfise do úmero (`ON_THE_SHAFT`) e os três vastos dividem um campo de peso ao longo do fêmur (`SHARED_FIELD`), regerado pelo gerador. Livro-razão: 13 entradas, nenhuma acima da rodada 2; faces coincidentes na marcha average_m 3, full_f 1, child 0 (não sobem em relação à rodada 2).

- ed7120d: Anatomia do manequim: vértebras, costelas de cima, músculos e órgãos da base do pescoço dobram com a mesma lei da pele (`anatomy/neck-base.ts`); com o pescoço para trás eles já não saem pela nuca.
- 62de836: A pele do tronco acompanha a cintura escapular (a clavícula e a escápula já não saem dela quando os ombros vão para trás) e a dobra da virilha passa por fora da espinha ilíaca quando o quadril flete, em vez de atravessá-la. O corpo em repouso não muda.
- 6d690cb: A pele do quadril e da coxa não estica mais com a perna muito dobrada (soco baixo, chute circular): a dobra acompanha o eixo da coxa já flexionada e a flexão acima de 120° é lida sem dar a volta.
- 6cf9137: Quem está em luta vira para o jogador a tempo: os clipes dos corpos em luta são resolvidos primeiro, e um pivô pedido "para depois" que já estava sendo resolvido cede a vez ao pedido agora.
- 0e53851: Todo golpe que toca um corpo aparece nele desde o quadro do contato: no rosto a cabeça vai com o golpe, no corpo o tronco dobra, na guarda alta, baixa ou encenada o braço cede e o tronco absorve, com os pés no chão. `blowReactionOf`, `createBlowReactionLayer` e `createPoseCarry` são a regra pura (direção, força, região, guarda e massa; números em `BLOW_REACTION_RULES`), para qualquer golpe e qualquer corpo. O olhar não desfaz mais o recuo da cabeça, e o golpe antes de a encenação ficar pronta também tem reação e dano.

  Muda o ritmo da luta: quem se defende e recua dá o passo para trás 0,2 s depois da defesa, em vez de 0,5 s.

- 32f4776: Pedestres andam pelo motor de física e a rua deles é montada pelo game-kit-scene.

  - `createPedestrianFlow` (game-crowd) pede `physics: { loop }`: cada pedestre é uma cápsula que anda no mundo do host (`createCharacter`, sombra na camada `character`). O fluxo decide a velocidade (desvio, separação, borda da rua) e entrega a `moveCharacter` na fase `actors` do laço; o motor move, separa e o fluxo lê onde o corpo foi. Sai o integrador próprio (`agent.x += agent.vx * dt`) e o empurrão por posição. `flow.step(dt)` devolve os esbarrões dos passos que o laço deu; quem é dono do laço o avança. Novos: `dispose()`, `frameMs`, `PEDESTRIAN_DEFAULTS.height`, `strength`, `touch`.
  - Esbarrões da semente 1 (30 pedestres, 60 s): 25 → 16. Duas cápsulas nunca entram uma na outra: só se tocam apertadas na pele de 2 cm do motor, e a separação as vira antes.
  - `attachStreetStretch` e `drawStreetKerbs` (game-kit-scene, entrada própria `@adatechnology/game-kit-scene/stretch`): um trecho reto de rua sem mundo (asfalto do game-urban e a guia do `attachStreet`, que agora usa o mesmo `drawStreetKerbs`).
  - A sala de personagens recebe a rua da página (`streetGround`) e os pedestres andam na física da sala (`host.physics`).
  - Pedestre caído vira cápsula baixa (sem coluna invisível) e volta a ficar em pé ao levantar; o fim do cambaleio e o `moveBy` andam o corpo pelo motor (varrido, nunca dentro de outro) em vez de teleportar. Esbarrões da semente 1: 16 → 15.
  - `PlayerState.radius` (game-contracts, opcional; a sala de teste passa `PLAYER_RADIUS`): a rua usa o raio real da cápsula do jogador, e o jogador correndo volta a derrubar o pedestre.

- e9f4b62: O sobrevivente morto cai com a queda de nocaute do SDK, para o lado do ataque (`Survivor.blowX`/`blowZ`), a partir da pose e da altura em que está (agachado, não levanta para cair), e fica na pose final dela. Antes ia de em pé a deitado em 0,2 s, pela mistura para o clipe de deitar.
- 7afc1f1: Soco mirado com o quadril virado para longe da mira (o pivô do gancho): o tronco vem atrás antes de a trava do plano do peito empurrar o braço; o gancho bloqueado para na guarda, não 7 cm antes.
  Chute com passo em quem se levanta: o passo e a mira vão à região como ela estará no contato; a rasteira não persegue a canela enquanto o corpo sobe.
- aa1c39a: O soco num corpo no chão vai à região que estava sob a mira ao apertar, também quando os quadris do caído impedem o passo reto até ela (a cabeça de quem caiu para longe do jogador): o jogador dá a volta nos quadris, sem chegar mais perto deles do que já está, até onde o punho alcança a região descoberta. Antes o soco ia à região mais próxima ao alcance (o peito) e a marca mudava durante o golpe. Sem lugar dentro do passo de um golpe, segue como antes. Socos em quem está de pé não mudam.
- ad141a7: Soco em quem ja se levantou tem reacao de quem esta de pe; nocauteado levanta sem salto de pose; o boneco do par avanca a reacao uma vez por quadro; o golpe no ar quando o jogador cai nao volta depois.

  Saem `armStop` do avatar do boneco e `ArmClearance.stoppedBy` (ninguem lia). O recuo do quadril volta suave quando uma acao encenada ou a luta entre os corpos comeca no meio de uma reacao, e o punho recolhido sob o olho acompanha a troca de camera sem salto.

- 52cf9f6: Socos de perto: a mão presa junto ao rosto contorna a cabeça em vez de atravessá-la, as duas palmas do empurrão vão ao alvo também de lado, a bacia não salta no pivô de quem levou um golpe na postura de luta, e sem ninguém na linha da mira o golpe vai a quem está à mão antes de quem pede um passo.
- 15a5f6c: Name the soft-tissue low-pass blend factors, so the velocity estimate filter is not read as a motion integrator. Same values.
- ed4f5f2: Drive secondary motion from the animated pose on individual and GPU-instanced mannequins. Stabilize the first-person walking view and retain the player's physical displacement during crowd bumps without a camera jolt.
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
- Updated dependencies [64cc021]
- Updated dependencies [3e41802]
- Updated dependencies [6ca0d36]
- Updated dependencies [985ed11]
- Updated dependencies [ac0e219]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [851ea95]
- Updated dependencies [8b48faf]
- Updated dependencies [04548c5]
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
- Updated dependencies [22f8efd]
- Updated dependencies [e8165ee]
- Updated dependencies [0e53851]
- Updated dependencies [636b05b]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [e9f4b62]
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
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-crowd@0.9.0
  - @adatechnology/game-player@0.20.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-physics@0.14.0
  - @adatechnology/game-audio@0.16.11
  - @adatechnology/game-characters-people@0.7.3
  - @adatechnology/game-fluids@0.9.2

## 0.26.0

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

### Patch Changes

- Updated dependencies [9b0e62d]
- Updated dependencies [a5a7694]
  - @adatechnology/game-characters@0.5.0
  - @adatechnology/game-characters-people@0.7.2

## 0.25.0

### Minor Changes

- be38f00: Cortes de cabelo do boneco novo, cada um com quem o usa.

  - Tabela tipada de cortes (`HAIR_CUTS`): curto masculino com degradê, comprido solto, rabo de cavalo, coque, chanel, infantil curto, infantil com marias-chiquinhas, careca, calvície masculina (Norwood 3 e 6) e crespo/afro volumoso. Cada corte lista quem o usa (`male`, `female`, `child` ou `any`); `hairCutsFor` filtra e `defaultHairOf` dá o corte do corpo pelo sexo e pela idade. Os ids antigos (`short`, `medium`, `long`, `tied`) saíram.
  - A sala do boneco oferece só os cortes que cabem no corpo escolhido e a fileira veste cada corpo com o corte do seu sexo e da sua idade.
  - A linha do cabelo desce até a costeleta, no meio da orelha (Farkas, 1994), sem passar do plano dos olhos.
  - Rabo de cavalo que afina para a ponta, com seção achatada e mechas; coque e marias-chiquinhas; a calota ganha mechas irregulares, risca e a espiral da coroa.
  - O cabelo que pende cai com a gravidade quando a cabeça abaixa (corrente de mechas por quadro, sem alocação: a gravidade entra e a última usada ficam em `Float64Array`, não em argumentos nem em variáveis do fechamento, que alocavam 32 B por chamada já otimizada e mais até lá).

- de8c3e4: Variações de corpo na sala do boneco: grupos de corpos e testes na grade.

  - `anthropometry.json` ganha `body.variants` com as estaturas de fonte: P5/P95 do ANSUR II por sexo (altura baixa e alta), adolescente de 15 anos (CDC 2000 P50), perda de altura do idoso (Sorkin 1999) e a perda de músculo com a idade (Mitchell 2012).
  - Sala do boneco: seletor de grupo de corpos (atual, alturas, idades, gordura, músculo) que troca a fileira; cada grupo tem os extremos e o meio do seu eixo. A fileira padrão não muda. Corpos novos: baixa e alta (f/m), adolescente, idoso, androide e ginoide, músculo fraco.
  - `mannequinGridOf` (todos os corpos de todos os grupos) e `mannequinMeasuresOf`; os testes do boneco rodam na grade.

- cf70d61: game-shapes: Catmull-Clark subdivision of a quad mesh as linear stencils (`catmullClarkStep`, `applyStencil`, `refineGrid`, `packStencil`/`unpackStencil`), `catmullClarkLimit` (the limit position and normal of every vertex), pure geometry. game-characters-three: the mannequin's lower trunk is a pants-shaped cage subdivided twice (stencils generated at build time), replacing the split ring and Hermite columns.

### Patch Changes

- 7604642: Catálogo de animações do esqueleto puro e os 14 golpes do corpo antigo portados para ele.

  - `skeleton.BODY_ANIMATIONS` / `bodyAnimationsOf(skeleton)`: cada animação com id, categoria (`ANIMATION_CATEGORIES`), nomes em en e pt-BR, duração, quadros no formato das sequências de demonstração, legendas e eventos.
  - `src/skeleton/clips/attack-clips.json`: os 14 clipes de `attack-clips.json` convertidos uma vez (`tools/body-clips/port-attack-clips.mjs`) para as juntas do esqueleto, dentro dos limites; o JSON antigo fica intacto para o corpo antigo.
  - Sala do boneco: seletor de categoria e de animação lidos do catálogo; palco e fileira tocam a escolhida, com a legenda traduzida.

- Updated dependencies [7604642]
- Updated dependencies [de8c3e4]
- Updated dependencies [cf70d61]
- Updated dependencies [27b8380]
  - @adatechnology/game-characters@0.4.0
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-characters-people@0.7.1
  - @adatechnology/game-shapes-three@0.6.1

## 0.24.3

### Patch Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-characters@0.3.2
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-fluids@0.9.1
  - @adatechnology/game-render-three@0.7.3

## 0.24.2

### Patch Changes

- Updated dependencies [4de27b9]
  - @adatechnology/game-fluids@0.9.0

## 0.24.1

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-characters@0.3.1
  - @adatechnology/game-fluids@0.8.10
  - @adatechnology/game-render-three@0.7.2

## 0.24.0

### Minor Changes

- cd62457: Uma convenção só de lados no corpo (spec 027): o personagem olha para +z, a esquerda dele é +x e a direita −x. As chaves de pose (`armL/armR`, `elbL/elbR`, `armLz/armRz`, `legL/legR`, `kneeL/kneeR`), os canais dos clipes, `mirrorPoseClip`, as posturas dos mortos-vivos e os cortes do construtor chamam de esquerdo o membro que está em +x (antes o braço em +x se chamava `armR` e a perna em −x `legL`). O rig ganha os campos nomeados `armL`, `armR`, `legL` e `legR` (nenhum índice de lista carrega lado); `RestPose` e `GaitSample` passam de lista para `{ L, R }`. Nenhuma pose, tamanho ou desenho muda: os hashes de matriz de todos os nós de cada clipe, marcha e estado do avatar ficam idênticos.

### Patch Changes

- Updated dependencies [cd62457]
  - @adatechnology/game-characters@0.3.0
  - @adatechnology/game-characters-people@0.7.0

## 0.23.0

### Minor Changes

- a188b1f: Amostrador de pose da matriz de ações (spec 025, TA.0 passo 4). `PoseHost` ganha `key(code, down)`; `createHeadlessRoom` devolve `HeadlessRoom`, a sala com o teclado do jogador (`key` despacha o `KeyboardEvent` na janela; a sala não ganha método). `@adatechnology/game-characters-three/testing` exporta `sampleActionTimeline` (24 amostras por fase em passo fixo de 1/60 s, lidas do corpo que a sala posou), `firstPersonArmOf` (a leitura única do braço de primeira pessoa), `locomotionDriver`, `pickUpDrivers` e `handUseDrivers`.

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-characters@0.2.53
  - @adatechnology/game-fluids@0.8.9
  - @adatechnology/game-render-three@0.7.1

## 0.22.6

### Patch Changes

- 87cf302: O material do corpo de um líquido (`liquidBodyMaterial`) mora agora no `game-render-three`, o adaptador compartilhado: o `game-fluids-three` desenha os líquidos com ele (e continua a reexportá-lo) e a água nas mãos do `game-characters-three` o importa de lá, sem um adaptador de domínio importar outro. Continua um material só para a água em todo lugar.
- 6499fa5: Fechar os dedos na coisa segurada (`createFingerWrap`) custa uma fração de quadro: o fechamento fica guardado por pose relativa, a busca se reparte em vários quadros por um orçamento de unidades (`FINGER_WRAP.budget`) e mantém as pontas fora da arma enquanto anda, peças que são caixas viram 12 triângulos e cada peça passa por uma caixa no quadro da mão antes da grade. Recarga da M240B em 1ª pessoa: de 4,3 ms por quadro na média (pico 56 ms) para 0,1 ms (sob carga). `FINGER_WRAP` e `FINGER_WRAP_WORK` saem em `/testing`.
- 517f410: Deitado de barriga para cima, um olhar para os pés dobra o pescoço como o de uma pessoa (o queixo para o peito, a cabeça sai do travesseiro): o olho passa por cima do peito e vê os pés. Antes o pescoço não dobrava deitado, o olho ficava abaixo do alto do peito e a primeira pessoa via uma massa de camisa a um palmo da câmera.
- 8f92f2f: Ferramentas de duas mãos em 3ª pessoa (picareta, machado, lança, katana, pá, marreta, tacos): seguras pelo cabo à frente do peito, de cabeça para cima e cruzadas para o ombro de apoio, nunca no ombro como arma. O repouso é função da pegada e do corpo: o cotovelo procura o giro a partir do lado padrão (não de onde estava); a mão pedida para onde o último alcance a deixou, medido no corpo, fica com aquele braço (o alcance não reproduzia a própria resposta e a ferramenta deslizava quadro a quadro); e o peito gira para a pegada de apoio do repouso (`HandTargets.chestToward`, novo no contrato), não para onde a mão de apoio foi parar. A mão de apoio fechada num cabo que atravessa o punho gira em volta dele para o pulso ficar na sua faixa.
- 2e01d56: Braços em primeira pessoa: quando o ombro desenhado entra na vista (trazido para a frente por uma mão longe, dentro da geladeira ou do armário, ou atrás de um antebraço deitado ao longo da mão), a manga de cima começa onde a linha do braço sai da vista, e não mais no ombro: a manga não termina mais num corte reto na tela nem aparece solta saindo do ombro.
- f9b37c3: Os dedos e o polegar fecham na superfície da arma que a mão segura, pelo mesmo `createFingerWrap` dos itens: o polegar não some mais dentro da arma ao mirar. `HeldTool` (game-contracts) é a arma que cada mão segura como desenhada; o módulo a empresta junto com os alvos (`setHandTargets(source, seat, held)`) e a sala chama `grasp` dos braços da 1ª pessoa e do corpo da 3ª com ela. O módulo de armas responde pelo nó desenhado (`Viewmodel.heldObject`, `WeaponFx.held`). O fechamento (`createFingerWrap`) passa a tratar o dedo que toca a coisa em todos os giros (polegar sob o guarda-mão): escolhe o giro com menos dele dentro, medido por paridade de cruzamentos em cada malha.
- Updated dependencies [87cf302]
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
- Updated dependencies [a485465]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-characters@0.2.51
  - @adatechnology/game-fluids@0.8.8

## 0.22.5

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0

## 0.22.4

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-characters@0.2.50
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-render-three@0.5.14

## 0.22.3

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-characters@0.2.49
  - @adatechnology/game-render-three@0.5.13

## 0.22.2

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-characters@0.2.48
  - @adatechnology/game-render-three@0.5.12

## 0.22.1

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-characters@0.2.47
  - @adatechnology/game-render-three@0.5.11

## 0.22.0

### Minor Changes

- a9c9098: `ARM_REACH` and `HAND_GROUP_BASIS` (the axes of `HandPose` in the body's hand group) are exported, so a test reads where the palm is from the rig instead of copying the numbers.
- 383663d: A reload takes what it loads from a real place of the body (the vest's magazine row, the belt pouch, the dump bag: new body sockets `pouchChest`, `pouchBelt`, `pouchBag` and `ModuleHost.bodySlot`), carries it to the gun in the hand and the old magazine falls as a physics body. A hand that goes to a part of the gun (charging handle, slide, bolt handle, safety) now stays outside the gun's solids and a hand on a part that turns turns with it.

### Patch Changes

- 9cdf9fe: A bow is reloaded from a hip quiver: the body has a `quiver` place (on the drawing hand's side, behind the holster), and the drawing hand takes a new arrow there and nocks it (`reload-feed.json` family `bow`, item `arrow`).
- f585e28: A first-person hand whose target goes behind the plane of the eye (the left hand fetching a belt box from the dump bag at the hip) leaves the view and the arm hangs at rest until the
  hand comes back in front, instead of reaching there from shoulders placed for the view's framing, which folded the elbow past its range (159 degrees in the M2's reload).
- 2efde4b: The weapon hand stays on its grip under sustained fire. A gun's muzzle climbing under a burst brought its grip to within 5 cm of the plane of the eye, and the first-person arms counted
  that hand as gone behind the eye (7 weapons: the arm hung at rest, 17 to 38 cm off the gun); a hand now leaves the view only 10 cm behind that plane. In third person the M2 on its tripod
  and the bows are held at a grip within the arm's reach (the palm was 11 to 21 cm short of it). `hand-on-grip-first/third.test.ts` fire every weapon in each trigger style it has (single,
  burst, held) in each camera and keep the weapon hand's palm within 2 cm of its grip.
- Updated dependencies [383663d]
  - @adatechnology/game-contracts@0.54.1

## 0.21.1

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-characters@0.2.46
  - @adatechnology/game-render-three@0.5.10

## 0.21.0

### Minor Changes

- 2ef7deb: In third person a gun is held where this body's hand gets to, not at a grown body's metres. `ModuleHost.holdFrame` answers a `HoldFrame` (a `HandPose` with `reach`, the arm's length from the shoulder joint to the middle of the palm); the player avatar measures it from its own bones (`PlayerAvatar.armLength`, `RoomAvatar.armLength`, `ArmReach.length`) and the test room lends it. `BODY_HOLD` keeps the grips of a grown body (`BODY_HOLD.reach` 0.593 m) and a body that reaches less far or farther holds every grip in proportion (hip, handgun, one-hand tool, a gun in each hand, the shouldered grip and a tool put away). A 1.60 m body with arms at 92 % had the weapon hand's palm 2 to 9.6 cm short of its grip with 30 guns of the catalogue (M134, MP5K, MP9, MAC-10, M249, FAL, AWM, RPG-7…); now under 2 cm with all of them.

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-characters@0.2.45
  - @adatechnology/game-render-three@0.5.9

## 0.20.1

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-characters@0.2.44
  - @adatechnology/game-render-three@0.5.8

## 0.20.0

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
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-characters@0.2.43
  - @adatechnology/game-render-three@0.5.7

## 0.19.0

### Minor Changes

- e413bdc: O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
  contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
  `game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
  que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
  `HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
  arena, levanta onde nada o impede.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).

### Patch Changes

- 171f730: Olhando para baixo, o pescoço dobra para a frente na base (`neckBendFor`, até 50°, a amplitude de flexão cervical), na mesma proporção do olhar: a cabeça e o olho giram em torno da base do pescoço, o olho sai à frente do peito e, em pé, o jogador vê as coxas e os pés. Olhando reto ou para cima o olho fica exatamente onde estava.
- 171f730: Quando algo fica mais perto do meio do jogador do que o olho, a sala recuava a câmera em linha reta até o meio, na altura do olho, e ela podia entrar no tronco ou ficar sobre a abertura do colarinho (que o pescoço fecha e a primeira pessoa esconde), mostrando o corpo por dentro. Agora quem recua o olho é o próprio corpo (`PlayerAvatar.eyeWithin`, `RoomAvatar.eyeWithin`): primeiro o pescoço endireita, depois as costas, o olho girando em torno do quadril até no máximo ficar sobre ele. O tronco do jogador ganha tampa no colarinho e na barra (`closeTrunk`), feitas do próprio perfil do tronco.
- 171f730: Em primeira pessoa, uma vista pedida por roteiro (`room.look`: cenários, a mesa de testes, a vista com que uma área abre) deixava a câmera no meio do corpo, acima do colarinho, e olhando para baixo aparecia um arco azul enorme: o alto da camisa com a abertura do pescoço. A vista continua exatamente onde o roteiro pede, e agora o corpo recua para que os olhos fiquem nela (`createEyePlacement`, que sai de `room.ts`). E, ao levantar depois de agachar ou sentar, o tronco volta ao repouso: a inclinação da pose ficava no corpo e o olho de pé ficava 5 cm mais baixo.
- 805d276: O vaso funciona igual em qualquer sala (CLAUDE.md §17): o SDK do objeto passa a marcar o tempo do que antes só a sala de teste fazia. `createUseBody` (game-interactables) pergunta ao corpo do host se ele pode tomar a pose (`ControlledBody.blocked`: sem assento, objeto fora) antes de oferecer o uso, o põe na pose (`begin`), diz o tempo a cada passo (`step`) e o solta ao fim (`end`), também quando o objeto sai do mundo; o vaso junta o que transborda por 0,25 s antes de o host derramar (`spill`) e leva o que o sifão engoliu por 0,5 s (`swallow` com o progresso). A sala só move e desenha (`createBodyActions` vira o `ControlledBody` da sala, `Seating.has`). Um host sem `setBasin`, `spill`, `looseInside`, `swallow` ou corpo recebe o uso recusado com o motivo (`host_lacks`, `needs_body`) em vez de "ok"; fazer 1 e 2 pede as mãos livres pela mesma regra das pias (`handsAreFree`, motivo `needs_free_hand`), e um assento que não existe recusa antes de abrir a tampa (§18). `PLUNGE_STROKE_SECONDS` mora em game-contracts, um só para o vaso e o avatar.
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-shapes-three@0.5.1
  - @adatechnology/game-characters@0.2.42
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-render-three@0.5.6

## 0.18.0

### Minor Changes

- dfd7dd2: A blade, a club or a tool now stays closed in the fist through the whole blow, in both cameras. The arm stops where a person's does (the wrist turns only so far), and the
  tool used to keep the turn the arm could not follow, so it spun loose in the hand (30 to 96 degrees in third person) and the brass knuckles stayed behind the punch (25 to 48 cm).
  `HandSeat` (game-contracts, the second argument of `ModuleHost.setHandTargets`) tells the module where the hands really ended; the room reads it from the body
  (`RoomAvatar.reached`, from `createPlayerAvatar`'s new `reached`) in third person and from the first-person arms (`RoomFirstPersonArms.handPose`) in first person,
  the weapons module moves a tool rigid in the hand (`melee`, `tool`) with it, and the body reaches again for the other hand. Aimed weapons keep their aim.
  The axe, the pickaxe and the spear are held with both hands; the bat's windup goes back over the right shoulder instead of through the face, and the shovel's swing
  stays within the left arm's reach. `game-test-room` takes the first-person layer pass out of `room.ts` (`first-person-layer.ts`).

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-characters@0.2.41
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-render-three@0.5.5

## 0.17.1

### Patch Changes

- dcdac05: In third person the weapon hand keeps the turn of its grip. The gun a body holds stays at the pocket of its shoulder: the first person's rule that raises a gun until its grips are in the eye's view no longer applies with a body holding it (it raised the gun 13 to 19 cm over the shoulder). The body's arm turns its elbow round the line from the shoulder to the wrist to where the forearm's turn and the wrist's bend keep the hand on its grip, instead of giving up the turn: a few steps from where the elbow was the frame before, nothing made per frame. The weapon hand's turn off its grip, held and fired, over the 137 weapons: median 70° to 0°, at most 14°.
- c790ae1: The wrist limit (`wristAllowedForearm`, `limitHandToForearm`) finds the edge of the wrist's range as the nearest point of the ellipse of the four limits by a fixed bisection instead of a search over 72 points, so the hand no longer jumps along the edge (a sweep of the forearm made jumps of 2.59 rad); `wristAnglesOf` measures the bend as the swing of the hand off the forearm split along the two axes. The limit makes no `Vector3`/`Quaternion` per call (module scratch).

## 0.17.0

### Minor Changes

- 64da83a: Arms bend only as far as a human arm does, in both cameras: `ARM_JOINT_LIMITS` (wrist flexion 80°, extension 70°, radial 20°, ulnar 30°, elbow 150°) with
  `wristAnglesOf`, `wristAllowedForearm`, `limitHandToForearm` and `elbowFlexionOf`. The first-person forearm now comes to a held hand from where the wrist
  lets it (the elbow a forearm behind the wrist, the shoulder following), instead of from an elbow pinned in the view that bent the wrist at a right angle;
  the avatar's reach keeps the same anatomical wrist range (it allowed 74° of sideways bend). The first-person hand's wrist ends at the joint with a ball on
  it, so nothing of the hand crosses into the sleeve when the wrist bends. A catalogue test measures every weapon held, fired and reloaded in both cameras.

### Patch Changes

- 15467f5: Em primeira pessoa, olhando para baixo, o corpo aparece inteiro: o peito, a barriga e, agachado ou sentado, as coxas e os joelhos, sem o quadril sumir e o topo das coxas aparecer como dois discos. O corte do tronco era um plano infinito 4 cm à frente dos olhos: tirava todo o tronco de um corpo normal e o quadril junto, deixando à mostra as tampas das coxas. O corte agora é um plano que passa pela própria câmera e pela junta do pescoço (`createEyeClip({ roots, neck })`): tira só o que a cabeça esconde dos olhos (a nuca e o alto do colarinho) e, por passar pela câmera, nunca deixa ver o lado de dentro de uma peça. Tronco, quadril e pernas levam os mesmos cortes; o corte de lente continua. `EYE_CLIP_AHEAD` e as opções `front`, `behind` e `lensRoots` saem.
- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-characters@0.2.40
  - @adatechnology/game-render-three@0.5.4

## 0.16.3

### Patch Changes

- c4a11b3: Em primeira pessoa, olhando para baixo (no pé de uma parede ou até o limite), não aparece mais uma lâmina escura fina atravessando a tela. Era a frente da camisa: o corte do tronco ficava exatamente nos olhos, e a camisa passa só 1,1 cm à frente deles, então sobrava uma casca oca de 1 cm do torso, vista de lado como uma lâmina. O corte agora fica 4 cm à frente dos olhos (`EYE_CLIP_AHEAD`): uma parte do tronco só aparece para o olho quando sai mais do que isso (uma barriga inchada continua aparecendo); as pernas seguem inteiras.

## 0.16.2

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-characters@0.2.39
  - @adatechnology/game-render-three@0.5.3

## 0.16.1

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-characters@0.2.38
  - @adatechnology/game-render-three@0.5.2

## 0.16.0

### Minor Changes

- 573f20a: One seat for every piece of furniture. The room's seating (`createSeating`) is now the only place a body sits or lies: a catalogue item with `seats` and a module's own furniture (`ModuleHost.seating`, new: `HostSeating`, `HostSeatHolder`, `HostSeatState`) go through it, and the houses of the floorplan area hand the kit world's `seat` event to it, so sitting on a house sofa poses the body instead of only flashing a message.

  Sitting down, lying down and getting up are animated (the body goes from its feet to the seat and back; lying sits first and then lies back). Seated, the walk is held and E, Space or a walk key gets up at the seat's exit; E never grabs or pushes the seat and goes no further than the seat (a house listening to E does not sit again). The body keeps the seat's facing while the view turns, so the legs stay on the cushion; the view lying down starts over the feet and stops above the chest, and the third-person boom looks at the seated body from above.

  `ItemSeat.pos` (and `SeatSpec.pos`) is now the surface the body rests on; the body puts its own joints above it, measured on the drawn body (the thigh's thickness seated, the depth of the back lying). The avatar's `seat` state is `{ pose, surface, progress }` (was `{ pose, hip }`). The household beds and sofas give the mattress and cushion tops.

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-characters@0.2.37
  - @adatechnology/game-render-three@0.5.1

## 0.15.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-characters-people@0.6.0

## 0.14.0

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
  - @adatechnology/game-characters-people@0.5.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-characters@0.2.35

## 0.13.0

### Minor Changes

- f6e97fd: Os mortos da multidão da sala são corpos do motor (TS.7). `game-crowd-three`: o módulo da multidão faz cada cadáver do registro virar corpo pelo aplicador `services.corpses()` (R0 a R3, interesse na posição da câmera, a morte cai sobre a pilha que já existe), o corpo que foi empurrado e dormiu longe avisa a horda por `relocateCorpse`, `room.clear()` e o detach tiram os corpos do mundo, e o desenho segue o corpo pelo canal novo de instância (`CrowdInstance.rotation`, `CrowdFrame.lying`). `game-characters-three`: `createBodyBatch({ oriented: true })` e `BodyInstance.rotation` (atributo `iQ`). `game-physics`: `CorpseBodies.restoreFresh` restaura os cadáveres num mundo novo, `PhysicsServices.onCorpseSettled`, `CROWD_DYING_VELOCITY_CHANNEL` (a velocidade que o carro da TS.6 dá a quem ele mata), e os serviços criam o orçamento do 'lod' e o enchem a cada quadro quando o host não dá um. Sem motor (`own`) nada muda.

### Patch Changes

- @adatechnology/game-characters@0.2.33

## 0.12.6

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-characters@0.2.29
  - @adatechnology/game-render-three@0.4.7

## 0.12.5

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-characters@0.2.28
  - @adatechnology/game-render-three@0.4.6

## 0.12.4

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-characters@0.2.27
  - @adatechnology/game-render-three@0.4.5

## 0.12.3

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-characters@0.2.26
  - @adatechnology/game-render-three@0.4.4

## 0.12.2

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-characters@0.2.25
  - @adatechnology/game-render-three@0.4.3

## 0.12.1

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-characters@0.2.24
  - @adatechnology/game-render-three@0.4.2

## 0.12.0

### Minor Changes

- 81e70aa: A weapon put away is drawn on the body: `HostEvent` `holster` and `ModuleHost.bodySlot` (game-contracts), `PlayerAvatar.slot('hip' | 'back')` (game-characters-three), `createHolsteredWeapons`/`holsteredModel` (game-weapons-three: pistol on the hip, long gun across the back); the test room sends the events and lends the slots.

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-characters@0.2.23
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-render-three@0.4.1

## 0.11.15

### Patch Changes

- 6b82413: The body seen from outside closes its fingers around any tool that asks for a hand (`HandTargets.grip`, `gripL`): a knife, a sword held with both hands or a crowbar no longer sit in an open palm (only a firearm closed the fingers before). The second hand of a two-hand handle (the katana) closes as the first one does, and the brass knuckles are gripped with the rings ahead of the palm (`handle` option of the weapon item registry).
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
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [8ebd34c]
- Updated dependencies [b37d94f]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-characters@0.2.22
  - @adatechnology/game-shapes-three@0.4.1

## 0.11.14

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0

## 0.11.13

### Patch Changes

- Updated dependencies [f4cf94f]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
- Updated dependencies [d5850bb]
  - @adatechnology/game-render-three@0.3.0
  - @adatechnology/game-audio@0.14.0

## 0.11.12

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-audio@0.13.6
  - @adatechnology/game-characters@0.2.21

## 0.11.11

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-characters@0.2.20
  - @adatechnology/game-audio@0.13.5

## 0.11.10

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-audio@0.13.4
  - @adatechnology/game-characters@0.2.19

## 0.11.9

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-characters@0.2.18
  - @adatechnology/game-audio@0.13.3

## 0.11.8

### Patch Changes

- 61bd616: The GPU-instanced body batches (bodies, their depth prepass, impostors and blob shadows) no longer answer rays: their template geometry sits at the world origin, where no body is drawn, and a ray there (the gun's wall pull, a laser) stopped on it.

## 0.11.7

### Patch Changes

- Updated dependencies [722990b]
- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-audio@0.13.2
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-characters@0.2.17

## 0.11.6

### Patch Changes

- Updated dependencies [304dcc8]
  - @adatechnology/game-audio@0.13.0

## 0.11.5

### Patch Changes

- Updated dependencies [4e8b8b8]
  - @adatechnology/game-audio@0.12.0

## 0.11.4

### Patch Changes

- Updated dependencies [89f1d9d]
  - @adatechnology/game-audio@0.11.0

## 0.11.3

### Patch Changes

- Updated dependencies [baaa7d4]
  - @adatechnology/game-audio@0.10.0

## 0.11.2

### Patch Changes

- 6ed8da2: A look down in first person no longer shows the shirt as a blue ring around the camera: the upper body is cut, for the first-person camera only, at a plane 6 cm behind the eyes (what a real head hides from its own eyes: the tops of the shoulders, the collar, the back). The chest, the belly and the legs still show; shadows, mirrors and the third person keep the whole body.
- Updated dependencies [c4b8218]
- Updated dependencies [5ce9f7b]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-audio@0.9.4
  - @adatechnology/game-characters@0.2.16

## 0.11.1

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-characters@0.2.15
  - @adatechnology/game-audio@0.9.3

## 0.11.0

### Minor Changes

- 624ee79: A weapon in each hand, finished. The magazine change frees a hand as a person does: the other weapon is tucked in the belt (`rules.dualWield.stowSeconds`, 0.45 s), the free hand goes to the magazine well of the weapon being reloaded and back, the weapon is drawn again, then the same the other way round; neither weapon fires meanwhile. The contracts gain `HostTool.stowed`, the `stow` host event and `HandTargets.fingersL` (the left hand's index finger, as `fingers` is the right's); the first-person arms and the player's body curl each index finger by it (the body's right index now follows `fingers` too). Q (fire mode) and B (safety) act on the weapon of the hand that fired last, and X clears the stuck weapon (the last-fired one first).

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-characters@0.2.14
  - @adatechnology/game-audio@0.9.2

## 0.10.0

### Minor Changes

- 49b8d77: The first-person viewmodel, as shooters draw the weapon in the hands. `FIRST_PERSON_LAYER` and `ModuleHost.setViewmodelFov` (game-contracts) give a host a layer it draws over the world with the depth cleared and the lens of the tool. The test room draws it (its world camera leaves the layer out), takes first-person arms of its own (`firstPersonArms`: `createFirstPersonArms` of game-characters-three fits it) whose hands go to the tool's grips, and hides the body's arms from the eye (`setView(mode, camera, { arms: true })`). The weapons module puts the gun in the hands on the layer: held at the hip by kind (`VIEW_HOLD`: long gun, handgun, launcher, a tool in one hand carried point up), drawn through a lens per kind, brought to the eye by the right button (the sights on the line of the eye), with the sway behind the turn of the view and the bob of the step (`VIEW_MOTION`); the flash, the smoke, the casings and the tracer leave the muzzle as drawn (`toWorldLens`). The kick of a shot now comes back: 70 % of each kick returns within about a quarter of a second (`recoilReturn` of the room's player). Third person is unchanged: the body shoulders the gun.

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-characters@0.2.13
  - @adatechnology/game-audio@0.9.1

## 0.9.6

### Patch Changes

- Updated dependencies [9a44330]
- Updated dependencies [c8b0e40]
  - @adatechnology/game-audio@0.9.0
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-characters@0.2.12

## 0.9.5

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [63adb4c]
- Updated dependencies [78e76b0]
- Updated dependencies [33c09f1]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-audio@0.8.0
  - @adatechnology/game-characters@0.2.11

## 0.9.4

### Patch Changes

- Updated dependencies [2aae2ac]
  - @adatechnology/game-audio@0.7.0

## 0.9.3

### Patch Changes

- Updated dependencies [157b90d]
  - @adatechnology/game-render-three@0.2.0

## 0.9.2

### Patch Changes

- 8f07024: A blast pushes a body by its blast wave, not by a game coupling. `blast-impulse` reads the impulse of the wave (Kinney and Graham's side-on impulse, reflected on the body) from the charge in kg of TNT and the distance. `knockOf` takes the body's area and mass, so a hand grenade at 3 m moves a person a few tenths of a metre per second and a big charge close throws them. A body inside the lethal radius that the blast reaches falls where it stands, wounded, and lies longer. Cover that stops half the blast stops the fragments too. A body in reach is stunned, and the player's view sways while stunned.

  Each explosive of the arsenal gives its charge (`ExplosiveDef.tnt`: M67 0.24 kg, C4 0.76 kg, P13 1.5 kg, and so on). The charge travels on the detonation, the `explodes` spec, the destruction `explode` event and the host `explosion` event (`tnt`, `lethalRadius`). A blast without a charge takes one from its energy at the arsenal's scale. The horde keeps its own shove.

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-audio@0.6.1
  - @adatechnology/game-characters@0.2.10

## 0.9.1

### Patch Changes

- Updated dependencies [6b44b4e]
  - @adatechnology/game-audio@0.6.0

## 0.9.0

### Minor Changes

- The body falls the way the blast pushed it: on its back when it faced the blast, face down when the blast was behind it (`AvatarUpdate.fallForward`, `RoomAvatarState.fallForward`, `player.knockedForward`; `toRoomAvatar` passes it on). The first-person view lying face down looks at the ground; on the back, at the sky.

## 0.8.1

### Patch Changes

- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.
- 5ff4a45: The survivor and Bestiário builders are typed (no `@ts-nocheck`): `PersonSpec`, `PersonCharacter`, `BestSpec`, `BestPose` and the rigs are exported, `PersonBuilder.build` returns a `PersonCharacter` and `BestBuilder.build` a `THREE.Group`. A clothing entry without a colour now takes the top's material instead of none.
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
  - @adatechnology/game-characters@0.2.9

## 0.8.0

### Minor Changes

- ce94d04: New optional options that take content by option (spec 005, D1 and D7). Every call written before keeps working: the default is the content pack the adapter always used, it is deprecated, and it will be removed in the next major.

  - `game-characters-three`: `toRoomAvatar(avatar, { strikeClips, firstPersonClips })`; the defaults are `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` of `game-characters-people`. Recommended: spread `defaultCharacterClips()` of `@adatechnology/game-kit-defaults`.
  - `game-floorplan-three`: `furnitureSpec(THREE, type, { catalog })`; the default is `residentialItems`. Recommended: `defaultFurnitureCatalog()`.
  - `game-vehicles-three`: `createVehiclesThree(THREE, { kit, fleet })` and `createVehiclesTestModule({ fleet })` (`VehicleFleetContent`, `VehiclesTestFleet`); the default is the fleet of `game-vehicles-fleet`. Recommended: `defaultVehicleFleet()`.
  - `game-vegetation-three`: `createVegetationTestModule({ GameVegetationSpecies })` keeps its default `game-vegetation-species`; recommended `defaultVegetationSpecies()`.

  `game-props3d` is now a shared builder, not content (spec 005, D1): the layer rules let content, cores and adapters import it. Its deprecated `mergeByMaterial` re-export stays until the next major.

- 15046ce: Body sounds by action and by floor. `game-contracts` names them (`footstep_<surface>_<walk|run>` on 12 surfaces, `land_<surface>_<light|heavy>`, the swing and the hit of each blow, hurt, bite, grab, body fall) with `surfaceOfMaterial` and the `footfall` host event; `game-audio` answers every id with `BODY_FOLEY_BANK` (four takes each) and adds sound sets (`SoundBank.sets`: a take that never repeats, at ±4% of rate, through `retunePlan`) and `SoundRequest.delay`; `game-player` emits the ids (`sound.ids`, the team class stays in `sound.sound`), reads the floor (`world.surfaceAt`, `input.surface`) and steps on the host's footfalls (`input.footfall`); the player body says when a heel is down (`footfall()`); the test room sends the footfalls, plays the jump and the landing on the floor under the feet, the swing just before the contact and the hit with it.
- f613255: The body batch is a plain `Mesh` over an `InstancedBufferGeometry` instead of an `InstancedMesh`: the unused `instanceMatrix` is gone, so the body program takes 11 vertex attribute slots instead of 15 and has room for the identity attributes. `BodyBatch.mesh` is a `BodyBatchMesh` (`Mesh & { count }`); `count` mirrors the geometry's `instanceCount`. The pose, the colours and the golden attributes do not change; the program key does (no `USE_INSTANCING`), so a warm-up must register the batch's own material after this change.
- 41b9dd4: The horde draw cost (spec 005, D12). `createCrowdRenderer({ variety })` gets a level `budget` (bodies per mesh level, bodies on the ground included; a crowd packed near the camera pulls the level edges in, the nearest bodies draw first), an `adapt` loop that sizes it from the crowd's GPU time (`EXT_disjoint_timer_query_webgl2`, the frame time where there is none), `nearDepthPrepass` (the near level draws its depth first so the room's lights shade a pixel once) and `detailScale`/`gpuMs` read-outs. `createBodyBatch` and `createVariantBatches` take `depthPrepass` and return `batch.prepass`; add it to the scene next to `batch.mesh`. `game-render-three` gets `createFramePacer`, which holds the draw back while the GPU is a frame behind.
- 33f4fd8: Identity for the instanced body (option `identity`, default off): the `iD` attribute and `BODY_CHUNK_EXT` (after the game's chunk, which stays byte for byte) give each body a gait style (limp, drag, lurch, shamble), a stagger pose (index 8), the lean of a shove, a 16-colour trousers palette and wound splashes by region with freshness. `createBodyMaterial` takes `identity`, `accessory` and `distance` (a `customDistanceMaterial` for point-light shadows) and sets `customProgramCacheKey` only with them. Accessories (`KIT_ACCESSORIES`: cap, helmet, backpack, hood) are baked once from the kit's survivor builder in a unit frame and placed per variant by `iAcc` (`accessoryPlacement`). `packIdentity` and `unpackIdentity` hold the layout.

  Fix: `accessoryPlacement` reads the head (bone 1, eyes left out) and the torso (bone 0) of a baked body, which marks skin, hair and trousers as one own-colour material; it used to look for skin and found nothing, so every accessory sat unscaled at the feet. A body without a head or a torso gets a zero scale: the accessory is not drawn.

- dc95951: The impostor tier of the economy ladder (with `variety`, `impostor: false` turns it off): `bakeImpostorAtlas` draws each silhouette (one per crowd type, from the far mesh of its first variant) on the CPU at 8 views and 8 steps of the walk into an RGBA8 atlas of bone, material class, shade and coverage (plus a colour layer), both `NearestFilter`; `createImpostorBatch` draws every far body in one call, picking its cell by the view angle and the walk phase, tinted per instance (shirt, trousers palette, missing limbs hide their bones). `createBlobShadowBatch` is the blob shadow under bodies beyond the nearest level. The renderer sends the bodies that walk past 90 m to the impostor batch and keeps the others on the far mesh. The identity extension recolours the legs above the shoes with the trousers palette, as the atlas does.
- 5aba035: Segment clips in a texture (step 3 of the ladder, option `variety.segmentClips`, default off): `bakeSegmentClips` samples 14 clips at 30 Hz (a walk, a limp on each side, a drag, a lurch, a shamble and a stagger, each with the arms down and raised) from the maths of the shader's walk into 12 bones of 24 texels, `createSegmentClipUniforms` makes the RGBA32F `NearestFilter` texture, and a body material built with `segmentClips` walks the bodies flagged `clips` in `iD` from it: the clips of the agent's gait family blended by how far it has raised its arms, the amplitude scaled by its gait, the phase and the cadence its own. Shadow and distance materials read the same texture. The other poses stay on the shader's procedural pose.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 455522d: New `./testing` subpath on each package that ships a test area or bench (spec 005, D6): `import { createXTestModule } from '@adatechnology/game-<pkg>/testing'`. The test areas, benches and their texts moved behind it so the runtime entry does not carry them. Nothing is removed: every export that used to be on the package root is still there, `@deprecated`, and will be removed in the next major. The ESM build splits chunks (`splitting: true`), so the root and `./testing` share one copy of the module-level registries.

### Patch Changes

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
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
- Updated dependencies [455522d]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-audio@0.4.0
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-characters@0.2.8
  - @adatechnology/game-render-three@0.1.0

## 0.7.2

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-audio@0.3.6
  - @adatechnology/game-characters@0.2.7

## 0.7.1

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0

## 0.7.0

### Minor Changes

- 9c4ec9f: `createPlayerAvatar` gains `eye(out?)`, the world position of the body's eyes (a socket under the head moved by the new `eyeOffset` option, default `[0, -0.068, 0]`, read at the end of `update()` before any `reach()`), the `eyeBob` option (how much of the walking bob reaches the eye, default 0.5) and `setView('first' | 'third', camera)`, which stops drawing the head and neck for that camera only. The rich rig now exposes `neck`.
- 28280ef: `PlayerAvatar.reach(targets, view?)` takes a `ReachView` (`{ camera, reachBend?, keepOutside? }`) for the body seen from its own eyes: `reachBend` (default `[1.35, 0.95]` rad, right then left) keeps the elbow bent where a hand is out of reach, the chest turn and shoulder-blade slide stopping where it still holds that bend, and `keepOutside` (`contact`, `margin` 0.005 m, `nearest` 0.12 m) pulls a hand back along the camera's forward to stay in front of a surface. Without `view` nothing changes.
- 9e0aa58: An item carried in first person no longer lifts the elbow above the shoulder: `HandTargets.elbows` (`view`, the default, or `body`) says where the elbows go, and the first-person arms keep the elbow in the view only for `view`; the room's carried items ask for `body`, so a tin in the hand has its forearm coming from below (elbow bend 103° instead of 57°). While C crouches, an item's second use (empty a tin) is on Shift+F instead of C, and the HUD says so. The items area lays an opening tool beside each sealed tin (a can opener next to the beans), within reach when the tin is picked up.
- 61bdbe1: First-person arms keep a visible elbow bend on a long gun: when a hand is out of reach the shoulder comes forward only until the elbow is bent by the new `FirstPersonRig.reachBend` (right 1.35 rad, left 0.95 rad by default), instead of until the arm is almost straight; `reachShift` goes from 0.35 to 0.42 m so the forend of a rifle stays in the support hand.
- fe1f40a: First person shows the elbows: holding a tool, each elbow is put a forearm from the wrist along the new `FirstPersonRig.elbowView` and kept inside the view (the trigger elbow out to the side; the support arm still rises from below the handguard), the shoulder behind it out of view. The first-person hand is now the Retratos do Vale hand the body wears (rounded palm, fingers of two joints, thumb) instead of boxes.
- aa75500: One body for both views. A `RoomAvatar` with `eye()` is drawn in first person too: the camera sits at the body's eyes (pulled back out of a wall), and the aim, shots and the hands' `reach` start from there in both views, so switching views moves no hand, foot or head. `setView` hides the head from the player's camera only. The separate first-person arms are gone from the room (`RoomAvatar.firstPerson` removed); `toRoomAvatar` makes them only when asked (`firstPerson`) and exposes `eye`/`setView`. A scripted `room.look` keeps its exact view until the player moves. A carried item rides the body's hand.
- 7051d83: Opening doors by hand: a tap of E on a door, lid or drawer of furniture or a vehicle (any part an `open_*` clip moves) opens or closes it. The player steps up to the handle, the hand takes the free edge and follows it in first and third person, the leaf swings at a speed set by its mass and stops at what is in its way, a door that swings into the player makes the player step back, and a locked leaf only rattles (`createDoorUse` in game-player, `room.useLeaf`/`lockLeaf`). New sounds for the latch, the hinge, the leaf meeting the frame and the rattle. House doors use the same hand and body through the new `ModuleHost.reachFor`.
- a2ce4c5: The body sits and lies too, not only the camera: `AvatarUpdate.seat` (`{ pose: 'sit' | 'lie', hip }`) folds the legs under hips at the seat height, the knee opening until the sole reaches the floor (a low seat sends the shins forward), with the hands on the thighs; `lie` lays the body face up with the pelvis there and the head behind. The test room passes the seat the player sits on (`RoomSeat.hips`) to the body, so sitting in first person shows in third person.
- 7ca2f8e: A screw cap is turned off by the other hand before the first bite or sip, in first and third person. `twistStroke` (game-contracts) is the hand turning a part round in strokes, for any cap, tap or knob; `ModuleItemSeal.openUse` and `turn` let a module open its seal with a use; the `unscrew` use (game-fluids) turns during its `turn` keys and opens at its `open` key; `turnItem` (game-items-three) turns and lifts the cap a model marks with `asLid`; the body takes the other hand's grip from `AvatarItemUsePose.gripL`.
- f8c2b21: Third person draws the weapon on the body at its real size: new optional `ModuleHost.holdFrame()` (the pocket of the right shoulder turned to the aim; null in first person), which the test room lends from the avatar's new `shoulder(side)`. The weapons viewmodel puts a long gun's stock in the pocket (a launcher slides back until its grip is in reach), a handgun or a one-hand tool at a ready grip, and caps the support hand's span at 0.5 m. Looking up or down no longer drives the arms into the body.

### Patch Changes

- 7dc60fa: With a body that has `eye()`, crouching, bending over a low piece to push it and sitting no longer lower the player's own eye: the camera follows only the body's eye and the pose decides the rest (crouched about 1.3 m instead of 1.15 m). A room without a body keeps the old eye math. The shot leaves the body's eye in both views.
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
- Updated dependencies [7051d83]
- Updated dependencies [a1ce099]
- Updated dependencies [53babb5]
- Updated dependencies [711af5d]
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0
  - @adatechnology/game-audio@0.3.5
  - @adatechnology/game-characters@0.2.6

## 0.6.0

### Minor Changes

- f44dbbc: Third person: the body's hands go to the grip and the forend of the tool in hand. Shoulder, elbow and wrist bend inside the human range (the elbow never locks), the chest turns and the shoulder blade slides toward a far support hand. New `PlayerAvatar.reach(targets)` and optional `RoomAvatar.reach`, called by the room every frame in third person.

## 0.5.1

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-audio@0.3.4
  - @adatechnology/game-characters@0.2.5
  - @adatechnology/game-characters-people@0.4.1

## 0.5.0

### Minor Changes

- e5ac121: Pushing furniture: holding the interaction button against a piece fills a ring by its mass, then the player walks with it, slower with the load; `world.sweepBox` tests the volume of the piece before each step, an obstacle or too much mass locks it and the player strains; poses in first and third person, and a drag sound by material.
- a2b0bb3: Third-person punches redone from boxing technique: jab, cross, hook and uppercut move the whole body (guard, hip and shoulder turn, full extension, front knee) from and back to a new looping `fight_guard` clip; `toRoomAvatar` holds that guard between punches (`guardClip`, `guardHold`, `punchBlend`), and a `grip` event closes the fists on a clip with no impact.

### Patch Changes

- ae81390: Crouching in the test room. A tap of C stays crouched until the next tap and a longer press crouches while held; before, a tap only dipped the view for a moment. A crouched body keeps its legs bent under a punch and the fighting guard, which used to stand it up while the camera stayed low; only a kick takes the legs.
- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- 8aa480b: A punch combo as an ability. `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` gain `jab`, `hook` and `uppercut` (written for the right hand, the left plays the mirror), and `PUNCH_COMBO` (`StrikeCombo`) chains jab (left), cross (right), hook (left), uppercut (right). The test room takes it as `strikeCombo`: while it is on (N, its button, `setStrikeCombo`, `strikeComboOn`) each punch is the next step and a pause longer than `reset` starts over; off, the punch is the usual one. The player body closes the hands for any clip whose impact is a punch.
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [a2b0bb3]
- Updated dependencies [8aa480b]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-audio@0.3.3
  - @adatechnology/game-characters-people@0.4.0
  - @adatechnology/game-characters@0.2.4

## 0.4.2

### Patch Changes

- 454e821: Punches alternate hands and the third-person punch reads as one. The room throws `hand`/`fists` punches right, left, right (`punchHand`: `alternate` default, `left`, `right`; `punchTools`) and logs the hand; `strike(clip, { hand: 'left' })` plays the mirror of the clip on the body and the left fist on the first-person arms (`arms.play(clip, { hand: 'left' })`). On the body, `punch_right` and `front_kick` now move the same arm and leg the first-person view shows (they moved the other side), the punch aims at the centre with the guard up, and the joints follow a clip that does not loop 5 times faster (`clipCascade`), so the arm reaches the shoulder by the impact instead of lagging halfway.
- Updated dependencies [da5261d]
- Updated dependencies [454e821]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-characters-people@0.3.3
  - @adatechnology/game-audio@0.3.2
  - @adatechnology/game-characters@0.2.3

## 0.4.1

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-audio@0.3.1
  - @adatechnology/game-characters@0.2.2
  - @adatechnology/game-characters-people@0.3.2

## 0.4.0

### Minor Changes

- df42f4b: The test areas use the pieces of the kit instead of boxes: the weapons counters are the buffet of the furniture catalogue, the shelves and the finds table of the items area are a workbench and a meeting table of the catalogue, the 1.80 m reference is a person the host gives (`person` of `createItemsTestModule`; `personSpecOf` of `game-characters-three` is exported for it), and the probe of the sound bench is what the host gives (`probe` of `createAudioTestModule`, a portable radio of the goods catalogue in the kit's room). Without `person` or `probe` the area draws none.

### Patch Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.
- Updated dependencies [df42f4b]
- Updated dependencies [df42f4b]
  - @adatechnology/game-audio@0.3.0
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-characters@0.2.1
  - @adatechnology/game-characters-people@0.3.1

## 0.3.1

### Patch Changes

- 692c098: Test room: C crouches (`crouch.keys` option) without also firing the held item's second use, Ctrl/Alt+key stay in the game while playing, closing the page asks first, and a "Full screen" button keeps the whole keyboard (Ctrl+W included). Player avatar: crouch pose and arm carrying angle. Destruction: leaks follow the moved object and hole decals sit on dented skins.
  - @adatechnology/game-characters@0.2.0

## 0.3.0

### Minor Changes

- 6546677: The avatar area drops the four disabled "pending" entries (Soco, Empurrão, Chute, Tiro) and offers a button per registered clip, so passing `ATTACK_CLIPS` as `clips` gives the strikes. New option `clipLocales` for the phase texts, and a clip's `impact` event is logged as its own `impact` JSON line. `AvatarAreaText` loses `pending` and `pendingHint`.
- 4e90488: The player's body in the test room: `toRoomAvatar(avatar)` fits `createPlayerAvatar` to the room's `setAvatar`, and `createAvatarTestModule` (`AVATAR_AREA_ID` `avatar_area`) brings the bench buttons for the 1st/3rd person view, crouch, fall, armed and the pose clips (grab, bite), disabled entries for the animations pending from the Elenco team, metrics and a JSON line in the log per action.
- 8feb42f: An explosion shoves what is around it. `blastShove` (game-contracts) is the one rule, `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2`, with every number in `BlastShoveOptions` (the room's `blastShove` option, lent to modules as `ModuleHost.blastShove`). The destruction renderer uses it for its pieces and, with `shoveable`/`onLoosened`, makes a heavy object that is not fixed a piece when a blast reaches it. The test room marks heavy, free items that way, and wraps an item whose builder scales the root so that its spec, box and mass are in metres (a can of beans was 0.7 m and 460 kg). The characters test area pushes its people and knocks them down. The explosives area has scenarios that measure the push of a P13 shot and a thrown M67.
- 574f847: `createFirstPersonArms` (sleeves, hands that close on a grip, a two-bone IK to the hand targets, stances, clips for punch, shove and kick with the right leg) and `toRoomAvatar` gives the room the arms and `strike` by default (`firstPerson: false` to disable). `PlayerAvatar` exposes `colors` and `three`.
- 6889db1: The hands work the parts a reload clip moves (`data/hand-work.json`: slide rack or thumb release on a pistol, charging handle on ARs and AKs after an empty reload, bolt handle, loading port, crane, belt cover), following the clip's own timeline; `ToolClipPlayer.running` exposes the clip time. The right index finger rests along the frame, goes to the trigger after a shot and pulls with the trigger part (`HandTargets.fingers.index`).
- 15c5da6: The kick alternates legs (`kickLeg`: `alternate` default, `left`, `right`). `mirrorPoseClip` mirrors a pose clip (legs and arms swap, sideways channels flip, events and times stay); the first-person arms play a kick with `play(clip, { leg: 'left' })`; the room logs the leg in the strike entry.
- 4ecaa9f: Keyframed pose clips and the player's body. `game-characters`: `PoseClip`, `samplePoseClip` (the Bestiário `sample`), `clipEventsBetween`, `createPoseClipRegistry` and the two
  "grab and bite" clips (`POSE_CLIPS`, texts in `pt-BR` and `en`). `game-characters-three`: `createPlayerAvatar`, the team game's player body (rich human, default spec as data) that
  walks with the gait tied to ground speed, crouches, goes down, plays pose clips over the gait (upper or full body, with blend and events) and has a hand socket for weapons.
- a185888: Strikes stop at contact: the update state of the first-person arms takes an optional `contact(origin, direction, maxDistance)` (distance to the first surface or null) that the room answers with its raycast, leaving out the player, the held item and the viewmodel. The hands and the kick foot stay a few millimetres in front of the surface along the camera forward, so the elbow bends instead of the hand entering the mesh.

### Patch Changes

- fcd0be6: The weapon models, the animals and the characters draw their geometry with game-shapes (`shapeGeometries(host)`), with the same bytes as before (exact goldens of 367, 27 and 281 cases). game-weapons-three no longer depends on game-props3d. The IIFE builds of game-props3d, game-interactables-three and game-weapons-three bundle game-shapes. `shapeGeometries` of a namespace it made gives it back.
- Updated dependencies [6546677]
- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [95691ff]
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
- Updated dependencies [fcd0be6]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-characters-people@0.3.0
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-characters@0.2.0
  - @adatechnology/game-shapes-three@0.1.1
  - @adatechnology/game-audio@0.2.1

## 0.2.1

### Patch Changes

- Updated dependencies [b6e8131]
  - @adatechnology/game-characters@0.1.6

## 0.2.0

### Minor Changes

- cca7380: The `body` events reach the running film of the liquids (T5.3e). `createFluidsBridge` takes a `film` sink (the `splat` of `createFilmBridge`): a `wound` throws 3 drops of blood, a `severed`, `destroyed` or `split` segment throws 4, 7 or 10 (options `spray`, `burstDrops`), thrown along the way out, in the colours of the body's `BloodLook` (`WoundBody.blood`). `bloodLookOfAge(age)` reads `ages.json` (fresh and dry colours, `blood` as the amount; ages thinner than 0.3 bleed `old_blood`), and the characters area takes `film` and `bloodOf(age)`. The test room exposes the film bridge as `room.film`.
- a41fcb7: The voices and the animal calls on `game-audio` (T6.1g). `game-characters-three` gets the sound bank of the bodies, 16 recipes whose traces equal the team code (the game's `grito` and `voz`, the art scene's `voice` behind groan, scream and leap, plus inhale, grab, bite, hurt, flesh, sever and gore), the table of the voices of the 13 undead types (`UNDEAD_VOICES`) and `createCharacterSound(host.audio)` (voices by moment, `body` events, what the player hears, the screamer's wind-up). `game-animals-three` gets the four calls of the game's `bichoSom` and `createAnimalSound` with the page's cooldowns. Both test areas play on the room's engine (new actions `voice`, `special_call` and `call`). `game-audio` exports the art scene's primitives (`sceneNoise`, `sceneTone`, `sceneVoice`, `sceneRecipe`); `game-destruction-three` uses them instead of its own copy (same recipes).

### Patch Changes

- Updated dependencies [a41fcb7]
- Updated dependencies [f49e466]
  - @adatechnology/game-audio@0.2.0
  - @adatechnology/game-contracts@0.13.0
  - @adatechnology/game-characters@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0
  - @adatechnology/game-characters@0.1.4

## 0.1.3

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0
  - @adatechnology/game-characters@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0
  - @adatechnology/game-characters@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
  - @adatechnology/game-characters@0.1.1

## 0.1.0

### Minor Changes

- ac61bb5: Novo pacote `@adatechnology/game-characters-three` (fase 4): caminho instanciado do corpo da multidão — geometria `buildInstancedBody` (16/10/5), trecho de shader `BODY_CHUNK` igual ao do jogo, material, `createBodyBatch`, `bakeBody`/`bakeVariants` (regra ZVAR) e `createFlyingLimbs`. O three entra pelo host.
- 50eee43: Caminho rico do `game-characters-three` (spec 001, T4.1h, T4.1i e T4.4a): `createBestBuilder` (Bestiário v17, porte literal conferido por 780 cenas gravadas), `createPersonBuilder` (sobreviventes com 62 acessórios, chapéus, rosto e mãos), `createRigAnimator` (andar, cascata, pose), `createWounds` (corte, osso quebrado que balança, membro que voa, estouro, decalques), `findEyes`, `createFluidsBridge` e o módulo de teste `createCharactersTestModule` com `registerBodyMaterial` (`?area=characters`).

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [d8177f4]
- Updated dependencies [038d6f1]
- Updated dependencies [5e64ab9]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0
  - @adatechnology/game-characters@0.1.0
