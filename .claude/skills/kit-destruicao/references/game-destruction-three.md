# @adatechnology/game-destruction-three

three.js renderer for @adatechnology/game-destruction: dents, holes, char, heat glow, melting, fragments, loose pieces and pooled particles (fire, smoke, sparks, dust, shards, splinters).

API completa: `packages/game-destruction-three/README.md`.

## Quando usar e quando não usar
- Use quando o jogo tem three.js e objetos registrados em um `DestructionWorld`.
- Não use para a regra de dano (é o `game-destruction`), nem para outra engine (escreva um adaptador próprio sobre os eventos).
- Nada é alterado no lugar: geometria e material são clonados na primeira mudança visual; `restore` e `clear` devolvem os originais.

## Como usar
```ts
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer, specFromObject3D } from '@adatechnology/game-destruction-three'

const scene = new THREE.Scene()
const world = createDestruction({ seed: 7 })
const renderer = createDestructionRenderer(THREE, {
  scene,
  world,
  quality: 'medium',
  onPiece: (piece) => grabbable.push(piece),
  onSound: (key, point, volume) => audio.play(key, point, volume), // ou createDestructionSound(engine).onSound, que traduz as chaves para as receitas do game-audio
})

scene.add(chairModel)
const { spec, parts } = specFromObject3D(THREE, chairModel, { name: 'chair', anchorBelow: 0.01 })
const id = world.add(spec, { position: [2, 0, -3] })
renderer.bind(id, chairModel, { parts })

world.shoot([0, 1.5, 0], [0, 0, -1], 2500, 9)

function frame(dt: number) {
  world.update(dt)
  renderer.update(dt) // sempre depois de world.update
}
```
Malha fundida (prédio assado): ligue cada peça por faixa de vértices, `{ mesh, range: [v0, v1] }` (fim exclusivo); faixa inválida lança em `bind`.

## API principal
| Função / tipo | Para que serve |
|---|---|
| `createDestructionRenderer(THREE, options)` | cria o `DestructionRenderer` (`scene`, `world`, `quality`, `maxFragments`, `maxParticles`, `groundAt`, `terrainAt`, `autoSplit`, `onPiece`, `onSound`, `vfx`, `camera`, `pointScale`) |
| `renderer.bind / unbind` | liga um objeto do mundo à raiz three.js (`parts`, `syncTransform`) |
| `renderer.makePiece / pieces / piece / impulse` | peça física arremessável e empurrões |
| `renderer.update(dt)` | integra fragmentos, peças e partículas |
| `renderer.emit(kind, point, normal, count, speed?)` | partículas diretas (clarão de boca, espuma, faíscas de ferramenta) |
| `renderer.explode(point, energy, radius, options?)` | desenha uma explosão sem peça que explode (granada, foguete): o efeito (`options.effect`, senão `generic` na escala do raio) do mundo de efeitos, som e empurrão nas peças; `visual: false` deixa só empurrão e som |
| `renderer.restore / clear / stats / rebarCount / dispose` | restaurar um objeto, limpar tudo, contagens (`rebarCount`: vergalhões à mostra), soltar recursos |
| `specFromObject3D(THREE, root, options?)` | gera `{ spec, parts }`: uma peça por malha, material pelo nome, juntas inferidas |
| `heatColor(temperatureC)` | cor `0xRRGGBB` do brilho: 0 abaixo de ~450 °C, vermelho ~500, laranja ~800, branco de 1400 |

`specFromObject3D` lê `userData.destructionMaterial`, `destructionPart`, `destructionIgnore`, `destructionTags` e `hollow`.

## Trabalho da explosão em orçamento de quadro (`workBudget`, opcional)
Sem a opção, o corte dos grupos soltos e os fragmentos param pelo relógio (`eventBudgetMs` ou o prazo do orçamento compartilhado), como antes. Com `workBudget: {}` param por **unidades de trabalho** (`WorkBudget` do `game-physics`, T3.8aa): os eventos aplicam no próprio quadro (clarão, poeira, trincas) e custam `perEvent`; cada grupo solto entra numa fila de dados, por distância ao `focus` (lida quando soltou) e depois pela menor id de parte, custando pelo tamanho do trabalho (`splitWorkUnits`, como se nenhuma caixa estivesse ajustada antes). Até a vez dele o grupo fica no objeto, desenhado e sólido; nenhum espera mais que `maxWaitFrames` (30). Nenhum relógio é lido: mesma sessão, mesmos cortes nos mesmos quadros em toda máquina da mesma `tier`. Opções: `budgetMs` 4, `unitsPerMs` 100, `tier` 1, `maxWaitFrames` 30, `costs` (`WORK_UNIT_DEFAULTS`). Na sala: `debris.workBudget` e `?workBudget=4`.

## Detritos de explosão (`blastDebris`, opcional)
Sem a opção, o blast empurra, acorda e solta tudo no próprio quadro. Com `blastDebris: {}`: **todo número é opção** (renderer: `RendererOptions.blastDebris`; por explosão: `ExplodeOptions.debris`, que vence, no que é de uma explosão só: `maxWakeDelay`, `minPhysicsPieces`, `maxPhysicsPieces`, `physicsCostTargetMs`, `chipSize`; padrões em `BLAST_DEBRIS_DEFAULTS`, medidos na máquina "Intel Core Ultra 9 275HX", evidence T3.6d). Nada adapta por GPU, só pelo custo medido (`PhysicsFrame.stepMs` ÷ corpos acordados). **Determinismo (C8):** o custo medido depende da máquina; `RendererOptions.debrisCost` escolhe a fonte: `{ source: 'measured', record? }` (padrão, grava as amostras), `{ source: 'fixed' }` (lotes e contagens só pelos números configurados, igual em toda máquina: testes, replays, lockstep) ou `{ source: 'replay', samples }` (toca as amostras gravadas).
- `wakeCostTargetMs` (4): fila de despertar em lotes, mais perto do jogador (`focus`) primeiro, dimensionada pelo custo agregado dos quadros anteriores; `maxWakeDelay` (0,08 s), `maxQueuedWakes` (2048), `minWakesPerFrame` (8).
- `minPhysicsPieces`/`maxPhysicsPieces` (24/300), `physicsCostTargetMs` (5), `wakeCostPerBodyMs` (0,02), `physicsCostPerBodyMs` (0,0022): quantas peças do blast entram na física (250 na máquina medida), as grandes e as mais perto do jogador primeiro. `chipSize` (0,15 m): abaixo disso é lasca e vai depois das grandes; a peça que fica de fora continua parada e o blast joga lascas visuais (`vfx`) ali.
- `maxLivePieces` (600) e `far` (`distance` 40 m, `age` 30 s, `action` `'sleep'`|`'fade'`, `fadeSeconds` 0,5): distantes e velhas dormem ou somem; `onDebrisFaded(id, root)` devolve a geometria ao jogo. Desenho mesclado de entulho parado é `settledBatches`.
- `velocityIterations` é opção do mundo (`WorldDesc`), padrão 32 no `KIT_WORLD`.

## Compõe com
- `game-destruction` (dependência): fonte de todos os eventos.
- `game-fluids-three`: vazamento e poça são do fluido; o evento `leak` aqui só desenha o fio de gotas da peça.
- `game-weapons-three`: usa o mundo de destruição nos alvos da área de armas.
- Sons: não toca nada; entrega chaves (`impact_metal`, `shatter_glass`, `explode`...) em `onSound`, que o jogo liga ao `game-audio`.
- Som por material × golpe: impacto, quebra e ricochete mandam também `detail.keys` (`impact_<material>_<golpe>` → `impact_<material>` → `impact_<família>_<golpe>` → `impact_<família>`; `break_*`, `ricochet_*`). O golpe vem de `event.blow` (o `DamageType` do `hit`/`shoot`), a família de `impactFamily`. Som novo de material entra como regra em `IMPACT_SOUND_KEYS` (ou `keys` do jogo), nunca mexendo no `impactKey`.

## Ambiente de teste
`examples/test-room` carrega este renderizador na sala de testes (um HTML só, `node build.mjs`); a área de destruição abre com `?area=`. Não há
`examples/` próprio do pacote.

## Cuidados
- `three` é peer (`^0.160.0`) usado só por tipos: **você passa o seu `THREE`** em `createDestructionRenderer`.
- Chame `renderer.update` depois de `world.update`, uma vez por quadro.
- Em `low`, orçamentos de partículas e fragmentos caem à metade e dentes em malhas com mais de 20 mil vértices são pulados.
- Fragmentos em voo desenham instanciados (`FragmentInstances`): um `InstancedMesh` `fragment-instances` por geometria e material compartilhados, uma chamada e uma de sombra no lugar de uma por fragmento. A malha de cada fragmento continua na cena (nome `fragment`, origem, transformação) na camada 29 (`INSTANCED_FRAGMENT_LAYER`) enquanto a instância a desenha; vidro e fragmento com furo desenham sozinhos; em repouso volta a desenhar sozinho e entra nos lotes assentados. Fragmento parado no chão do terreno não lança raio para baixo (`surfaceAt`).
- Derretimento supõe malhas em pé (escala o Y da própria malha).
- Explosão e fogo de peça queimando vêm do mundo de efeitos (`game-vfx`): passe o `vfx` que o jogo compartilha (e passe o `update` dele uma vez por quadro, pelo `VfxRenderer`); sem `vfx` o renderizador cria o próprio mundo e a própria camada three e os atualiza em `update`. A luz da explosão é do mundo de efeitos (a opção `explosionLight` saiu).
- Detritos, faíscas, gotas e vazamentos ainda usam o pool de pontos do pacote (`particles.ts`): ele sai quando o `game-vfx` ganhar o pool de sprites compartilhado (T5.2a).
- `pointScale` (padrão 700) deve acompanhar a altura do viewport, senão fumaça e fogo ficam com tamanho errado.
- Queda dura de peça (acima de 3 m/s) chama `world.hit` do tipo `blunt` com `source: 'fall'`.
- `world.explode` **não emite evento** (só uma peça com `explodes` emite `explode`): quem detona granada ou foguete chama `renderer.explode` junto, senão só aparecem os detritos e o fogo, o clarão e a fumaça ficam de fora.
- Solo (`settle`): os filhos do nó raiz vão para um grupo `destruction-soil` com o recalque e a inclinação (`ObjectState.soil.offset`); o nó raiz fica com a pose do host. Não reposicione os filhos do nó raiz por fora depois disso.
- Global de navegador `GameDestructionThree` já inclui o núcleo; só falta carregar o three.js.

## O que vem pela migração (spec 001)
- A explosão do Laboratório (E1) e o fogo de peça já vêm do `game-vfx` (T5.1f), com teto de 6 explosões a cada 4 s por área e menos detalhe de longe. Falta trocar os detritos pelo pool de sprites e apagar `particles.ts`.
- Juntar as duas versões da Sala de destruição, mantendo o que cada uma tem a mais (V8).
- Concreto armado e tijolo (T2.3b): `spall` vira remendo da cor do núcleo, `stage` 2 solta os fragmentos do tamanho da peça (furos em `marks` vão junto), `expose` desenha o vergalhão em cilindros instanciados. **Falta para a T2.4c**: abrir a abertura na malha da parede (colapsar a faixa de vértices por peça do `bind`, cortar o buraco nas duas faces), fiadas de tijolo instanciadas no LOD0 e a normal exata do remendo de lasca (hoje o eixo fino da caixa do mundo).

## Golpes do motor e broad phase
`contactHits: true` no renderizador: o golpe do motor numa parte fixa desenhada vira `hitPart` blunt com a energia ≈ impulso × velocidade / 2 e a direção em que o outro corpo ia (`engine-impacts.ts`; só partes fixas, no máximo 32 por quadro). `rayBroadPhase: true`: os corpos fixos como broad phase dos raios do mundo (`engine-rays.ts`). Os dois desligados por padrão.

## Móvel que perde um pé (spec 023)
`loosenIfFootless` pergunta ao mundo como a estrutura cede (`world.assemblyFlex`, com o que está em cima como carga): a peça vira corpo com o centro de massa deslocado (`PieceBody.massShift`, que o adaptador aplica com `setMassProperties`) e o giro da energia solta (`PieceSystem.ruleTurn`, regra `frameRelease`). Não há empurrão: mesa longa ou com peso do lado do vão tomba, mesa curta ou com contrapeso fica. Sem dados elásticos vale a regra antiga (`STAND_LEAN`, `EDGE_NUDGE`). Corpo devagar que ganha velocidade a cada passo por 0,25 s (`gaining`) está começando a cair e não dorme. O móvel que fica em pé é desenhado cedido: `settleFrame` passa a flecha de cada parte (`AssemblyFlex.settlement`) ao `SettlementView`, o mesmo desenho do recalque de solo; a colisão não cede.
