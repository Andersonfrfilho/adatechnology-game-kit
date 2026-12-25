# @adatechnology/game-crowd

Any crowd as a struct of arrays, pure and seeded: relevance bands, perception by sight, hearing and smell, a sliced flow field, separation, attack slots, chain alerts, doors, piles against walls, abilities as type traits, corpses, population and migration; civilians, herds and flocks; a bridge to game-infection. A literal port of the team game horde. Knows nothing about any game.

API completa: `packages/game-crowd/README.md`.

## Quando usar e quando não usar
- Use para qualquer grupo de agentes que anda, percebe e persegue: horda, população de uma cidade, civis com rotina, bichos, revoada.
- Não use para desenhar (`game-crowd-three`), para o jogador (`game-player`) nem para o contágio entre regiões (`game-infection`).
- Mundo normal primeiro: sem `target` ninguém persegue; os tipos só ganham habilidade pelos `traits`.

## Como usar
```ts
import { createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'

const crowd = createCrowd({ pack: undeadCrowdPack(), seed: 7, grid: createNavGrid(), water })
crowd.target = player
crowd.on('sound', (s) => host.audio?.play(s))
crowd.on('effect', (e) => host.effects?.play(e))
crowd.updateTrail(dt); crowd.update(dt, { nightFactor, viewYaw }); crowd.updatePopulation(dt, view, { target: 1200, migration }); crowd.updateCorpses(dt)
```

## API principal
| Função / tipo | Para que serve |
|---|---|
| `createCrowd({ pack, random, seed, capacity, grid, doors, water, numbers, bands, flow, plugins, target })` | A multidão: `spawn`, `remove`, `update`, `emitNoise`, `damage`, `kill`, `updateTrail`, `updateCorpses`, `updatePopulation`, `spawnAway`, `pileBlast`, `setHunt`, `asPlayerCrowd`, `on`, `store`, `corpses`, `doors`, `stats` |
| `CROWD_DEFAULTS` | Os números da horda com `sources` (faixas R0-R3, histerese 10, fluxo 192, vagas 6, pilha 0,48/3,7/160, corpos 400/900 s, população 1200) |
| `createNavGrid({ size, cell, border })` | A grade do jogo (0,5 m, códigos 0 livre, 1 sólido, 2 muro escalável, 3 porta aberta, 4 vidro, 5 porta fechada) |
| `createDoors(grid, { random, numbers })` | Portas: `add`, `set`, `hit` (30% de som, tábuas, 300 de vida), `plank`, `on` |
| `CrowdPack`, `CrowdType`, `CrowdTraits` | O que se sorteia: tipos, idades, roupas, segmentos, paleta; as habilidades como traços |
| `CrowdTarget` | Quem a multidão caça (`state` e `grab`, `hurt`, `knock`, `release`); o `Player` do `game-player` serve como está |
| `STATE`, `MISSING` | Os estados (0 vagando ... 12 indo ao som) e os bits das partes perdidas |
| `createCivilians(crowd, { people, buildings, hour, turnInto, waypoints, numbers })` | Civis: rotina por hora, medo (3,4 m/s com agente a 6 m), grupo que segue o líder ou o alvo, fuga por caminho, abrem portas; agentes a 10 m caçam, mordem (mordida ×1,5) e o mordido vira depois de 120 s. Eventos `bitten`, `died`, `turned`, `gone` |
| `createPedestrianFlow({ seed, count, street?, kinds?, behaviour?, numbers?, bump? })`, `WALKERS`, `STREET_KINDS` | Pedestres numa rua: destinos cruzados, olhar à frente e desviar (separação da horda), lapsos de atenção que geram esbarrões (`skeleton.bumpOf`), quem levou olha e às vezes encara; `setExternal` põe o jogador. Quem cai ou cambaleia vira fonte de esbarrão em cadeia (`skeleton.CHAIN_RULES`, opção `chain`; `bump.chain`, `stats.chains`); `behaviour.startOf` arruma fila ou aglomerado; `pressedCrowd()` é a multidão espremida (36 em pé, ombros encostados, 4,6 pessoas/m2, `separationPush` 0 e `crowdedGap` 0,15) onde a cadeia vira dominó (escolha `dense` da rua na sala). `kinds`/`behaviour` são o ponto de extensão para horda, tipos de zumbi e correria |
| `createContactLatch(numbers)`, `createImpactTracker(IMPACT_DEFAULTS)`, `facesWithin(yaw, from, to, angle)`, `PLAYER_SEES` | Peças do esbarrão compartilhadas: toque novo bate uma vez (`releaseGap`, `pairCooldown` contado do último toque), velocidade de chegada ao contato (teleporte > 0,5 m/quadro não é velocidade), quem vê o contato chegando. A rua e a sala do boneco usam as mesmas |
| `shootCrowd(crowd, shot)` com `CrowdHit.impact`, `HIT_REACTION_DEFAULTS`, `createCrowd({ hitReaction })`, `CrowdType.hitReaction` | Reação ao tiro: tranco da região no sentido do tiro (`store.flinch`, desenhado pela horda de manequins), cambaleio e queda por tiro forte ou repetido (`FALL_CAUSE.SHOT`), morto cai para o lado do tiro; nenhuma velocidade vem da bala (o tranco é exagero de leitura). Quem pode cambalear cambaleia no lugar do atordoamento `hitStun`; `hitReaction: false` volta ao antigo |
| `createHerd(crowd, { view, blocked, numbers })`, `HERD_ROLES` | Bichos: vagar e descansar 4-11 s, fugir do alvo e dos agentes, companheiro 2,2 m atrás, cacarejo, alarme do quero-quero, mugido, latido e rosnado (ruídos que a multidão ouve) |
| `createFlock({ count, mode })`, `carrionCenter` | Urubus em volta dos corpos (`carrion`) e o anel de pássaros do mapa vivo (`orbit`), pelas fórmulas das entregas |
| `bindInfection(crowd, infection, { place, typeFor, civilians, regionOf })` | Ponte com o `game-infection`: `materialize` vira agentes, a morte volta como removido, os de longe voltam com `giveBack`, a mordida de civil é `infect` |

## No motor físico
`createAgentBodies(loop, crowd)` (cápsula cinemática por agente, camada `agent`, na fase `crowd` do laço) e `createDoorBodies(loop, doors)` (folha em dobradiça que cede e chama `doors.hit`); cadáveres por `createCorpseBodies` de `game-physics` com `relocateCorpse`. O motor nunca escreve na loja: `state-hash` e golden iguais. Custo: `pnpm --filter @adatechnology/game-crowd test:cost`.

## Compõe com
`game-characters-undead` (`undeadCrowdPack()`, os 13 tipos com os números da horda), `game-characters` (o livro de corpos `createCorpseLedger`),
`game-player` (`asPlayerCrowd()` e o `noise` dos passos), `game-audio` e `game-vfx` (via `host.audio` e `host.effects`), `game-weapons` (o calibre do tiro).

## Ambiente de teste
`pnpm --filter @adatechnology/game-crowd test`: o golden `game-crowd.json` (8 cenas do código do jogo em `node:vm`: perseguição e vagas, noite e
olfato, pirâmide no muro, porta, habilidades, corpos e rastro, dano por região, calibre e roupa, população e migração, gravadas por
`pnpm --filter @adatechnology/characters-catalog-tool golden:vm`) é refeito quadro a quadro, mais testes da grade, das portas e da API.
Os goldens `game-crowd-civilians.json` (3 cenas) e `game-crowd-herd.json` refazem os civis e os bichos com a horda. A bancada
(`createCrowdTestModule`) está no `game-crowd-three` e abre em `examples/crowd-test-area`.

## Cuidados
- Os efeitos do jogo (`fxSpark`, `fxBlood`...) sorteavam do mesmo `R()`; aqui eles saem como evento e não gastam o `random` da simulação.
- `flow.clock` padrão é `performance.now`: o campo de fluxo se divide entre quadros. Para reprodutibilidade exata use `() => 0`.
- `remove(i)` move o último agente para `i` (evento `remove` com `moved`): quem guarda índices deve seguir o evento.
- Andares (`ANDARES`) e telhado (`ROOF`) do jogo ficaram de fora (pergunta 5 do desenho).
