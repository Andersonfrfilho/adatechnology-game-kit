# @adatechnology/game-characters

Engine-agnostic living bodies for games: body proportions, rig, an 11-kind segment tree with 6 crowd regions, and a damage model (protection, penetration, severity, dismemberment, death, bleeding) as a DestructibleImpl. Deterministic. Knows nothing about any game.

API completa: `packages/game-characters/README.md`.

## Quando usar e quando não usar
- Use para: criar personagens, ler juntas e segmentos, trocar o nível de detalhe (perto: segmentos; longe: regiões), descrever o corpo como peças de destruição.
- Não use para desenhar (é o `game-characters-three`) nem para regra de zumbi (é o `game-characters-undead`).

## Como usar
```ts
import { createCharacters, segmentsBelow } from '@adatechnology/game-characters'

const kit = createCharacters({ packs: [{ id: 'meu-jogo', presets: [{ id: 'guarda', kind: 'guarda', vitality: 120 }] }] })
const guarda = kit.create({ seed: 7, kind: 'guarda', height: 1.85 })
guarda.rig.joints.shoulderL        // [x, y, z] em metros, esquerda em +x, de frente para +z
guarda.segments                    // 17 segmentos: hp, max, status, attached
segmentsBelow('upperArmL')         // ['forearmL', 'handL']: o que cai junto
guarda.setDetail('regions')        // longe: regiões do jogo (cabeça 40, braço 60, perna 80)
guarda.state().body                // { alive, vitality, missing, limp, crawl }

// dano: um Hit do contrato (ou com pontos já resolvidos); devolve eventos de destruição (`damage`, `hole`, `body`, `detach`, `leak`...)
const eventos = guarda.hit(shotToHit(shot, ponto))  // Shot do game-weapons, com `mass`
guarda.lastHit                      // { points, killed, headshot, through, exitEnergy, absorbedBy? }
guarda.update(dt)                   // sangramento: um `leak` por segundo por ferida; o atordoamento passa
mundo.register(guarda)              // um DestructionWorld do game-destruction hospeda o corpo
kit.penetrateLine(shot, [{ character: a, part: 'torso', distance: 3 }, ...])  // uma bala atravessando vários corpos
```

## API principal
| Função / tipo | Para que serve |
|---|---|
| `createCharacters(options?)` | kit: `packs`, `patch`, `remove`, `body` (proporções), `corpses` (400 corpos, 900 s) |
| `kit.create(spec)` | personagem a partir do preset (`spec.preset` ou o de id `spec.kind`); o spec vence o preset |
| `GUIDE`, `TEAM_GAME`, `createBodySpec` | proporções; `joints` e `segmentRadius` mesclam chave a chave |
| `createRig`, `GAME_BONES`, `JOINT_PARENTS` | juntas escaladas; ossos 0 a 11 do corpo instanciado |
| `SEGMENT_TREE`, `SEGMENT_NUMBERS`, `segmentsBelow` | os 17 segmentos, os números do Arsenal (vida, `MULT`, `BLEED`), a cascata |
| `REGION_SEGMENTS`, `REGION_HIT_POINTS` | as 6 regiões e a vida da região no jogo |
| `character.describe() / state() / setDetail / reset` | peças e estado no contrato de destruição |
| `character.hit / update / serialize / load` | dano, sangramento, salvar; `lastHit`, `bleeders()`, `limping`, `stunSeconds`, `intactProtection()`, `resistanceOf`, `protectionAgainst` |
| opções `damage`, `penetration`, `protection`, `calibers` | regras (`preset: 'kit' \| 'arsenal' \| 'elenco'`, `deathRule`, `severity`, `spread`), modelo de penetração, camadas e tabela de calibres |
| `PROTECTION_PRESETS` | `vest_police` (14; 0,3/0,8), `vest_military` (28; 0,5), `helmet_combat` (9, uma bala de pistola), `turnout_gear` (fogo 0,25, membros 0,8) |
| `penetrateLine`, `penetrationForce`, `segmentResistance`, `energyKept` | P7: 9 mm atravessa 2 corpos, 5,56 três, .308 quatro |
| `layeredProtection` | mordida e arranhão em camadas: `1 − Π(1 − b·c)`, teto 90 % |

## Compõe com
- `@adatechnology/game-contracts`: `BodySlot`, `SegmentKind`, `BodyRegion`, `MISSING_BITS`, `ObjectState.body`.
- `game-characters-three` desenha; `game-characters-undead`, `-people` e `-uniformed` trazem presets.

## Cuidados
- O motor está em joules. `Hit.points` só quando o jogo já tem a própria tabela (o `team-game` dos goldens); sem isso, `3,5·E^0,37`.
- Uma sequência de sorteios por personagem (`seed ^ contador de golpes`); `spec.random` substitui para reproduzir um jogo gravado.
- `detail: 'regions'` usa a regra do `zDamage` do jogo (cabeça 40, braço 60, perna 80, bits de `MISSING_BITS`); `segments` usa a regra do kit.
- Regra de zumbi (tipos, idade, explosão do inchado, imunidade ao fogo) fica no `game-characters-undead`: aqui só os ganchos genéricos.
- Lado esquerdo em +x (Elenco e Arsenal concordam); o `TEAM_GAME` guarda as juntas do jogo como estão.
- `setDetail('regions')` soma os segmentos (sem perda); voltar para `segments` espalha a fração da região (com perda).
- Sem `Math.random`: só a semente do spec.

## Passo do golpe (`skeleton.strikeStepOf`, `createStrikeStep`, `createStepFeet`)

Golpe em alguém além do alcance do membro: quanto o corpo precisa andar (o alcance é parâmetro: braço, perna, braço + lâmina), o caminho repartido até o contato e os pés que ficam no chão enquanto o
corpo anda. Quem chama move o corpo pelas regras dele (paredes, outros corpos). Golpe do corpo inteiro (chute, rasteira) também tem distância mínima: `strikeRoomStepOf(distância, { least, most })` é negativo quando
é preciso recuar, e `kickRoomOf(esqueleto, tipo, poseDoContato)` diz o mínimo de cada chute. Na sala: `mannequin-stride.ts` de `game-characters-three`.

## Colados na luta: pular para trás ou agarrar (`skeleton.closeActionOf`, `createBackHop`)
- Decisão pura: `closeActionOf({ state, distance, room, tiredness, temperament, busy, roll, longest, canGrab })` devolve `hop` (com a distância), `grab` ou `none`. Um `CloseState` por par: `closeStateAfter` a cada
  quadro, `closeStateActed` depois de agir. Colado a partir de `near` (0,52 m) e até `clear` (0,62 m); sem chão livre atrás nunca pula; números em `CLOSE_QUARTERS`.
- O pulo: `createBackHop({ skeleton, guard, distance, most })`, da guarda à guarda, dois pés. `placeAt(t)` é o recuo do corpo no chão e `poseAt(t, pose)` a pose inteira, desenhada com `stand` **falso** (o pulo tem altura
  própria: com `stand` o corpo nunca sai do chão). Pode golpear a partir de `plan.times.ready`. Limite por altura e idade em `backHopLongestOf`; números em `BACK_HOP` (escolhidos, não medidos).
- Na sala (`game-characters-three`, `mannequin-back-hop.ts`): o oponente e os lutadores da luta (`Bout.hop`) pulam; o jogador não (o pulo só libera o golpe em ~0,8 s). O agarrão não tem animação própria (`canGrab: false` até existir). `stepBackOf` continua sendo o passo curto de recuo.

## Folga da cabeça numa dobra (`skeleton.createHeadRoom`)

Recua o quadril, com os pés no lugar, só o que falta de espaço entre a cabeça do corpo atingido e o olho e a cabeça de quem bateu; `lay(pose, place, other, wanted, dt)` por quadro (com `other` nulo volta para casa devagar), `reset()` na queda. Números em `skeleton.HEAD_ROOM`.

## Região do corpo sob a mira (`skeleton.createRegionAim`)
- Escolhe corpo, região e ponto de contato pela linha da mira, **por região** e nunca por ponto exato; `null` só sem ninguém ao alcance. Não conhece punho, chute nem arma. Um `RegionAim` por atacante
  (guarda a escolha para não piscar); o objeto devolvido é reaproveitado.
- `pick(corpos, { eye, look, origin, yaw, opening, min, max, regions })`: `eye`/`look` são da mira (olho ou câmera), `origin` é de onde sai o golpe (ombro, quadril) e o alcance conta dele. `yaw` em
  radianos, `opening` em graus para cada lado. Devolve `body`, `region`, `segment`, `direct` (a linha toca o corpo numa região aceita e ao alcance; senão a região é só a mais próxima), `inReach`, `distance`, `point`, `normal`.
- Golpe em curso: seguir o corpo e a região em que ele começou com um segundo `RegionAim`: `pick([corpo], { ..., opening: 180, max: Infinity, regions: [região] })`; escolher de novo a cada quadro troca de alvo.
- `regions: []` e `max: NaN` devolvem `null`. Corpos que dividem o mesmo `posed` (horda) precisam de `id` próprio.
- Punho: `origin` no ombro, `max` ~0,95, `regions: ['head','neck','chest','ribsL','ribsR','stomach','pelvis']`, age sempre. Faca: `min` 0,25, `max` ~1,15, todas as regiões, e corta só se `direct`.
- Vocabulário: `AIM_REGIONS` (os `SegmentId`, com o tronco dividido em `chest`, `ribsL`, `ribsR`, `stomach`); `AIM_REGION_SEGMENT` e `AIM_REGION_BODY` levam ao dano e às 6 regiões da multidão;
  `SEGMENT_OF_JOINT` leva qualquer junta do esqueleto (dedos também) ao seu `SegmentId`. Não criar outra lista.
- Ver na sala: `sala-personagens.html?area=mannequin_area&mira=1` (rótulo sob a mira e ponto no contato); prints em `examples/characters-test-area/mira.mjs`.

## Chutes, rasteira e empurrão por região (`skeleton.createPlantedKick`, `skeleton.createPalmPush`)
- `KICK_REGIONS[tipo]`: regiões que cada chute alcança (frontal, lateral e circular: tronco e pernas; rasteira: canelas). Mira fora delas vai para a mais próxima.
- `createPlantedKick(esqueleto, perna, tipo)`: leva o corpo inteiro ao ponto com o pé de apoio parado. `begin(poseDoContato)`, `attempt(jeito, ponto, normal, pele, quadro)` (alguns ms: um por quadro, `attempts`
  jeitos; devolve quanto falta, quanto entra, o desequilíbrio e a dobra do joelho), `keep()`, `lay(pose, stand, ponto, normal, pele, quadro, peso, segue?)` a cada quadro. Região fora do alcance: quem chama tenta a próxima.
- `createPalmPush(esqueleto)`: as duas palmas nos ombros, no peito ou na barriga (`pushPlaceOf(região)`), pela frente ou pelas costas.
- `createBodySkin()`: distância até a pele de um corpo posado; `read(corpo)` antes de `distance(x, y, z)` e de novo quando ele se mexe.
- Na sala: `mannequin-kick-aim.ts` e `mannequin-shove-aim.ts` (trava no aperto, segue o corpo até o contato, conta acerto só com a pele a 3 cm). `play.fight.kick` e `play.fight.shove` mostram região e distância.

## Andar, condição, corpos no chão e aparência (T4.1f)
- **Passada** (`gait/`): `walkCadence`/`walkGait` (a passada que casa com o chão; `strideFor` com `strideFromSpeed` padrão `true`), `animateProfile` (o `animate0` do Bestiário como números: devolve só as juntas que o andar escreve), `CASCADE` + `stepCascade` + `lerpPose`, `MOVES` + `blendMoves` + `humanPose` (a mistura contínua do Elenco), `crawlPose`/`deadPose`, e as 8 poses do corpo instanciado (`INSTANCE_POSES`, `encodePoseHeight`).
- **`createConditionTimeline`**: fases ordenadas com efeitos (infecção: saudável, febre, delírio, reanimado) em horas ou num relógio acelerado (`unitsPerSecond`).
- **`kit.createCorpses()`**: corpos no chão (400, 900 s; o mais velho sai quando enche; saída por troca com o último, como o jogo).
- **Aparência**: `drawBodyVariance` (as 8 sorteios do `zSpawn`), `variantCountFor`/`variantSeed`/`variantDecay` (regra ZVAR) e `drawAppearance` (o `VR` do Bestiário v17, na mesma ordem, devolvendo o fluxo para o construtor continuar).

## Clipes de pose (`pose-clips/`)
- **`PoseClip`** são poses-chave sobre as juntas do corpo rico (`lean`, `headY`, `armR`, `legL`...). `samplePoseClip(clip, t)` amostra (o `sample` do Bestiário); `clipEventsBetween(clip, t0, t1)` devolve os eventos em `(t0, t1]`, e `impact` marca o instante em que o golpe acerta (o jogo aplica o dano ao disparar). `filterPoseChannels` separa `full`, `upper` (as pernas seguem a passada) ou `lower`.
- **`POSE_CLIPS`** traz os dois clipes da cena de agarrar e morder, portados do Bestiário: `grabbed_bitten_human` e `grab_bite_zombie`. `createPoseClipRegistry(POSE_CLIPS).register(clip)` adiciona ou troca clipes; um clipe em JSON serve (golpes incluídos).

## Ferimentos e o que o corpo ainda faz (`createWoundCapabilities`)
- Só a regra, para o jogador e para o NPC: `wound(região, gravidade)` soma, `lose(segmento)` é membro perdido (nunca volta), `treat(região, 'bandage' | 'splint')` e `step(dt)` curam, `stagger(segundos)` cambaleia. Na cabeça conta a soma dos golpes; pancada abaixo de `treatmentHolds` não desfaz o curativo.
  `woundSeverityOf({ region, cause: 'bullet' | 'cut' | 'blunt', energy, bone })` dá a gravidade (queda é `blunt`; `bone` é o `grade` do `boneStrikeOf`).
- Corpo de segmentos ou de regiões: `readBody(personagem)` depois de cada `hit` (só conta o que é novo; depois do `reset` do corpo, `reset()` aqui também).
- Ler `capabilities` (um objeto só, alterado no lugar): `walk.gait` `normal`/`limp`/`drag`/`crawl` com `side`, `severity` e `speed`; `run`; `hands[lado]` (`canHold`, `strength`, `dropCount`: mudou, larga o item agora);
  `arms[lado]` (`canRaise`, `aimShake`); `reload`; `trunk` (`bent` e a mão na ferida); `stagger`.
- Uma perna quebrada arrasta e as duas rastejam, mesmo que `state().body.crawl` do corpo de segmentos já seja verdadeiro com uma. O peito sozinho não muda nada.
- Limiares com histerese e todos os números em `data/wound-capabilities.json`; o jogo troca por `rules`. Não criar outra lista de regiões: são os `SegmentId` e as `AimRegion`.
- O andar do ferido: `skeleton.createWoundGait(esqueleto)` (`step`, `walk`, `stand`, `layTrunk`; números em `skeleton/wound-gait.json`). No manequim, `avatar.setWounds(capabilities)`; não misturar outro clipe de mancar por cima.
- As mãos do ferido: no manequim, `handsUseOf(capabilities)` (`game-characters-three`, `test-area/mannequin-hands.ts`) é a única leitura (`keeps`, `works`, `both`, `strength`, `shake`); golpe novo passa por `blowByArms` e arma que cai por `letFall`. Mão grave solta a arma; braço ferido treme a arma, nunca a câmera. Arma de duas mãos pergunta `both`.

## Queda de nocaute e luta (`skeleton/falls.ts`, `skeleton/bout.ts`)
- `fallOf(skeleton, { direction, cause: 'knockout', energy })` cai mole para o lado que o golpe empurra (`knockoutSideOf`: `KNOCKOUT_CLIPS` trás, esquerda, direita), fica `KNOCKOUT_LIE` (4 s) no chão e levanta em 3,7 a 3,8 s; `fallClipIdsOf(cause)` lista os clipes de chão para pedir fora do quadro, `fallReady(skeleton, cause)` diz se chegaram. O `get_up` da rasteira levanta em 4,0 s.
- Esbarrão (`skeleton/bump.ts`): `bumpOf(a, b)` dá a reação dos dois (quem esbarra também sente) pelo impulso inelástico na linha entre eles, massas, ângulo (raspão gira o tronco: `spin`) e base (`bumpBaseOf`); `bumpOutcomeOf` reusa o limiar do empurrão: `twist` (tranco do tronco, segue andando), `stagger` 1-3 passos (passos do `shoveRecoveryOf`) ou a queda do empurrão; `fallOf`/`staggerOf` com `cause: 'bump'`. Números escolhidos em `BUMP_RULES`. Passos fora do quadro: `steppingKeysKind`.
- Skinning (`skinning/`): `packBones` (ossos 3x4 por corpo, a linha da textura de ossos), `extendPose` (ossos auxiliares a meio caminho), `skinVertex`; `fitSkinWeights` ajusta 4 ossos e pesos por vértice às poses de treino (`stats.failed` conta os sistemas singulares); fora do quadro: `skinWeightsKind` (`characters.skin-weights`, faixa `background`). Quem usa: `mannequinGpu` do game-characters-three.
- `createBout({ seed, fighters, vitals, places?, centre? })` é a luta pura entre dois corpos até o nocaute (golpes `BOUT_MOVES`, regras escolhidas `BOUT_RULES`, os vitais por porta `BoutVitals`, normalmente o `createFightVitals` do `game-player`); `boutClipOf`, `boutPushOf`, `boutStepPlanOf` ligam a luta aos clipes do boneco.
