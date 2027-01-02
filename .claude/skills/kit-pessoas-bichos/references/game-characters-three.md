# @adatechnology/game-characters-three

three.js presentation for @adatechnology/game-characters: the instanced crowd body (GPU animation, LOD, baking, variants, flying limbs) and the rich bodies (the Bestiário v17 builder, survivors with accessories and hands, the animator, wounds, eyes).

API completa: `packages/game-characters-three/README.md`.

## Quando usar e quando não usar
- Use para: horda de dezenas a milhares de corpos em poucas chamadas; membros arrancados; corpos assados por variante.
- Não use para regra de dano ou andar em números (é o `game-characters`).

## Como usar
```ts
import * as THREE from 'three'
import { buildInstancedBody, createBodyBatch, createFlyingLimbs, lodAt } from '@adatechnology/game-characters-three'

const time = { value: 0 }
const batch = createBodyBatch(THREE, buildInstancedBody(THREE, { segments: 10 }), { max: 700, time })
scene.add(batch.mesh)
batch.begin(); batch.push({ a: [x, z, yaw, fase], b: [altura, porte, passada, pose], c: [mascara, infeccao, bracos, pele], color, eye }); batch.end()
const limbs = createFlyingLimbs(THREE, { random, effects: { onSplat } })
limbs.launch({ x, z, kind: 'leg', color, blood: { color, dried, bleeds: true } })
```

## API principal
| Função | Para que serve |
|---|---|
| `buildInstancedBody(THREE, { segments, body? })` | geometria única do corpo; `body` (BodySpec) move as juntas |
| `createBodyChunk({ hipHeight? })` / `BODY_CHUNK` | o trecho de shader |
| `createBodyBatch(THREE, geometria, { max, time })` | lote instanciado: `begin`/`push`/`end` |
| `bakeBody(THREE, builders, spec, lod)` / `bakeVariants` | assa um corpo rico numa malha instanciável; variantes por tipo |
| `lodAt(distancia)` | 0, 1 ou 2 (18 m e 55 m) |
| `createFlyingLimbs(THREE, { random, effects })` | membros que voam, quicam e ficam; `onLaunch`/`onSplat` ligam o sangue |
| `mannequinGpu.createMannequinCrowd(THREE, scene, { solve, maxRows })` | o manequim anatômico em multidão com a pose na GPU: `warm(skeleton, look)` na carga da área, `add(skeleton, { hair }, capacidade)` (null enquanto assa), `set(corpo, posed, { x, z, yaw })` a cada quadro, `commit(câmera)` (nível de detalhe por distância: cheio até 8 m, depois 20 e 50 m, com faixa de 10 %; sem câmera tudo cheio; só os `fullBudget` (20) mais perto em movimento ficam cheios; `setStill(corpo)` desenha um nível abaixo), `remove(corpo)` (o último do lote ocupa a linha); uma chamada de desenho por tipo de corpo, superfície (2) e nível com corpos; sobe à GPU só as linhas de ossos escritas entre as desenhadas (`uploadedBytes`), um lote a mais a cada `maxRows` corpos; sem WebGL2 `supported` vira false e a rua desenha rico |
| `mannequinGpu.startBake` / `bakeMannequin` / `createSkinnedBatch` | assa o manequim rico em fatias fora do quadro (o ajuste dos pesos vai ao worker: `skinning.skinWeightsKind` do game-characters) numa malha com 4 ossos por vértice, mais 3 níveis de detalhe (`MANNEQUIN_LEVELS`: ~5 mil, ~1,5 mil e ~500 triângulos, os mesmos vértices e pesos); lote com textura de ossos e uma malha por nível |

## Som (`audio/*`)
`createCharacterSound(sink, { style?, voices?, body? })` (o `sink` é o `host.audio`; registra o banco no motor): `voice(tipo, 'idle' | 'alert' | 'special', posição)`, `body(evento, posição)` (ferimento = `flesh`/`flesh_head`, corte = `sever`, estouro e divisão = `gore`), `player('grab' | 'bite' | 'hurt')`, `update(dt)` (a sequência do Gritador: inspira, 1,5 s depois grita).
`CHARACTER_SOUND_BANK` tem as 16 receitas, todas com o traço igual ao do código do time (`tests/audio.test.ts` contra `tools/golden/fixtures/audio`): do jogo `scream_hoarse`, `groan`, `runner_groan`; da Cena `groan_walker`, `groan_runner`, `groan_brute`, `scream`, `inhale`, `leap`, `grab`, `bite`, `hurt`, `flesh`, `flesh_head`, `sever`, `gore`.
`UNDEAD_VOICES` (`voices.json`) diz quem fala o quê nos 13 tipos: `origin` `team` (a página tem som para o tipo: Lento, Corredor, Brutamonte, Gritador, Saltador), `rule` (a regra da Cena aplicada: Brutamonte, velocidade de perseguição acima de 3,4 é corredor, o resto é lento) ou `extra` (som da página mais perto do texto de voz do `types.json`: Farejador inspira, Devorador morde; escolha do kit). Os gemidos estão no grupo `undead_voice` do motor (cinco ao mesmo tempo, um a cada 0,25 s, a menos de 40 m). `createWounds({ sound })` toca o ferimento onde o segmento estava.

## Ambiente de teste
`createCharactersTestModule({ packs, undeadTypes, professions, createUndead, fluids?, film?, bloodOf?, sound? })` (`examples/characters-test-area`, `?area=characters`, global `CharactersArea`): os 13 tipos e as profissões como `DestructibleImpl` que a sala atinge, fileira de tiro com 5, multidão instanciada.
Antes de carregar, `registerBodyMaterial(room.world)` põe o material `flesh` no mundo. Bancada: decomposição, faixa de idade, modelo de penetração, regra de morte, detalhe, momento, pose, cascata, golpe, proteção; ações: disparar o golpe, curar, matar, morder (acelerado), pôr 100 ou 1000 na multidão; camadas: cápsulas, juntas, sangramento, só olhos, vetores de velocidade; 11 cenários.

## Corpo do jogador
- `createPlayerAvatar(THREE, options?)` é o corpo do jogador do jogo da equipe (humano do Bestiário, `presets/player-avatar.json`). `update(dt, { speed, crouch, down, armed, pitch, hip })` anda com a velocidade do chão, agacha, derruba (caído) e arma o braço de mira (`(pitch + 1) / 3`).
- `hand('R' | 'L')` devolve o soquete da mão (a arma vai na R, em -x). `play(clip, { onEvent })` sobrepõe um `PoseClip` (`channels: 'upper'` deixa as pernas para a passada) e dispara `impact` e `phase` uma vez; `stop()` volta.
- Olho e vista: `eye(out?)` devolve o ponto dos olhos do corpo (soquete filho da cabeça em (0, 1,815, 0,16) mais `eyeOffset`, padrão `[0, -0,068, 0]`, cerca de 1,70 m em pé), lido no fim de `update()` antes do `reach()` e guardado no referencial do corpo. `eyeBob` (padrão 0,5) é quanto do balanço do andar chega ao olho (0 nada, 1 tudo; a pose do corpo não muda). `setView('first' | 'third', camera)`: em 'first' cabeça e pescoço não são desenhados só para aquela câmera (hooks `onBeforeRender`/`onAfterRender` zeram `colorWrite` e `depthWrite`; sombra e espelho seguem vendo a cabeça).
- Alcance visto dos próprios olhos: `reach(targets, view?)` aceita, a cada chamada, `view: { camera, reachBend?, keepOutside? }`. `reachBend` (padrão `[1,35, 0,95]` rad, direita e esquerda, os números dos braços da 1ª pessoa) é a dobra interna mínima do cotovelo: peito, escápula e esticada só vão até onde o cotovelo ainda a mantém, e a mão para antes em vez de o braço travar. `keepOutside: { contact, margin?, nearest? }` leva a mão, na direção do `forward` da câmera, até a superfície menos o alcance da mão e `margin` (0,005 m), nunca a menos de `nearest` (0,12 m) do olho. Sem `view` nada muda; `elbowView` não existe no corpo. O cotovelo do braço de apoio aponta para baixo e quase sem sair do corpo (`ARM_REACH.elbowPoleSupport`, o `elbowPoleLeft` dos braços da 1ª pessoa): o antebraço encontra o guarda-mão a 47 a 51° do eixo da mira (limite do e2e: 55°), em pé, andando e mirando para cima ou para baixo.
- `toRoomAvatar(player)` adapta o corpo para `room.setAvatar`, e `createAvatarTestModule({ avatar, camera, state })` é a área `avatar_area` (`AVATAR_AREA_ID`) no `game-test-room`: 1ª/3ª pessoa, agachar, cair, armar e os clipes registrados.

## Notas
- O lado é decidido pelo sinal de x (osso 2/4/7/9 em x negativo), qualquer que seja o nome no spec.
- O `buildInstancedBody` com `GUIDE` é um desvio assumido (P1): as juntas seguem o spec, os tamanhos das peças seguem as distâncias entre juntas.
- Geometria: os construtores desenham com `shapeGeometries(host)` do `game-shapes-three` (os mesmos bytes do three); `tests/exact-golden.test.ts` guarda cada bit das pessoas, acessórios, corpos do Bestiário, bakes e corpo instanciado.
- Rua de pedestres (esbarrões): bancada "Rua: pedestres" 10/30/60 no modo jogar (`mannequin-street.ts`, `__mannequin.street`): fluxo do `game-crowd`, tranco/cambaleio/queda do `bump` e o olhar; `play.pushPlayer` empurra o jogador. Prints e tabela 10/30/60: `examples/characters-test-area/esbarroes.mjs`, `docs/desempenho-pedestres-esbarroes.md`.
- Modo jogar do boneco: todo golpe conta nos vitais (`createFightVitals`) do jogador e dos NPCs; nocaute derruba o corpo para o lado do golpe (NPC e jogador, em terceira pessoa por `MannequinAvatar.setDown`; em primeira, `MannequinPlayerSlot.knocked` → `TestRoom.knockOutPlayer`). O jogador no chão ou se levantando também leva golpe e empurrão, pelas mesmas regras do NPC (`fellAgainOf`, `isNearlyUp`; `createPlayerFloor` deita a reação sobre o clipe): baixo volta ao chão, quase de pé fica em pé (`MannequinPlayerSlot.stood` → `TestRoom.standPlayer`) e reage; uma recaída por queda, depois ninguém o ataca até ele estar de pé. Shift+L ou o botão `PLAY_BOUT` põe dois bonecos para lutar até o nocaute (`createMannequinBout`), com as barras na tela (`createVitalsHud`). Prints: `examples/characters-test-area/nocaute.mjs`.
