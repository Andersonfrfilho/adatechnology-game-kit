# @adatechnology/game-characters

## 0.9.1

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.9.0

### Minor Changes

- 38f41a9: O corpo ferido anda conforme o lugar da ferida. `createWoundGait` (puro) lê o clipe de andar ou correr do próprio corpo e o que ele ainda consegue fazer (`BodyCapabilities`): manca (menos tempo na perna ferida, passo curto, tronco sobre ela), arrasta a perna e não corre, anda curvado com a mão na barriga ou cambaleia. O pé no chão fica onde pousou, a ferida entra e sai aos poucos e o corpo são continua no clipe, bit a bit. No manequim, `MannequinAvatar.setWounds` liga isso ao corpo, `gaits()` devolve as velocidades reduzidas e `onHit` avisa cada golpe levado. No modo jogar e no estande, tiros, golpes e quedas passam a ferir, no lugar em que acertam e também com o corpo no chão (a rasteira, na canela); golpe só no peito não muda nada; levantar não cura. Com uma perna grave ninguém chuta (o jogador lê o motivo na tela), e o boneco ferido avança, recua e vira mais devagar. Com as duas pernas graves o jogador cai e rasteja, e o boneco fica no chão; derrubado ou nocauteado assim, o jogador passa do chão direto para o rastejo, sem ficar de pé, e uma ação a dois que já começou vai até o fim antes da queda. Limites: o passo de lado não tem manqueira própria (só fica mais lento), e a perna que fica grave quando o jogador já está quase de pé deixa ele terminar de levantar antes de cair. O painel ganhou "Sua ferida", "Ferida do boneco mais perto" e, no modo jogar, o boneco que anda de um lado ao outro.
- 85de81b: O que um corpo ferido ainda consegue fazer, conforme o lugar da ferida: `createWoundCapabilities` soma as feridas por região (tiro, corte, golpe, queda) e diz como ele anda (normal, manca, arrasta a perna, rasteja), se corre e a que velocidade, o que cada mão segura, se cada braço levanta a arma, a recarga com uma mão, o tronco curvado com a mão na ferida e o cambaleio. Cura com o tempo e com curativo ou tala; membro perdido não volta. `woundSeverityOf` dá a gravidade de uma ferida e `readBody` lê o corpo de segmentos ou de regiões. Na cabeça vale a soma: um soco só não faz nada, e os seguintes no mesmo lugar fazem cambalear, com teto de segundos. Uma pancada fraca não desfaz o curativo (`treatmentHolds`). Este módulo é só a regra: quem a aplica no corpo é o andar do ferido (`createWoundGait`) e o jogo. Os números ficam em `data/wound-capabilities.json` e cada jogo troca os seus.

## 0.8.0

### Minor Changes

- f1b2da2: Chute na virilha: o chute frontal (K) mirado na virilha de um homem adulto por uma mulher adulta o derruba. Ele se dobra para o lado da perna que o chutou, com as mãos no baixo ventre, desce num joelho e depois no outro, tomba de lado encolhido e levanta mais devagar que de uma queda comum; é uma queda própria (causa `groin`), nunca a de deitar. Pode ser bloqueado, evitado ou só pegar de raspão, e então ele apenas se dobra. Quem pode e em quem é uma regra configurável (`GROIN_KICK_RULE`, opção `groinKick` da área); criança e adolescente nunca chutam nem são alvo, qualquer que seja a regra. A luta entre dois NPCs não usa esse golpe.

  Quem cai por esse chute fica onde caiu, sem ser empurrado para longe pelos quadris de quem chutou. Corrige também um defeito antigo de quem cai por um chute: deitado, deslizava 18 cm pelo chão por causa das pernas de quem o derrubou e já tinha saído dali.

## 0.7.1

### Patch Changes

- e31d4b9: O empurrão que encosta em quem se levanta de bruços conta: o contato é medido na palma inteira, dos nós dos dedos à base da mão, e não só no meio dela.

## 0.7.0

### Minor Changes

- 08898ee: Chutes, rasteira e empurrão vão para a região mirada: `skeleton.createPlantedKick` leva o corpo inteiro do chute à pele da região com o pé de apoio parado e a perna fora do outro corpo, `skeleton.KICK_REGIONS` diz o que cada chute alcança, `skeleton.createPalmPush` põe as duas palmas nos ombros, no peito ou na barriga, e `skeleton.createBodySkin` mede a distância até a pele. Na sala, o golpe só conta com o pé ou as palmas a até 3 cm da pele; `play.fight.kick` e `play.fight.shove` mostram a região e a distância.
- c4244b7: O empurrão com as duas mãos funciona colado e em quem está no chão: as palmas param na pele de quem cai, a segunda mão vai à pele do tronco, a cabeça de quem empurra guarda distância da do outro e a marca não muda durante o golpe. Com alguém deitado ao alcance, o corpo abaixa e o empurrão pega na região marcada, que reage e desliza um pouco, sem tirar vida. A segunda mão encosta no tronco de quem está deitado ou, sem alcance, descansa ao lado do próprio joelho. `StoopRequest.bent` diz quanto o braço do golpe é mais curto que o esticado (palma dobrada no punho), e `FightArms.aim` aceita `beside`, que leva a outra mão ao lugar dela. O braço que mira fica com a melhor das tentativas do quadro, sem saltar perto do alcance máximo.
- 5944b64: O empurrão em quem está deitado, sentando ou se levantando conta com ao menos uma palma na pele (até 3 cm), a outra o mais perto que der: o jogador se abaixa até o corpo, as palmas vão para onde ele estará no contato (`PalmPush.press`), e quem fica de pé no meio do empurrão é seguido até lá. Antes contava com as palmas de 6 a 40 cm da pele. Num corpo de lado, em cuja beirada as duas descidas não acham pele, as palmas passam do ponto ou vão à pele mais próxima, em vez de o jogador empurrar o ar.

  O empurrão dado no fim de uma corrida, com o clipe dela ainda se desfazendo, também dá o passo e se abaixa: antes o jogador ficava de pé e as palmas paravam a 18–20 cm do corpo. As mãos vão para onde o corpo estará no quadro do contato, já com a reação dele, e a volta delas não atravessa mais o corpo em linha reta.

- d732b1b: O golpe de duas mãos mantém as duas no cabo e a ferramenta fora do corpo ao mesmo tempo: a subida e a volta são varridas junta a junta, sem trocar o ramo do braço, pelo caminho mais barato entre corpo, mão de apoio e vista (`sweepOver`). A mão de apoio escorrega na linha do cabo (`HandPathSlide.haft` e `aside`), não na linha da pegada ao fio, e não entra na dobra do cotovelo. Em 1ª pessoa o braço alcança com a escápula do corpo, a mão de apoio gira em volta do cabo redondo como a do corpo, e a mão que bate fica na vista, com o olho do momento (`ReachTrial.eye`). Também `armSwivelBetween` e `segmentsApart`.
- 7ef05b4: Ao socar quem está no chão, as pernas do jogador desviam do corpo deitado: `skeleton.createLegsClear` leva os pés, o giro e o corpo para fora da pele dele (`BodySkin`), quadro a quadro. O corpo anda sobre o chão pelo que falta ao braço, para o punho chegar, e com a mira fora do braço o golpe só vai a um braço deitado quando nada mais está ao alcance.

  O quadro do aperto custa bem menos: o plano do agachamento (`StrikeStoop`) não refaz o que não mudou, um golpe já planejado começa do plano feito (`StoopRequest.planned`), e o lugar dos pés é procurado aos poucos nos quadros do agachamento.

- 8ed9efa: Pulo para trás na sala: o oponente e os lutadores da luta do Shift+L, colados, saltam para trás até o alcance e continuam (`npcOf(id).hopping`, `hopping` do lutador na vista da luta). `Bout.hop` novo em `game-characters`: o lutador em guarda salta e não escolhe nada até pousar.
  Queda, nocaute ou empurrão no meio do salto descem da altura em que o corpo está, sem estalar para o chão. O espaço atrás conta paredes, o jogador, o par e o corpo deitado onde ele aparece. Com parede atrás, o lutador apertado dá o passo para trás como antes.
- 6e19e11: Fighters right against each other: `closeActionOf` decides between a hop back, a grab or nothing (hysteresis, floor free behind, tiredness, temperament), and `createBackHop` is the hop: both feet off the guard and back in it, the centre of mass in free fall in the air, for any height and age.
- 3883793: De perto, a rasteira e os chutes não atravessam mais o outro corpo: o jogador abre a distância que o golpe pede com um passo para trás antes da perna sair (`skeleton.strikeRoomStepOf`, `skeleton.kickRoomOf`), pelas regras de movimento da sala. Sem espaço atrás, a rasteira sai com a perna da frente, que deixa o tronco atrás. O pé inteiro (bordas e dedos), o joelho, a panturrilha e o tronco ficam fora do outro corpo, também quando ele cai por cima da perna (`PlantedKick.keepTrunkOut`). Em quem está no chão, a tecla da rasteira vira o chute no chão, e o pisão e o chute baixo param na pele, com o pé de apoio fora do corpo caído. O pé que chuta não puxa mais o corpo para baixo do piso no chute baixo (o quadril saltava mais de 20 cm num quadro), e o pé de apoio chega ao lugar antes de o outro sair do chão (`StepFeet.begin(..., within)`).
- 318ffc6: Golpe na perna aparece em quem leva: `createLegBlowLayer` (`LEG_BLOW`, `legBlowShareOf`, `legHurtPlaceOf`) faz a coxa ceder de verdade (o joelho dobra, o quadril desce com os dois pés no chão, o tronco se inclina, a mão vai à coxa e a pessoa manca) e a canela ser varrida para trás com o apoio perdido por um instante. Antes o quadril não descia nada e o tronco mexia 7,8 graus. O soco na perna mostra menos que o chute, e quem luta mostra menos que quem não luta.
- 6b95854: Chute no tronco joga o corpo para onde o golpe vai: `createTrunkKickLayer` (`TRUNK_KICK`, `trunkKickOf`, `trunkKickStepOf`). No peito e nas costelas os ombros vão para trás, a cabeça chega depois e os braços se abrem à frente; na barriga o quadril recua, o tronco dobra e as mãos vêm ao abdômen; o chute circular leva o corpo para o lado. Nos três a pessoa dá um passo com o golpe. Antes todos se curvavam para quem chutou, com os braços atrás do corpo. Quem leva o chute girando para o jogador, ou na base de luta em que o giro o deixou, dá o passo a partir de onde os pés estão (`standingFeetOf`, terceiro parâmetro de `trunkKickStepOf`).

### Patch Changes

- d1d37a8: O golpe planeja os dois braços inteiros, não só a mão que segura a arma: o antebraço e o braço ficam fora da cabeça num golpe mirado para cima, o ombro não vai além de 60° para trás do corpo, e o braço de apoio é marchado pelo golpe todo com o limite de velocidade do outro, sem atravessar o tronco nem dar a volta na cabeça num quadro.

  Em primeira pessoa, os dois braços e a arma entram no golpe e voltam dele em 0,16 s, em vez de saltar no primeiro e no último quadro.

  `HandStrikeTrack` ganha `support` (`HandStrikeArm`), o braço de apoio do golpe, e `game-characters` ganha `armThread`, `armEasiest` e `armLay`.

- 4cc67e7: O chute procura mais longe da postura do clipe a região sob a mira antes de passar para a vizinha (`PlantedKick.farther`, `PlantedKickConfig.fartherRest`): o circular na costela e o lateral no peito, de perto, vão à região marcada.
- 8247bd4: Chutes: o K em quem está no chão vai à região marcada na hora da tecla (cabeça, peito, barriga...), a perna varrida cede para longe da perna que varreu, e quem dá a rasteira abre espaço para o corpo que cai, sem uma perna entrar na outra.
- fb023df: O golpe decidido no clique, sem mira segurada, faz de 58% a 70% menos contas e escolhe exatamente o mesmo golpe: a busca do braço guarda os momentos que não mudaram, larga cedo o que já custa mais que o melhor, não recalcula a linha do braço a cada cotovelo tentado nem reposiciona a arma inteira a cada pegada perguntada, e a pose do tronco é tentada sem resolver os braços.

  A vista roteirizada em primeira pessoa chega de volta ao ponto pedido depois de um golpe, em vez de só se aproximar dele: o golpe seguinte não é mais decidido de novo a cada quadro.

- 04a3905: A mão vazia do soco e do empurrão dobra o punho até 19° para o lado do mínimo, como antes: o alcance de 28° é da mão que segura uma ferramenta. Com ele, o cotovelo do gancho saía do caminho aprovado e a mão entrava nas costas de quem era empurrado. `steadyWrist` e `EMPTY_HAND_ULNAR` passam a morar em `empty-hand.ts`.
- a7a2af1: O empurrão em quem está deitado ou se levantando não põe mais a mão dentro do corpo: quem acabou de ficar em pé com as pernas ainda dobradas cai da altura em que está (antes subia 20 cm em três quadros contra as palmas), a borda da mão do lado do dedo mínimo também fica fora do corpo, e em primeira pessoa a guarda da vista não puxa mais a mão que já está no caminho das palmas.
- 694cb53: Empurrão em quem está no chão: as mãos passam por fora das coxas e canelas de quem empurra, pousam na pele como ela está no quadro do contato e saem dela logo depois, e a guarda da vista e a folga dos braços não puxam mais a mão para dentro do corpo. Em pé, a cabeça de quem empurra fica 3 cm mais longe da de quem é empurrado. `createBodySkin` aceita as regiões que lê e `HeadRoom.lay`, uma folga a mais.
- ed61209: Empurrão em pé: o braço guarda a postura do começo ao fim, sem saltar de um quadro para o outro (junta de até 168 para 44 graus, mão de 0,57 para 0,08 m), e a palma chega mais perto da mira na cabeça.
- 68ef5b0: Golpes em quem se levanta: o chute segue a parte do corpo até o contato (um braço que cruzava o caminho desviava o pé em até 28 cm), o empurrão não passa as mãos por dentro do corpo, quem leva um chute pelas costas não leva a mão à barriga, e a reação e a queda da rasteira não dão salto de um quadro para outro. A rasteira com alguém logo atrás do jogador volta a acertar, e o pé de apoio dela não pula depois do contato.
- 5a78df9: Quem é atingido ao acabar de se levantar gira o tronco sobre o punho: os braços do jogador agora antecipam o ombro que vem, e não só o tórax (o punho entrava 21 mm no ombro por um quadro).
- f5a5a9c: O pé que chutou a canela recua com a pele que vem por cima dele quando a perna atingida cede, e a perna que passa por cima de quem caiu na rasteira desvia do corpo no chão.
- d52512f: Chute lateral de perto: com o quadril no fim do curso, a perna que chuta não passa mais do ponto e volta nos quadros antes do contato (o tornozelo dava um tranco de 45 cm).
- 9d80644: A primeira vez que um corpo se levanta do chão não congela mais a página: `createRiseMotion` lê o que toca o chão nas chaves do clipe que recebeu, em vez de resolver de novo cada postura (2,2 a 2,7 s num quadro). O levantar é o mesmo, número por número.
- 8fd5fc4: Rasteira: quem cai desvia das pernas e dos cotovelos de quem o derrubou pelo caminho mais curto, também com uma parede atrás do jogador (até 3 cm, antes 5).
- 816c24d: Chute no caído: a perna que dá o passo não atravessa mais o braço dele, e o passo se apressa quando ele está para se levantar. Um soco logo depois da rasteira leva o quadril de volta ao lugar sem salto.
  A saída do corpo caído não é procurada de novo enquanto nenhum dos dois se mexe.
- b4d9983: O chute lateral do K K acerta a região mirada em quem está a um braço de distância: o corpo dá o passo para trás de que a perna precisa venha quando vier a segunda tecla, a postura é procurada para o lado que o corpo vai olhar no contato, e o calcanhar entra de frente, com os dedos fora do corpo.
- 6a381fe: O soco em quem está no chão não entra no corpo que se encolhe em volta do punho, e em primeira pessoa o jab que ficaria fora da vista sai como direto, se este tiver lugar à vista. O empurrão para o lado leva as duas palmas a cada lado da mira, sem passar do alcance do ombro.
- bf00b24: Quem soca um corpo deitado escolhe antes um lugar ao lado dele, de onde a mão chega na região mirada e as próprias pernas ficam fora do corpo, e o golpe espera o passo até lá. `LegsClear.depths` mede as pernas de uma pose em vários lugares de uma vez; `MannequinAvatar.groundPoseOf` dá a pose do soco já abaixado e `StrikeAim.least` o tempo mínimo até o contato.
- fea383e: O braço do jab e do direto não troca mais de postura de um quadro para o outro: com o punho da mão vazia no fim da faixa (19 graus), o solve parava longe da mira alta e saltava para outra postura e de volta (até 114 graus e 0,55 m num quadro). `ArmIk` ganha `kept` (desligado por padrão), que contorna os fins de faixa perto da última solução em vez de procurar outra postura; o braço do golpe o liga nos golpes retos. Gancho, uppercut e empurrão não mudam.
- c6ce0af: Na volta do chute em quem está no chão, sair de um membro do caído não enfia mais o pé em outro (idoso, pelos pés, no peito: 3,4 para 2,5 cm).
- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.6.1

### Patch Changes

- 141d075: A meia-volta com uma mão, com duas pistolas ou atrás do escudo volta a manter o cano erguido e a arma à vista em primeira pessoa, e a pistola apanhada do chão sai dele na mão. O golpe em quem volta a cair mira onde o corpo vai estar: a previsão (`FallAgain.foresee`, `createRisenAt`) segue a queda passo a passo e conta a reação ao golpe anterior.

  O braço recolhido para desviar de um corpo que cai é solto no tempo que resta até o contato: o soco guardado parava até 6 cm antes da pele, porque a volta tinha velocidade fixa.

  A meia-volta não aloca mais conforme o V8 embute ou não uma função: `about-face-alloc` ficava vermelho em cerca de metade das execuções.

- de7bede: Quem é golpeado enquanto se levanta volta a cair sem que nenhuma junta gire mais rápido do que na mesma queda tomada de pé (`FALL_AGAIN.blend`), e o passo que antecede o chute conta no encontro do golpe com quem está subindo.

## 0.6.0

### Minor Changes

- 9744f12: O corpo abaixa para o golpe chegar embaixo: `skeleton.createStrikeStoop` dobra joelhos e quadril, inclina e gira o tronco com o ombro que bate e olha o alvo, com os pés no lugar, do quadril ao corpo deitado no chão. Soma-se à pose de qualquer golpe (punho ou pé: quem chama diz o ponto que bate), desce até o contato e sobe na recuperação, sem salto se for interrompido. Também `skeleton.stoopDepthOf` e `skeleton.stoopSecondsOf`. O plano diz o que falta antes do golpe (passo à frente, passo atrás, giro). Golpe no peito ou acima não muda. Na sala de teste, os socos do jogador no quadril e nas pernas já abaixam o corpo assim.
- be54dff: O alcance das juntas sai do quadro principal (§14): categoria `characters.joint-reach` (`WORKER_KIND_ID.CHARACTER_JOINT_REACH`, `skeleton.jointReachKind`, também no worker do `game-kit-defaults`), com `skeleton.jointReachOf`, `skeleton.restReachOf` e `skeleton.provisionalReachOf`. A área do manequim abre com a fileira espaçada por um alcance provisório pela estatura e a reespaça uma vez, quando todos os alcances chegam; `ready()` da área espera por eles, `play.ready()` não.
- f41a788: Andar e correr agachado e rolamentos do boneco.

  - `crouch_walk` e `crouch_run` (categoria locomotion): saem do mesmo gerador de marcha do andar e do correr, com a pelve mais baixa, joelhos e quadris flexionados e tronco inclinado (Steele, van der Krogt, Schwartz e Delp, J Biomech 2012, doi:10.1016/j.jbiomech.2012.07.028; tempos de Perry e Burnfield 2010). Pé plantado no apoio do andar para toda a fileira de corpos. Profundidade, alcance e passo são escolhas de projeto declaradas no código.
  - `roll_forward`, `roll_backward` e `roll_log` (categoria ground): rolamento para frente e para trás sobre o ombro e as costas (Lockhart et al., Int J Environ Res Public Health 2022, doi:10.3390/ijerph19074259; sem ângulos nem tempos na fonte, declarados no código) e giro lateral deitado no chão. O corpo avança pelo contato com o chão (sem deslizar) e volta à marca no fim do laço.
  - Faixa da pelve nas três direções passou de 180 para 540 graus (um rolamento gira o corpo todo, um ângulo contínuo). Nova checagem `support` no chão para trechos dinâmicos.

- 63df1ae: Chute baixo e pisão em quem está caído (`chute-no-chao`).

  - `game-characters`: `KickKind` ganha `low` (peito do pé) e `stomp` (calcanhar); `GROUND_KICK`, `GROUND_KICK_REGIONS`, `groundKickKindOf`, `groundKickRegionOf`, `groundKickPointsOf`, `groundKickAimOf`, `groundKickReactionWeightOf` e `layGroundKickReaction` (a reação do corpo no chão: cabeça vira, costelas encolhem).
  - `game-characters-three` (sala de teste): olhando para baixo perto de um corpo no chão, a tecla de chute vira pisão ou chute baixo na cabeça ou nas costelas; olhando reto ou para cima sai o chute normal. O dano é o `FightVitals` dos outros golpes (limitado a 0); corpo nocauteado pelo chute acorda ao levantar; corpo já apagado só reage.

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
- ac535d7: Na luta o corpo vira de frente para o oponente na hora: `fightPivotOf(ângulo, quadril, lead)` é o pivô de lutador (0,3 s para um quarto de volta, tempo escolhido, não medido). Ele gira em torno do meio da base: a pelve anda 8,6 cm num giro de 90° e a distância ao oponente se mantém. Os pés trocam um de cada vez: um gira sobre a bola do pé (`FootMove.about: 'ball'`, a bola fica parada e o calcanhar descreve um arco) enquanto o outro dá o passo. Girando para o lado do pé da frente, o pé de trás passa primeiro; girando para o outro lado, o da frente. O `Stepping` começa na base, com `pelvis.held` (a pelve presa na altura da guarda do primeiro ao último quadro) e `pelvis.angles` (a inclinação da pelve na guarda), e aceita `rate`, as amostras por segundo; passos de duração zero colocam os pés na base. Sempre que um passo começa ou termina, há uma amostra nesse instante. O pé apoiado na bola dobra os dedos para cima.

  Na sala de personagens, o NPC atacado, em guarda ou em luta pivota assim que o jogador passa de 15° da sua frente. Antes, ele só girava devagar, com a cabeça primeiro, e só depois dos 72°. Um golpe lançado a até 1,5 m, fora do campo de visão, também é ouvido: o NPC começa a virar 0,25 s depois (`HEAR_REACTION`, tempo escolhido). Esse golpe ainda acerta, porque o corpo não viu o golpe ser armado e a guarda que levanta enquanto vira chega tarde. Os clipes de pivô ficam para depois dos clipes que a sala precisa para começar (`StepClips.later`); se um pivô for pedido antes de ficar pronto, ele passa à frente da fila. As pernas do clipe entram em 0,1 s sobre as que o corpo tinha (sem o salto de 8 cm da pelve no primeiro quadro), e a base em que o pivô termina fica nas pernas enquanto o corpo está na luta; o próximo pivô começa nela. Fora da luta, a base volta às pernas de repouso em 0,4 s. Fora da luta nada mais muda.

- 1a90353: Golpes por baixo no modo jogar do boneco. O lutador lê a guarda do jogador: contra a guarda alta, ele testa com um soco no rosto e, depois que a guarda o para (ou depois de dois socos no rosto bloqueados), mira o estômago ou as costelas (o lado aberto), alternando os dois, e emenda a combinação: corpo e depois rosto. Com o botão direito e o olhar para baixo, o jogador baixa a guarda: os antebraços cobrem o tronco, e o golpe baixo para no antebraço. Olhando para baixo, o jogador também soca o estômago ou as costelas do corpo, e o lutador baixa o cotovelo quando lê o golpe. As reações: no golpe no estômago o tronco dobra para a frente e a mão vai à barriga; no golpe nas costelas o tronco inclina para o lado atingido. Em primeira pessoa, a vista dá um tranco para baixo no golpe no estômago (`RoomBodyHit.fold`, `blowJoltOf`). A lógica fica em `game-characters`: `guardLevelOf`, `blowHeightFor`, `bodyComboOf`, `lowGuardPoseOf`, `lowBlockPointOf` e `createBodyBlowLayer`.
- d47fc7d: Guarda de luta, empurrão com a mão aberta e tempo dos golpes do boneco.

  - Guarda: cotovelos fechados junto às costelas (um de cada lado da linha média), antebraços quase verticais, punhos na altura da bochecha; base escalonada com o pé de trás girado para fora, joelhos flexionados, ombros a 30 a 45 graus da linha do adversário. Soco direto, uppercut, jab e gancho partem dela e voltam para ela (jab e gancho do corpo antigo eram a imagem espelhada da guarda e foram espelhados).
  - Empurrão: parte da pose pronta (mãos no peito), punho em extensão (62 graus, Ryu 1991 e o limite de 70 da junta), palma para a frente, dedos para cima, mãos na altura do ombro, pé de trás empurrando.
  - Tempo: golpe toca o ciclo inteiro (guarda parada, golpe, volta, guarda parada, 0,8 a 1,2 s) e as fases de arremesso, contato e retração seguem o nível de habilidade (`SkillLevel`, padrão `untrained`; Sensors 2021, 21(23), 7882). Seletor "Habilidade" na sala do boneco.
  - Dados em `src/skeleton/clips/stances.json` e `strike-timing.json`; `tools/body-clips/port-attack-clips.mjs` os aplica. Braço pendurado fica a pelo menos 10 graus do tronco (o uppercut e o chute frontal atravessavam costelas, pelve e coxa).

- 3623e5c: O boneco levanta do chão com o joelho da mão dominante primeiro. Sentado depois de um empurrão para trás, ele não rola mais de lado: o calcanhar dominante desliza no chão até o joelho subir, a outra perna fica estendida e a mão oposta vai ao chão, depois vem o outro joelho e a outra mão, o peso passa para cima dos pés e ele sobe de cócoras (firme) ou um pé de cada vez com o dominante à frente (cansado, às vezes bambeando). De bruços, e em toda subida que rola para a barriga (de costas, de lado, do quadril), o joelho dominante vem para baixo do quadril com a outra perna estendida, depois o outro, nunca os dois juntos. API nova no `game-characters` (`skeleton.ground`): `SEAT_RISE`, `seatRiseIdOf` e `firmRiseIdOf` (a subida firme de cada mão: o id sem mão é a forma do lado que ele já traz primeiro, a outra é `<id>_firm_<lado>`), e o `fallOf` com a mão escolhe a forma firme dela. No `game-characters-three`, o jogador pede ao entrar no modo as subidas da sua mão e pede de novo quando troca de mão (o canhoto não caía na sala).
- ee9b053: Nível de músculos no boneco anatômico (spec 027).

  - 74 músculos do BodyParts3D (CC BY 4.0): a árvore IS-A da 4.0 e, para o grande dorsal, o reto do abdome, o masseter e o temporal (que a 4.0 não tem), a 3.0 alinhada à 4.0.
  - Cada vértice se move entre os dois grupos de ossos mais próximos da cadeia do músculo, pelas juntas posadas do esqueleto (uma malha, CPU, zero alocação por quadro).
  - `muscleScaleOf` e `muscleLeftAt` em `game-characters`: espessura do músculo por sexo (Janssen 2000), idade (Mitchell 2012) e musculatura.

- d6823d7: Nocaute e luta até o desmaio: saúde, fôlego e atordoamento numa luta (`createFightVitals` no `game-player`, dano por zona e força, bloqueio que absorve quase tudo, golpes e defesas gastando fôlego, guarda caindo e golpes lentos com cansaço, atordoamento acumulado por golpes seguidos na cabeça, nocaute por atordoamento ou saúde zerada, números escolhidos em `FIGHT_VITALS_DEFAULTS` com as referências). A queda do nocaute fica no SDK (`fallOf` com a causa `knockout`): mole, para trás ou para o lado do golpe, alguns segundos no chão e levantar devagar em 3,7 a 3,8 s; o levantar da rasteira (`get_up`) cai de 6,5 s para 4,0 s. Uma luta pura e com semente entre dois corpos (`createBout`), e no modo jogar do boneco Shift+L (ou o botão da bancada) põe dois bonecos para lutar sério até um cair desmaiado, com as barras de saúde, fôlego e atordoamento na tela. O jogador também tem os mesmos dados: nocauteia um NPC e pode ser nocauteado (tela escurece e a vista vai ao chão em primeira pessoa, `TestRoom.knockOutPlayer`; o corpo cai em terceira pessoa).
- d3ddb83: Os bonecos da área socam o jogador, e o jogador sente e se defende.

  - `createStrikeArm` (SDK): o braço de um golpe levado do clipe até a mira pela cinemática inversa do braço, um só para o soco do jogador e os dos bonecos.
  - Lutador ataca primeiro um jogador em guarda perto dele (alcance do golpe e mais um passo) a cada 1,5 a 3 s (sorteio fixo por corpo), jab ou direto pela distância; dá no máximo um passo, nunca persegue. Defensivo só quando encurralado (jogador ao alcance do braço por mais de 2 s enquanto bloqueia); destreinado nunca. Andar até um corpo continua pacífico. O contra-ataque também passou a ser mirado.
  - O punho segue o rosto do jogador até 0,15 s antes do contato e acerta só se chegar a 3 cm dele; quem sai na hora (S, A/D) leva um erro.
  - Sala: `strikePlayer` (tranco da vista de 3 a 6 graus na 1ª pessoa, volta em 0,25 s; borda da tela pisca; `RoomAvatar.hitBy` faz o corpo reagir; `playerHits`), `RoomAvatar.guard` (botão direito com as mãos livres levanta a guarda; com algo na mão continua arremessando) e `addKeyHelp` (teclas da página na ajuda F1).

- c110922: Nível de órgãos no boneco anatômico (spec 027, PR 3).

  - Órgãos do BodyParts3D (CC BY 4.0): encéfalo, coração, os cinco lobos dos pulmões, traqueia e brônquios principais, esôfago, diafragma, fígado, estômago, baço, pâncreas, rins, duodeno, jejuno, íleo, cólons, reto, bexiga e próstata; a 3.0 alinhada à 4.0 pelos ossos axiais onde a 4.0 não tem superfície fechada.
  - Cada órgão escalado à massa de referência da ICRP 89 (Tabela 2.8, sexo e idade; `organMassOf` em `game-characters`), na densidade do tecido, e preso à coluna, à pelve e à caixa torácica como os músculos: uma malha, uma chamada de desenho.
  - Nível "Órgãos (e ossos)" com a chave "Músculos sobre os órgãos"; `setBreath` expõe a respiração (diafragma e pulmões) sem animar.
  - O perfil da pele do tronco é medido sem os braços (`armFree` em `tools/anatomy-asset`): o registro do tórax deixa de contar os braços encostados como largura do tronco.

- e81d915: Pescoço do boneco pela secção medida, trapézio em rampa.

  - `neckSectionOf` e `NECK_SECTION_STATION` (`game-characters`): a secção do pescoço por altura medida no BodyParts3D (CC BY 4.0, `tools/anatomy-asset/src/neck-sections.ts`), entre os marcos do corpo (fúrcula e queixo na frente, C7 e a base do crânio atrás), sobre a largura e a profundidade do pescoço da ANSUR de cada corpo.
  - O boneco desenha o pescoço por essa secção (esternocleidomastoideos na frente, nuca até o crânio atrás, o pescoço sob o queixo indo até o queixo desta cabeça) em vez de um tubo de 56 % da largura medida.
  - O tronco sobe dos ombros ao pescoço por uma curva por direção (o trapézio), saindo pela inclinação do próprio tronco e chegando ao pescoço por ele: sem a placa larga até C7 com degrau.

- 3e41802: Tiro no ombro ou no braço não levanta mais o ombro: ele vai para trás e para baixo com o giro do tronco, o braço ferido pende e a outra mão segura o ombro (`createArmHitLayer`, lugares `armL`/`armR` do `hitBy`). A mão que segura o ombro não levanta a própria clavícula.
- 985ed11: O corpo que se dobra com um golpe não leva mais a cabeça para dentro de quem bateu: `skeleton.createHeadRoom` recua o quadril, com os pés no lugar, só o que falta de espaço entre a cabeça dele e o olho e a cabeça do outro (`skeleton.HEAD_ROOM`: folgas, limite e tempos). Na sala de teste, a meio metro, o soco na barriga deixa de abrir a cabeça do alvo na câmera em primeira pessoa, e a dobra continua inteira. A folga vale também antes do golpe: o alvo inclinado na guarda recua devagar enquanto o punho vem (`HEAD_ROOM.near`), e o queixo não aparece mais aberto no quadro do contato.

  Limite conhecido (`it.fails` "KNOWN LIMIT" em `mannequin-head-room-approach.test.ts`): o segundo soco no quadril de quem já está dobrado sobre o jogador ainda leva a cabeça do alvo para dentro da do jogador (3,9 a 5,7 cm) e a 3,9–6,8 cm do olho; o quadril já recuou o máximo.

- 8b48faf: Coronhada em toda pistola e revólver de `HANDGUNS`: `whipOf` (tempos, velocidade e energia pelo peso da arma), ação `whip` da arma na mão, com som, e na sala de tiro a tecla G, que bate na região do corpo sob a mira, dá o passo que falta e recua depois. Marca de golpe contundente na pele do manequim: `bluntWoundOf` (`game-characters`) e `mannequin.holes.addBlow` desenham o hematoma, que passa de vermelho a roxo, e, sobre o crânio, o corte que sangra. Corrigido: ao trocar de clipe, a mistura partia de uma pose que já tinha a inclinação do olhar e a do golpe, e o tronco mergulhava ao começar ou parar de andar olhando para baixo. A mão que solta a arma desce e volta dobrada (`HeldTool.released.folded`), e quem bate firma os pés (`RoomPlayerShove.planted`): com W apertado o corpo entrava em quem apanhava.
- 4fab11a: Quem está se levantando leva golpe: soco, chute, rasteira e empurrão acertam o corpo como ele está desenhado, na região que a mira escolhe entre as expostas. Com o quadril abaixo de 75% da altura de pé (`FALL_AGAIN.stands`) ele volta ao chão a partir da pose em que está, sem salto (`fallAgainOf`), e se levanta de novo; acima disso reage como quem está de pé. Nocauteado no meio do levantar, fica no chão. O passo de quem recua ou se vira saindo da base de luta não troca mais as pernas num quadro só (o joelho girava cerca de 49 graus): a base sai enquanto as pernas do passo entram. O chute apertado durante outro golpe acerta quem levanta ou está no chão quando chega a vez dele, e o chute sai mesmo com o clipe de algum pé ainda por compilar. De joelho, com o tronco erguido (`isRaised`), o soco e o empurrão vão ao tronco que está sob a mira, e as mãos não atravessam mais o corpo no caminho. A rasteira mira onde a perna vai estar no contato (`MannequinAvatar.kickReachTo`). Quem volta ao chão não cai mais por dentro do jogador, que recua. O soco em quem se levanta escolhe a região e o ponto pela pose que a pessoa terá no contato (`risingPunchOf`); o soco guardado pega também em quem voltou a cair, e a mão não entra no corpo de quem se levanta; o chute só acerta se o pé chega (quem já saiu não leva). De frente, de lado, redondo e rasteira pegam em quem está de pé até 1,4 m com a mira até 22 graus para o lado. A volta em quem está deitado consulta a sala (`RoomViewControl.wayOf`: onde `moveBy` pararia, sem mover ninguém) e, sem lugar, o golpe vai à região seguinte. Limite conhecido: a cabeça de uma mulher deitada, a 0,72 m ou mais do peito dela, em terceira pessoa: o soco vai ao peito.
- 0828bf6: Quem levanta na horda fica de pé onde o levantar o deixou, virado para onde ficou, e só então se vira para o alvo pelo giro da multidão: antes o desenho desfazia o giro (180 graus de costas, 90 de lado) e o deslocamento (até 0,5 m) em 0,2 s, e um osso saltava até 1,3 m num quadro.

  Novos: `skeleton.KNOCKOUT_RISE_EXITS`, `skeleton.RiseExit` e `skeleton.movePose` em `game-characters`; a opção `balance.getUpExits` (padrão `KNOCKOUT_RISE_EXITS`; o agente para antes de uma célula bloqueada) e o evento `stand` em `game-crowd`. Quem desenha a horda com um levantar que termina no lugar passa as saídas zeradas.

- 54f4a66: A morte na horda. Quem morre já caído continua no chão, e quem morre levantando desaba da pose em que estava e no rumo em que estava, sem se erguer antes nem girar no chão. O morto de uma explosão é desenhado do estouro ao pouso (os corpos de `crowd.thrown`, vivos ou mortos) e chega ao chão já deitado. O lado da queda é escolhido uma vez pela multidão (`store.fallSide`, `Corpse.side`) e o cadáver é o mesmo depois que a câmera vira e volta.

  Novos: `fallSideOf`, `FALL_SIDE`, `FREE_SLOT` e `CARRIED_BODY` em `game-crowd` (`fallSideOf` segue exportado por `game-characters-three`); `identity`, `side`, `balance` e `balanceSeconds` em `Corpse`; `fallSide` e `landed` no store; `skeleton.tumblePose`, `skeleton.liftPose`, `skeleton.facePose`, `skeleton.tiltBetween` e o parâmetro `rootWeight` de `skeleton.mixPoses` em `game-characters`; `HordeCrowd.thrown` e `MannequinHorde.flightPoseOf`.

- d41bf31: Levantar do chão sem cara de robô e girar no chão sem deslizar. `createRiseMotion` (mesma assinatura) sai de `fall-motion` para `skeleton/rise-motion.ts`: uma curva só pelas chaves (Hermite), os grupos em sequência (a cabeça e os braços depois do quadril), o tronco à frente da pelve ao sair do assento e os braços à frente do quadril indo de quatro; o giro no chão rola sobre o que está no chão e passa por uma postura nova, `prone_tuck_l`/`prone_tuck_r` (os joelhos dobrados e os pés fora do chão a caminho da barriga).

  Quebra: saem as exportações `RISE_OVERLAP` e `RISE_HANDS_DOWN` (do antigo `createRiseMotion` em `fall-motion`). Novas: `RISE_DELAY`, `RISE_DELAY_RAMP`, `RISE_END_RAMP`, `RISE_FROM_CROUCH`, `RISE_HOLD_CARRY`, `RISE_LEG_CARRY`, `RISE_SEAT_LEAD`, `RISE_SEAT_HEAD`, `RISE_SEAT_SPAN`, `RISE_FOURS_LEAD`; `RISE_LAST_PUSH` e o tipo `RiseMotion` continuam, agora vindos de `rise-motion`.

- 6215d9a: Levantar do chão sem paradas e girar no chão como quem rola. O corpo que vira de costas ou de lado para a barriga mantém a cabeça apontada para onde estava (antes girava 90 a 180 graus sobre o chão, como um ponteiro) e por isso levanta olhando para outro lado: quem põe o corpo de pé depois de um `*_get_up_*` soma `ground.endHeadingOf(animação)` ao giro do corpo. O jogador em terceira pessoa, os bonecos, a luta e os pedestres da sala já fazem isso.

  Novos: `ground.endHeadingOf`, `ground.turnBody`, `ground.axisOf`, `heading`/`axis` nas chaves de chão, a postura `fours_back`, `RISE_ONSET`, `RISE_PUSH_CARRY`, `FreeWalk.turned`; em `game-crowd`, `moveBy` recebe o giro (opcional).

  Em primeira pessoa (ou com a arma na mão) a vista gira junto com o corpo durante o giro no chão, em vez de ficar olhando para dentro do tronco, e volta suavemente no trecho final da subida, com o corpo virando junto: o jogador termina olhando para onde olhava antes da queda (somado o que o mouse mexeu). `createRiseView().step` recebe o `dt` do quadro.

  O pedestre que levanta virado só anda depois de estar a menos de 60 graus do caminho, e quem para para reclamar só se vira depois de de pé. `FreeWalk.turned` passa a não devolver nada e a partir da vista atual quando o corpo a seguia. `Player.update` da sala aceita o tempo do tombo à parte (parado na pausa). A rasteira em primeira pessoa só levanta a vista no fim da subida.

  Ao levantar, o lugar do jogador vai até onde o quadril ficou (`RoomViewControl.moveBy`, novo: anda pelo chão e para no que está no caminho) antes de o corpo voltar ao rumo, então ele fica de pé onde levantou, sem o salto de até 1 m nem o escorregão. Se uma parede segura o jogador, o corpo volta para o lado livre aos poucos. Funciona também nas áreas fora da borda da arena, numa sala com motor de física. Sala sem `moveBy` mantém o comportamento antigo. O pedestre virado por ter levantado continua virando antes de andar mesmo que os outros o segurem no meio do giro.

  Dívida conhecida: no empurrão de lado o ponto mais arrastado do corpo ainda soma 33,5 cm no giro (homem de 1,76 m; a meta era 30).

- c52a242: A mão e a pistola não tremem mais andando nem correndo, nas duas câmeras. A corrida tem a fase aérea que faltava (`DemoSequence.push`, `RUN_PUSH`): o corpo troca de pé sem o tranco de 9 g de um quadro. A vista pelos olhos do corpo não bate mais num limite seco, e o que está nas mãos é posto no olho do mesmo quadro (`MannequinAvatar.steadiedEye`), não no do anterior. Correndo, a arma baixa pende de um braço que cede ao sobe e desce do tronco, numa inclinação que o punho alcança.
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

- 0e53851: Todo golpe que toca um corpo aparece nele desde o quadro do contato: no rosto a cabeça vai com o golpe, no corpo o tronco dobra, na guarda alta, baixa ou encenada o braço cede e o tronco absorve, com os pés no chão. `blowReactionOf`, `createBlowReactionLayer` e `createPoseCarry` são a regra pura (direção, força, região, guarda e massa; números em `BLOW_REACTION_RULES`), para qualquer golpe e qualquer corpo. O olhar não desfaz mais o recuo da cabeça, e o golpe antes de a encenação ficar pronta também tem reação e dano.

  Muda o ritmo da luta: quem se defende e recua dá o passo para trás 0,2 s depois da defesa, em vez de 0,5 s.

- 636b05b: `skeleton.createRegionAim()`: a linha da mira escolhe o corpo ao alcance, a região (cabeça, pescoço, peito, costelas, barriga, quadril, braços, pernas) e o ponto de contato na pele dela, com a normal e o `SegmentId`. Genérico (não conhece punho nem arma), estável na divisa e sem alocar por quadro. `skeleton.SEGMENT_OF_JOINT` diz o `SegmentId` de cada junta do esqueleto. Na sala de personagens, `?mira=1` (`aimReadout`) escreve a região sob a mira e marca o ponto de contato.
- 593a59f: Golpes de perto: abaixo da distância em que o golpe cabe, ele sai na variante curta do mesmo golpe (cotovelo dobrado, giro do tronco, menos força), e os braços param na superfície do corpo à frente em vez de atravessar (`createFightArms`, `createArmClearance`, `CLOSE_STRIKE_DEFAULTS`). Vale para o jogador, os NPCs e a luta entre dois corpos (Shift+L); nesta última a força do golpe não cai com o espaço. As três são só para o punho.

  A mão desenhada tem um teto único de velocidade em metros por segundo (`handSpeed`), igual a 30 e a 60 quadros por segundo: ela não salta ao recolher, ao dobrar, na troca de alvo nem na troca do braço que cede; e os braços desviam de onde a cabeça e o tronco do outro corpo estão indo (`ClearanceBody.late`).

- 1df776f: Soco em quem está no chão: vai para a região descoberta mais perto da mira que o punho alcança (cabeça, peito, barriga, lado, braço, perna), o corpo abaixa e avança para ela, e a região recebe o dano e a reação (`createGroundPunchAim`). O punho que para sobre o corpo, antes do ponto mirado, também conta (`createStrikeTouch`). Quadril, braço e perna do caído têm reação própria (`GroundBlowRegion`: o quadril torce, o membro atingido recolhe) e o corpo não é mais jogado para o lado quando a reação acaba. O gancho de baixo (uppercut) no tronco de alguém pequeno abaixa o corpo de quem bate.
- 9ed1423: Os socos do jogador vão para a região do corpo que a mira aponta: o corpo e a região são escolhidos quando o golpe é pressionado e valem até o contato; cada golpe tem as regiões que alcança de forma natural (`PUNCH_PLACES`), e reação, som, dano e defesa são os da região atingida. Mirado no quadril ou numa perna, o soco abaixa o corpo do jogador (virando para o alvo de lado) e acerta lá.

### Patch Changes

- 00cabcb: A primeira abertura do modo jogar da área do manequim fica jogável em ~2 s (antes ~6,5 s): os clipes do jogador além do andar e do correr compilam depois de os corpos estarem postos, e a resposta da encenação (`characters.stage-interaction`) traz as chaves do gesto, de modo que a thread principal não as resolve de novo ao chegar (8,8 s a menos). O alcance das juntas da fileira é lembrado por esqueleto.
- e2d3525: Um buraco que chega à ponta de um tubo leva a ponta junto (o anel ficava desenhado no ar). O bloco arrancado de um poste tira do corpo só a largura dele. O gerador portátil é uma peça só. O bloqueio desce a luva ao tronco quando o soco não alcança o rosto, e o passo lateral abre os braços. O avatar do manequim mora em `src/avatar`. As pistolas montam em um terço do tempo: cilindros, guarda-matos e medidas são feitos uma vez e reusados.
- c881193: O aceno mira a mão num ponto que é fração do braço do próprio corpo (a criança de braço curto deixava de alcançar o alvo fixo em metros), e a fileira e o palco da sala do boneco reservam para cada corpo o volume que os clipes de chão (rolamentos) percorrem, não só o raio das juntas em pé.
- 17c5e50: A casca do braço do boneco afunila como a pele (antebraço mais fino no punho), e o solver evita o tronco próprio só nos pontos que a verificação `self` lê.
- fe0bed4: O braço do boneco não entra mais no próprio tronco nas interações (aperto de mão, abraço, aceno, conversa).

  - Causa: o IK dos contatos mantinha o braço fora do parceiro, nunca do tronco do próprio corpo, e só os pontos do cotovelo, antebraço e mão eram vigiados (o braço superior não). Em corpo largo (IMC alto) e em criança o braço superior saía de dentro do tronco. O gesto do abraço também soltava os braços a 12 graus fixos, menos que o braço em repouso do corpo largo.
  - Correção: o solver evita o tronco do próprio corpo (a casca do `game-characters`), com pontos ao longo do braço superior, e deixa cada ponto afundar só o que afunda em repouso (`armRestPress`); o gesto do abraço solta os braços a no mínimo `armRestAbduction`. Verificação nova `self` em `checkInteraction` (todas as interações, todos os quadros).

- e9e37a8: The duck under a hook takes the head out of the fist's line, the feet planted: the hips go back 14 cm instead of 6, so the knees bend without asking the planted rear ankle for more dorsiflexion than it has.
- 1e253c8: O ciclo de caminhada do boneco deixa de dar pulinho.

  - Causa: o corpo se apoia no pé mais baixo (`poseSkeleton`), então a altura da pelve era a da perna de apoio, que encurtava 4,5 cm em 80 ms na saída do pé (o joelho dobrava antes de a outra perna receber a carga: o ciclo tirava o pé aos 50% e a literatura aos 60%) e a pelve subia e descia de 3 a 4 vezes por meio passo (cada junta parava a cada uma das 8 chaves, `smoothstep`).
  - `game-characters`: `plantStance` resolve quadril, joelho e tornozelo das pernas em apoio para a pelve seguir a trajetória de quem anda (duas subidas por passada, pico no apoio médio aos 30%, excursão de 4,8% da altura do quadril, mínimo no meio do duplo apoio) com o pé no chão, para qualquer corpo, e dobra mais o joelho do pé em balanço onde as chaves o raspariam no chão (folga de 1,4% da altura do quadril). `DemoSequence.cyclic` junta as chaves por um cúbico periódico monotônico (sem parar em cada chave, sem degrau na emenda; 50 chaves por ciclo); `lowestSupport` passa a aceitar um lado. As linhas do ciclo seguem Perry & Burnfield (saída do pé aos 60%, joelho 17 graus na carga e 57 no pico do balanço, quadril 28 no contato). Fontes em `walk-gait.json`. A corrida só ganha a interpolação contínua (ainda sem fase aérea).
  - `game-characters-three`: a guarda da virilha ganha 2 entradas de dívida (`full_f walk`, `strong_f walk`: 1 triângulo; a flexão do quadril no contato do calcanhar é agora 32 graus, antes 28).

- 6ca0d36: `ArmIk.reset` esquece tudo: a postura que o cálculo do braço tentaria em seguida sobrevivia de um golpe para o outro, e o mesmo empurrão em quem está atrás saía com a mão a 2 cm do peito em vez de 10, conforme o golpe anterior.
- 851ea95: As contas pesadas do corpo (clipes de chão, rastejar, encenação dos golpes) somadas, custam na abertura fria do modo jogar cerca de um terço do que custavam (99 s para 34 s de quadro principal numa máquina carregada), com a mesma saída byte a byte: os solucionadores posam de novo só as juntas que cada ângulo move, em vez do corpo inteiro, e não somam as linhas zeradas. Condição para quem usa `createReachSolver`: a função `depthOf` tem de ser pura e não ler `solver.posed` durante o `solve` (atualizado só no fim); ela deixa de ser chamada para os pontos que o ângulo movido não carrega. Vale também para quem joga sem workers, onde elas rodam no quadro principal.
- d19d3e4: Estaciona o golpe na mira (`specs/golpe-na-mira-design.md` §13.10): o golpe de arma branca volta a ser desenhado pelo movimento escrito, com a ferramenta presa na mão. Saem `armPinAt`, `WeaponFx.blowDecisions` e as métricas `blows_prepared`, `blows_decided_late` e `blow_begin_ms`.
- e14be77: Gancho: o punho fica no mesmo nível da carga ao impacto. A pose carregada e o drive do gancho eram escritos em ângulos do braço a partir do ombro, e o impacto por alvo da mão no queixo; quando o centro glenoumeral desceu, o punho carregado caiu 10 cm abaixo do impacto e o arco deixou de ser horizontal. Agora a carga e o drive também põem a mão por alvo no queixo, na altura do impacto (`stances.json`, `strikes.clips.hook`), e acompanham a geometria do corpo.
- 9974b98: A marca da mira na tela e o soco saem da mesma escolha (corpo e região), nas duas câmeras, e a marca fica na região mirada até o fim do golpe. A marca mostra também o alvo mantido entre dois socos, e o solta quando ele cai, é nocauteado, some, quando o jogador troca de corpo ou quando o modo fecha. Mão erguida na guarda não põe mais ninguém ao alcance. O braço que bate, dobrado no caminho, chega estendido ao contato (`strikeUnfoldRate`). O golpe curto mede espaço e encurtamento no ombro e no punho com o corpo já abaixado.
- 53f4f27: Aim by region: `direct` is no longer true for a line that passes beside the body (a graze or a hit of the ring search now counts only with the line inside the ring of its own height).
- 7afc1f1: Soco mirado com o quadril virado para longe da mira (o pivô do gancho): o tronco vem atrás antes de a trava do plano do peito empurrar o braço; o gancho bloqueado para na guarda, não 7 cm antes.
  Chute com passo em quem se levanta: o passo e a mira vão à região como ela estará no contato; a rasteira não persegue a canela enquanto o corpo sobe.
- ad141a7: Soco em quem ja se levantou tem reacao de quem esta de pe; nocauteado levanta sem salto de pose; o boneco do par avanca a reacao uma vez por quadro; o golpe no ar quando o jogador cai nao volta depois.

  Saem `armStop` do avatar do boneco e `ArmClearance.stoppedBy` (ninguem lia). O recuo do quadril volta suave quando uma acao encenada ou a luta entre os corpos comeca no meio de uma reacao, e o punho recolhido sob o olho acompanha a troca de camera sem salto.

- 52cf9f6: Socos de perto: a mão presa junto ao rosto contorna a cabeça em vez de atravessá-la, as duas palmas do empurrão vão ao alvo também de lado, a bacia não salta no pivô de quem levou um golpe na postura de luta, e sem ninguém na linha da mira o golpe vai a quem está à mão antes de quem pede um passo.
- 3013962: `checkPair` (interações): confere uma interação num único par ordenado de corpos, o mesmo passo que `checkInteraction` dá para cada par; quem não pode rodar todos os pares de uma vez (um teste que devolve o laço de eventos entre pares) usa este caminho com o mesmo resultado.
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
