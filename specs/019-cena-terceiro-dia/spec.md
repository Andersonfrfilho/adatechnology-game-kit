# Spec 019 — Cena de referência do kit: terceiro dia, rua residencial

> Estado: **rascunho, nada decidido pelo dono.** A ficção (§4) é proposta do assistente; os sistemas, as réguas e os critérios (§5 a §9) não
> dependem dela. Decisões abertas na §11, cada uma com opções e recomendação.
>
> **Número:** o pedido era "spec 011". A spec 011 já existe na branch `spec/011-cena-de-referencia` (não mergeada, 8 commits, decisões do dono
> de 2026-11-18, T1.6a já implementada): cena 1 num recorte de 400 × 250 m com centro, rio e ponte, host `createKitWorld`, exemplo
> `examples/reference-district`. Os números 012 a 018 também estão tomados. Esta spec usa o 019 para não sobrescrever a 011. Como as duas se
> encaixam é a decisão **D0**, a primeira da §11.

## 1. Para que serve

Hoje toda medição do kit é a sala de teste com uma casa e uma explosão (`tools/gpu/room-explosion.mjs`, `examples/test-room/perf.mjs`;
[`docs/desempenho-explosoes.md`](../../docs/desempenho-explosoes.md)). Nenhuma mede o que um jogo faz: vários sistemas ligados ao mesmo tempo,
por minutos, com o jogador se mexendo.

Esta cena serve a duas coisas:

1. **Teste de aceite do kit.** Se a cena roda inteira, montada só pela API pública dos pacotes, o kit está pronto para o jogo começar.
2. **Lugar onde se decide a ordem do trabalho de desempenho.** Cada trecho da cena tem número gravado. O próximo trabalho de desempenho é o que
   a cena mostra como pior, não o que a sala mostra.

## 2. Escopo

- Uma cena de exemplo em `examples/` (nome na D0), genérica e reaproveitável, que compõe os SDKs.
- Um **diretor**: entrada roteirizada que toca os trechos (§5) em ordem, com semente, passo fixo e marcadores de trecho, para cada rodada sair
  igual.
- A **régua da cena**: medição por trecho, fora do CI (§9 do `CLAUDE.md`), na rodada diária.
- A lista honesta do que falta no SDK (§7), com o pacote dono de cada lacuna.

## 3. Fora do escopo

- O jogo. Nenhum nome de lugar, personagem, mapa, arte ou história de obra existente. Nada de ficção dentro de `packages/`.
- Conteúdo de um jogo só: fica no repositório do jogo (regra 2, [`02-motor-generico.md`](../regras/02-motor-generico.md)).
- Recurso novo de motor que não esteja na lista de lacunas da §7. Cada lacuna tem uma linha aqui; o desenho dela é task 🧠 no pacote dono.
- Crescer `packages/game-test-room/src/room.ts` (5.621 linhas em 2026-11-21; regra 15 diz que só diminui). A cena não importa `game-test-room`.
- A abertura do jogo (dias 0 a 2). Só contexto, na §4.1.

## 4. A cena (proposta; o dono pode trocar a ficção inteira)

### 4.1 Por que o terceiro dia

O surto começa **aos poucos**. O dia 0 é um mundo comum: é a regra "mundo normal primeiro" do motor e a estrutura clássica do gênero, que
demora a mostrar o perigo. Os dias 1 e 2 vão do boato aos primeiros casos. A cena fica no **dia 3** porque é o momento em que tudo está ligado
ao mesmo tempo: casas abertas e barricadas, luz caindo, carros largados, infectados na rua, vizinhos ainda vivos. É a carga que o kit precisa
aguentar. O dia 0 da mesma rua, sem infectados, serve de base de comparação (D2).

### 4.2 Lugar, hora, clima, elenco

- **Lugar:** um trecho de rua residencial brasileira, de mão dupla, com calçada e postes. Casas de alvenaria confinada com muro e portão, como o
  kit monta. Na esquina, uma farmácia pequena e um mercado.
- **Hora e clima:** fim de tarde nublado; a chuva chega durante a cena e aumenta.
- **Estado:** luz da rua e das casas falhando; algumas casas barricadas, outras abertas; carros estacionados, um batido com o alarme tocando.
- **Elenco:** o jogador; um punhado de infectados vagando, cada um visivelmente diferente; uma horda que vem da esquina; alguns vizinhos vivos
  atrás de portas; um cachorro.

### 4.3 Tabela: coisa → pacote dono → o que existe → estado

Levantado em 2026-11-21 na `main` (`a8f8c6798`), só por leitura. "Existe" sempre com caminho. Caminhos relativos à raiz do repositório.

| Coisa | Pacote dono | O que existe (caminho) | Estado |
|---|---|---|---|
| Casa de alvenaria confinada a partir de planta | `game-floorplan`, `-residential`, `-structure` | `createFloorplan` (`packages/game-floorplan/src/index.ts`); modelos `single_storey_a`, `townhouse`, `budget_slab_house` (`packages/game-floorplan-residential/src/index.ts`); `buildStructure`, `validateStructure` (`packages/game-floorplan-structure/src/index.ts`) | existe |
| Muro e portão do lote | `game-floorplan-three` | `perimeter()` (`src/lot/perimeter.ts`), `gatesInteractive()` (`src/lot/gates.ts`), ligados em `src/build/build.ts:134` | existe |
| Várias casas de planta ao longo de uma rua | `game-urban` + `game-floorplan-three` | `composeSuburb`/`composeWorkingClass` (`packages/game-urban/src/neighbourhoods/composers.ts`) põem casas-silhueta (`houses.ts`), não plantas | **lacuna G3** |
| Farmácia e mercado | `game-floorplan-commercial` | `pharmacy`, `market` (`src/templates/pharmacy.ts`, `market.ts`) | existe |
| Porta de loja trancada (vidro ou de enrolar) | `game-floorplan-three` | só porta de aço seccional (`src/house/doors.ts:51`), trancada no estado `fortified` | **parcial, G4** |
| Rua, calçada, postes, fios | `game-urban`, `-three` | `drawRoad`, `drawWalk`, `DEFAULT_POLES`, `drawWires` (`packages/game-urban/src/streets.ts`, `poles.ts`); `createUrbanThree` (`packages/game-urban-three/src/draw.ts`) | existe |
| Casas barricadas e abandonadas | `game-floorplan-post-apocalyptic` | `fortifiedState`, `abandonedState` (`src/state.ts`); tábuas em `game-floorplan-three/src/house/doors.ts:88` | existe (estado por casa) |
| Móveis, gavetas, geladeira, porta, janela com vidro | `game-interactables-household`, `game-floorplan-interactables` | `createHousehold` (`packages/game-interactables-household/src/create.ts`); `CONTENT_MAP` (`packages/game-floorplan-interactables/src/index.ts`); porta `locked` (`game-floorplan-three/src/house/doors.ts:46`) | existe |
| Rede elétrica com falha intermitente | `game-interactables` | `setGrid`, `toggle_breaker` (`src/world.ts:141`, `:515`); só liga/desliga | **parcial, G5** |
| Botijão na área de serviço | `game-floorplan-structure`, `game-weapons` | `planGas`, `CYLINDER_TYPE` (`src/utilities/gas.ts`); explosivo `propane_p13` (`packages/game-weapons/src/data/explosives.json`) | existe |
| Itens, achados, inventário | `game-items`, `game-items-goods` | `createInventory`, `placeFinds` (`packages/game-items/src/index.ts`); `createGoodsFindsProvider` (`packages/game-items-goods/src/index.ts`) | existe |
| Rádio/TV com chiado | `game-audio`, `game-interactables-three` | som `radio_static` (`packages/game-audio/src/library/index.ts`); a TV só desenha ruído (`packages/game-interactables-three/src/screen.ts`) | **parcial, G6** |
| Oclusão de som por parede e vidro | `game-audio` | `createOcclusionTracker`, `TRANSMISSION_LOSS` (`src/occlusion-tracker.ts`, `occlusion.ts`) | existe (a ligação com o mundo está em `game-test-room`; a 011 a tira de lá) |
| Mixagem e teto de vozes | `game-audio` | `createVoiceManager`, `DEFAULT_MIX` (`src/voices.ts`, `mix.ts`) | existe |
| Nublado, chuva que aumenta, neblina, molhado | `game-weather`, `-three` | `createWeather`, estados `overcast` → `light_rain` → `heavy_rain` (`src/data/states.json`), `createWetness`; `createRainCurtain`, `createFog`, `createSky` (`packages/game-weather-three/src/index.ts`) | existe (forçar a sequência em vez da cadeia de Markov: não conferido) |
| Chuva escorrendo no vidro da janela | `game-weather-three` | nada; só embaçado do para-brisa (`packages/game-vehicles-driving/src/windshield-fog.ts`) | **lacuna G7** |
| Visual nublado (preset de luz e cor) | `game-render-three`, `game-graphics` | só presets de qualidade (`packages/game-graphics/src/settings.ts`) | **lacuna G8** |
| Plantas da calçada e quintal | `game-vegetation` | `scatter`, `buildLot` (`packages/game-vegetation/src/index.ts`); contexto `sidewalk_tree` (`packages/game-urban/src/neighbourhoods/providers.ts`) | existe |
| Carros estacionados | `game-vehicles-fleet`, `game-kit-defaults` | `installFleet` (69 modelos); `PARKED_VEHICLE_IDS` (`packages/game-kit-defaults/src/urban.ts`) | existe |
| Carro batido | `game-vehicles`, `-fleet` | `kit.build(key, 'damaged', { scenario: 'front_crash' })` (`packages/game-vehicles/src/kit.ts:245`, `packages/game-vehicles-fleet/src/scenarios.ts`) | existe |
| Alarme do carro que dispara e atrai | `game-vehicles-driving`, `game-audio`, `game-crowd` | som `car_alarm` (`packages/game-audio/src/library/cabin.ts:34`); `AlarmState` só do motorista (`packages/game-vehicles-driving/src/controls.ts:105`); `emitNoise` existe na multidão | **parcial, G9** |
| Luz de casa e de rua | `game-render-three`, `game-urban` | `createLightBudget` (`packages/game-render-three/src/lights/budget.ts`); `BudgetedLamp` (`packages/game-urban/src/budget.ts`) | existe |
| Terreno | `game-terrain`, `-three` | `createTerrain` (`packages/game-terrain/src/terrain.ts`) | existe |
| Câmera de 1ª e 3ª pessoa | `game-camera` | `create` com `setMode`/`cycle` (`packages/game-camera/src/camera.ts`) | existe |
| Corpo do jogador trocando entre 1ª e 3ª pessoa | jogo / `game-player` | o README da câmera diz que esconder o corpo é do jogo | **parcial, G17** |
| Fôlego e feridas do jogador | `game-player` | `createPlayer` (`packages/game-player/src/player.ts`) | existe |
| Ação do jogador (tiro, golpe, arremesso, pegar, segurar) | ainda sem dono no SDK | mora em `room.ts` e arquivos irmãos (3.000 a 4.000 linhas; `design-host.md` §6 da 011, na branch dela) | **lacuna G2** |
| Vizinhos vivos | `game-crowd`, `game-characters-people` | `createCivilians` (`packages/game-crowd/src/behaviours/civilians.ts`); `PROFESSIONS` (`packages/game-characters-people/src/index.ts`) | existe ("atrás da porta" não: G18) |
| Infectados variados por semente | `game-characters-undead`, `game-characters` | `createUndead`, `undeadCrowdPack` (`packages/game-characters-undead/src/kit.ts`, `crowd.ts`); `drawBodyVariance` (`packages/game-characters/src/appearance/variance.ts`); ~6 eixos (tipo 13, idade 4, roupa 4, corpo, decomposição 0–3, membro faltando) | existe |
| Horda que ouve barulho | `game-crowd`, `-three` | `createCrowd` com `emitNoise` e ida ao som (`packages/game-crowd/src/crowd.ts`); instâncias e LOD 18/55 m, corte a 200 m (`packages/game-crowd-three/src/renderer.ts`) | existe |
| Infecção por mordida | `game-infection`, `game-crowd` | `bindInfection` (`packages/game-crowd/src/behaviours/infection.ts`); `create` (`packages/game-infection/src/infection.ts`) | existe |
| Golpe para arrombar porta e vidro | `game-weapons`, `game-destruction`, `game-floorplan-three` | armas brancas (`packages/game-weapons/src/data/melee-weapons.json`); `hit` (`packages/game-destruction/src/world.ts`); `installDestructionBreach` (`packages/game-floorplan-three/src/destruction/breach.ts`) | existe (o disparo pelo jogador é G2) |
| Arma de fogo e balística | `game-weapons`, `game-contracts` | `createArsenal` (`packages/game-weapons/src/arsenal.ts`); `shotToHit` (`packages/game-contracts/src/weapons.ts`) | existe |
| Granada tipo M67 e explosivo improvisado | `game-weapons` | `m67`, `pipe_bomb`, `molotov` (`src/data/explosives.json`); `createExplosiveBody`, `blastEffect` (`src/explosive-body.ts`, `explosive-effect.ts`) | existe |
| Parede destruída, vidro, destroços | `game-destruction` | `fragmentHits`, `explosivePart` (`packages/game-destruction/src/chain.ts`) | existe |
| Dano do carro por zona | `game-vehicles` | `installZoneApply`, `installGlassDamage` (`src/zone-apply.ts`, `glass-damage.ts`) | existe |
| Explosão, fogo, fumaça | `game-vfx` | `createVfx`, receitas `CAR_EXPLOSION`, `FUEL_LEAK`, `BUILDING_FIRE` (`packages/game-vfx/src/world.ts`, `effects/catalog.ts`) | existe |
| Fogo que se espalha até botijão e carro | `game-destruction` | `fireSpread` 0,6 m e `fireNear` 1,5 m (`src/world.ts:637`), só entre peças registradas na destruição; explosão em cadeia `explodes.chain` | **parcial, G10** |
| Explosão secundária (botijão, tanque) | `game-weapons` | `propane_p13`, `car_fuel_tank`, `fuel_barrel` (`src/data/explosives.json`) | existe |
| Chuva apagando ou abafando o fogo | `game-weather`, `game-vfx` | só pontes de clima para filme e efeito (`createWeatherBridges`) | **lacuna G11** |
| Fumaça que tira a visão | `game-vfx`, `game-crowd` | só o efeito visual | **lacuna G12** |
| Poça de combustível que queima | `game-fluids` | líquido `flammable` (`packages/game-fluids/src/types.ts:33`); sem fogo de poça | **parcial, G13** |
| Ligar carro estacionado e dirigir | `game-vehicles-driving` | `createVehicleControls` (`ignition`, `hotwire`; `src/controls.ts`); `createArcadeDriver` (`src/arcade.ts`); `createSemiSimDriver` (`src/semi/driver.ts`) | existe |
| Câmera de veículo | `game-camera` | `createVehicleCamera` (`packages/game-camera/src/vehicle.ts`) | existe |
| Atropelar infectados, bater em destroço | `game-vehicles-driving`, `game-physics` | `runOver` só dá o resultado (`src/run-over.ts`); boneco de pano só como descritor (`packages/game-physics/src/contract.ts:149`); destroço é o `blocked` do host | **parcial, G14** |
| Carregar o que vem à frente | `game-workers`, `game-contracts` | categoria `world.region` só declarada (`packages/game-contracts/src/workers.ts`) | **lacuna G15** |
| Cachorro latindo que a horda ouve | `game-crowd` | `createHerd` com latido (`src/behaviours/herd.ts`) | existe |
| Host do mundo | `game-kit-defaults` | nenhum `createKitWorld` na `main`; desenho e T1.6a na branch da 011 | **lacuna G1** |
| Diretor: roteiro de entrada, semente, repetição | `game-devtools`, `game-runtime` | `createScenarioRunner` só aplica e confere (`packages/game-devtools/src/scenarios.ts`); passo fixo `createScheduler` (`packages/game-runtime/src/scheduler.ts`) | **lacuna G16** |
| Memória e alocação na régua | `tools/gpu` | `perf.mjs` e `room-explosion.mjs` não medem heap nem taxa de alocação; `leak.mjs` mede heap por ciclo | **lacuna G19** |

## 5. Os trechos (~3 min)

Cada trecho tem um id sem ficção. O diretor marca início e fim de cada um na régua. A câmera indicada é a da rodada principal; a regra 5 pede a
outra também (§6).

| # | id | O que acontece | Câmera | Sistemas exercitados |
|---|---|---|---|---|
| 1 | `interior` | Dentro de casa, quieto, a chuva começa, chiado de rádio/TV, olhar pela janela | 1ª | interior, móveis, itens, luz de casa, clima pelo vidro (G7), oclusão de som, rádio (G6) |
| 2 | `loot` | Cozinha e um quarto: gavetas, geladeira, botijão na área de serviço; a luz pisca | 1ª | interactables, itens e inventário, redes da casa (G5), ação do jogador (G2) |
| 3 | `street` | Sai pelo portão; poucos infectados vagando, cada um diferente | 3ª | portão, personagens, variedade por semente, multidão parada, animação nas duas câmeras, corpo do jogador (G17) |
| 4 | `breach` | Porta da farmácia trancada: arromba com ferramenta, quebra vidro, o barulho chama atenção | 3ª | golpe, destruição de porta e vidro (G4), `emitNoise` |
| 5 | `horde` | O alarme do carro batido e o barulho puxam a horda da esquina | 3ª | alarme (G9), horda em escala, infecção, mixagem sob carga |
| 6 | `blast` | Tiro, depois explosivo jogado no grupo perto de um muro e de um carro | 3ª | armas, balística, explosivo de fragmentação, dano do carro por zona, muro, efeitos — o pior caso conhecido do kit |
| 7 | `fire` | O fogo passa para um botijão ou carro (explosão secundária) enquanto a chuva engrossa | 3ª | fogo (G10), fluidos (G13), cadeia de explosão, chuva × fogo (G11), fumaça (G12) |
| 8 | `escape` | Corre até um carro que funciona, liga e foge pela rua entre destroços e infectados | 3ª (veículo) | ligar e dirigir, atropelar e bater (G14), câmera de veículo, o que vem à frente (G15) |

Fim: a rua para trás, em fumaça e chuva.

## 6. Como se monta

- **Onde:** um exemplo em `examples/` (D0 decide se é `examples/reference-street` ou um cenário `?run=street` dentro do
  `examples/reference-district` da 011). Área própria no `tools/check-area`, servida na 4280, aberta por `pnpm check:<área>`.
- **Composição só pela API pública.** Cada peça vem do pacote dono (regra 1). Nada desenhado à mão na cena. Nada em
  `packages/game-test-room/src/room.ts`, e a cena não importa `game-test-room`, `test-area` nem `bench`.
- **Traçado como dado:** um JSON com a rua, os lotes (tipologia, estado, semente), os carros e os pontos de cada trecho. Trocar a ficção é trocar
  o JSON e o roteiro, não o código.
- **Repetível:** semente única no JSON; passo fixo do agendador do `game-runtime`; o diretor (G16) entrega a entrada por tique (andar, olhar,
  usar, golpear, atirar, arremessar, dirigir), nunca por tempo de relógio. Mesma semente e mesmo roteiro dão o mesmo hash de estado por tique a
  60 e a 144 Hz.
- **As duas câmeras (regra 5):** cada trecho roda em `?camera=first` e `?camera=third`. Print por câmera e por trecho em `shots/`.
- **Separação:** `src/game/` (o que um jogo copiaria) não importa `src/test/` (diretor, sondas, prints).

## 7. Lacunas

Uma linha cada. O desenho é task 🧠 no pacote dono (confirmado por `kit_owner` antes).

| # | Lacuna | Dono provável | Em uma linha |
|---|---|---|---|
| G1 | Host do mundo | `game-kit-defaults` | `createKitWorld`, já desenhado na 011 (T1.1–T1.5), ainda fora da `main` |
| G2 | Ação do jogador | `game-kit-defaults` + núcleos donos | tiro, golpe, arremesso, pegar e segurar saem de `room.ts` (Fase 1b da 011) |
| G3 | Casas de planta ao longo da rua | `game-urban` | compositor que põe plantas do floorplan (com muro e portão) nos lotes da rua, em vez de silhuetas |
| G4 | Porta de loja de vidro ou de enrolar | `game-floorplan-commercial`/`-three` | porta de loja trancável que se arromba por golpe |
| G5 | Falha intermitente de energia | `game-interactables` | piscar e cair a rede no tempo, sem mudar o número de luzes (senão recompila shader) |
| G6 | Rádio/TV com som | `game-interactables` + `game-audio` | ligar o objeto ao `radio_static` |
| G7 | Chuva no vidro | `game-weather-three` | gotas e escorrido no vidro de janela |
| G8 | Visual nublado | `game-render-three` | preset de luz, céu e cor (a 011 tem como T4.2) |
| G9 | Alarme que dispara | `game-vehicles` | impacto ou toque arma o alarme, o som vira `emitNoise` |
| G10 | Fogo em escala de rua | `game-destruction` | alcance e alvos além das peças já registradas |
| G11 | Chuva × fogo | `game-weather` + `game-destruction` | a chuva abafa o fogo exposto |
| G12 | Fumaça tira a visão | `game-vfx` + `game-crowd` | a fumaça entra no teste de visão da multidão |
| G13 | Poça que queima | `game-fluids` | fogo de poça a partir do líquido `flammable` |
| G14 | Carro contra corpo e destroço | `game-vehicles-driving` + `game-physics` | empurrão físico do atropelado e colisão com destroço solto |
| G15 | O que vem à frente | `game-workers` | implementar a categoria `world.region` ou declarar que a rua cabe inteira |
| G16 | Diretor | `game-devtools` | roteiro de entrada por tique, marcadores de trecho, gravar e repetir |
| G17 | Corpo do jogador nas duas câmeras | `game-player` | trocar corpo e braços ao mudar de câmera |
| G18 | Vizinho atrás da porta | `game-crowd` + `game-stories` | civil que fica num cômodo e responde a batida |
| G19 | Memória na régua | `tools/gpu` | heap e taxa de alocação por trecho; estatísticas dos workers no JSON |

São 19: 10 lacunas inteiras (G1, G2, G3, G7, G8, G11, G12, G15, G16, G19) e 9 parciais.

## 8. A régua da cena

**O que se mede, por trecho:** quadro mediano, p95, p99, pior quadro, quadros acima de 33,4 ms, chamadas de desenho, programas e buffers criados
(0 programas depois da carga), heap JS e taxa de alocação (G19), estatísticas dos workers, e a tabela por módulo do pior quadro do trecho
(`FRAME_LABELS` + estágios, como a `room-explosion` com `ROOM_EXPLOSION_FRAME_PARTS=1`).

**Com o quê:** um script novo em `tools/gpu/` que segue os padrões que já existem, sem duplicar:

- Página salva e comparada por hash: o par `PERF_PAGE`/`PERF_OTHER_PAGE` (o `perf.mjs` para quando as duas são iguais) e `pageSha256` no JSON.
- Guarda de build velho e carimbo da página do PR #418: `assertDistsAreFresh` (`tools/gpu/stale-dist.mjs`), `stampMarkupOf`,
  `parsePageStamp`, `pageHashOf`, `assertStampIsHead` (`tools/gpu/page-stamp.mjs`).
- `flock ~/.cache/adatechnology-game-kit/perf-measure.lock`, carga de 1 minuto abaixo de 4 (e abaixo de 1,5 para pares antes/depois), regra 15
  ([`15-quadro-e-desempenho.md`](../regras/15-quadro-e-desempenho.md)).
- Modo de prazo (`targetMs`/`frameStartMs` do `game-runtime`), como a `room-explosion` desde a spec 017; base gravada em outro modo não é
  comparada.
- Nunca no CI nem no pre-push (regra 9). Entra na rodada diária (`tools/gpu/nightly-gpu.mjs`), com base por métrica que só melhora (`min`), como
  `room-explosion-base.mjs`.

## 9. Metas por trecho (todas propostas; ver D7)

Tudo o que se mediu até hoje foi numa máquina só ("helios": Intel Core Ultra 9 275HX com RTX 5070 Laptop), a 1x. A Intel integrada (Arrow
Lake) só aparece em rodadas da 005 e da 008. **AMD e máquina fraca nunca foram medidas.** Por isso os números abaixo são proposta, não promessa.

| Trecho | Proposta na RTX, 1x | Proposta na integrada | Hoje, o que se sabe |
|---|---|---|---|
| `interior`, `loot`, `street` | mediana ≤ 16,6 ms, p99 ≤ 20 ms, 0 quadros > 33,4 ms | mediana ≤ 33,3 ms | nada medido |
| `breach`, `horde` | p99 ≤ 20 ms, 0 quadros > 33,4 ms | p99 ≤ 33,3 ms | horda de 2.000 só na sala (`perf.mjs`, `dense_horde`) |
| `blast` | pior quadro registrado, sem meta própria; meta herdada da 018 (C1: M67 ≤ 33,3 ms) | registrado | M67 na sala: `f0Ms` 117–138 ms (018 §4.1) |
| `fire` | p99 ≤ 20 ms, 0 quadros > 33,4 ms fora do quadro da explosão secundária | registrado | nada medido |
| `escape` | p99 ≤ 20 ms, 0 quadros > 33,4 ms | p99 ≤ 33,3 ms | ~100 ms no primeiro golpe perto do carro na `chain_horde` (`docs/desempenho-explosoes.md:171`) |
| todos | 0 programas criados depois da carga; heap no fim ≤ heap no começo + margem a definir | idem | `perf.mjs` já mede programas; heap não |

## 10. Critérios de aceite

| # | Critério | Como se prova |
|---|---|---|
| A1 | A cena monta pela API pública, sem `game-test-room`, `test-area` nem `bench` | regra de camada no `.dependency-cruiser.cjs`; `pnpm check:layers` |
| A2 | Toda peça vem do pacote dono | `node tools/kit-audit/audit.mjs --check` sem peça de origem desconhecida na página da cena |
| A3 | `room.ts` não cresce | `wc -l packages/game-test-room/src/room.ts` ≤ 5.621 |
| A4 | Os 8 trechos rodam em ordem pelo diretor, sem intervenção | `pnpm check:<área>` termina com 8 marcadores de trecho no JSON |
| A5 | Rodada repetível | mesma semente e roteiro: mesmo hash de estado por tique a 60 e a 144 Hz, em teste sem GPU |
| A6 | Duas câmeras | 16 prints (8 trechos × 2 câmeras) em `shots/` |
| A7 | A régua grava, por trecho, as métricas da §8 | JSON com 8 blocos; `pageSha256`, `pageBuild` e modo de prazo presentes |
| A8 | Infectados não se repetem | teste sem GPU: entre os infectados da cena, nenhum par com os mesmos valores em todos os eixos de aparência |
| A9 | Regra 9 | a régua não aparece em nenhum workflow do CI nem no pre-push; entra no `nightly-gpu.mjs` |
| A10 | Base gravada | `evidence.md` com uma rodada conferida à mão por fase, na RTX; uma rodada na integrada no fechamento |
| A11 | Metas da §9 | depois da D7: cada trecho dentro da meta decidida, ou com o desvio registrado e uma task aberta |
| A12 | Peça nova passa pelas regras do dono | 21 critérios (§6), z-fighting (§13), estrutura (§11), quebrados (§12), memória (§8), workers (§14) |

## 11. Decisões do dono

| # | Decisão | Opções | Recomendação |
|---|---|---|---|
| D0 | [NEEDS CLARIFICATION] Relação com a spec 011 | (a) esta cena vira o cenário roteirizado da cena 1 da 011 (`?run=street`), no mesmo host e traçado; (b) exemplo separado `examples/reference-street`; (c) esta substitui a cena 1 da 011 | **(a).** A 011 já tem farmácia, mercado, casas, chuva, horda e explosivos no inventário, e já tem o host desenhado. Duas cenas duplicam a montagem e abrem uma terceira frente (a 011 limita a duas). O que esta spec traz e a 011 não tem é o diretor, os trechos e a régua por trecho |
| D1 | [NEEDS CLARIFICATION] Aparência do lugar | rua residencial brasileira; genérica sem país | **Brasileira.** As tipologias do kit já são brasileiras (alvenaria confinada, muro, portão, laje) |
| D2 | [NEEDS CLARIFICATION] Momento | dia 3 (tudo ligado); dia 0 (mundo normal); noite do dia 3 | **Dia 3**, com uma variante dia 0 da mesma rua, sem infectados, como base barata de comparação |
| D3 | [NEEDS CLARIFICATION] Tamanho da horda do trecho `horde` | 60 / 150 / 300 | **150** na rodada principal; 300 como variante na rodada diária. A sala já mede 2.000 sem casas em volta; aqui o que importa é a horda com tudo o mais ligado |
| D4 | [NEEDS CLARIFICATION] Casas e veículos | 4 casas + 6 carros; 8 casas + 10 carros; 12 casas + 16 carros | **8 casas** (2 com interior completo, as outras fechadas ou barricadas) **+ farmácia + mercado, 10 carros** (8 parados, 1 batido, 1 que funciona) |
| D5 | [NEEDS CLARIFICATION] Parte em 1ª × 3ª pessoa | como na §5 (2 trechos em 1ª); metade a metade; só 3ª | **Como na §5**, e a rodada diária roda também tudo na outra câmera (regra 5) |
| D6 | [NEEDS CLARIFICATION] Explosivo do trecho `blast` | M67; bomba de cano; os dois em variantes | **M67**, porque é o caso de referência da 018 (D3); bomba de cano como variante (`?explosive=pipe_bomb`), que custa ~3 vezes o C4 na sala |
| D7 | [NEEDS CLARIFICATION] Máquina e metas | 60 Hz na RTX e 30 Hz de piso na integrada; só 60 Hz na RTX; metas depois da primeira medição | **60 Hz na RTX e piso de 30 Hz na integrada, mas as metas da §9 só viram critério depois da medição da Fase 1.** AMD: pedir uma rodada a alguém com Radeon antes de fechar |
| D8 | [NEEDS CLARIFICATION] Duração | 90 s / 3 min / 5 min | **3 min.** Curto o bastante para a rodada diária, longo o bastante para memória e chuva |
| D9 | [NEEDS CLARIFICATION] Onde mora o conteúdo da cena | `examples/` do kit; repositório do jogo | **`examples/` do kit**, sem nomes nem história; a ficção desta §4 fica só na spec |

## 12. Riscos

- **A cena depende de duas lacunas grandes que a 011 já atacou (G1, G2).** Sem elas a cena só anda e olha. Mitigação: as Fases 2 a 5 começam
  depois da Fase 1b da 011; até lá a cena mede o estático.
- **19 lacunas para uma spec.** Mitigação: trecho que depende de lacuna não resolvida roda sem ela e registra "pulado" no JSON; a ordem de quais
  lacunas resolver sai da régua.
- **Ruído de medição.** A mesma versão varia ±2 ms entre sessões (regra 15). Mitigação: pares alternados na mesma sessão para antes/depois.
- **O diretor diverge entre 60 e 144 Hz** se alguma física ainda roda com o `dt` do quadro (física da fase `input`). É exatamente o que o A5 pega.
- **A ficção puxa conteúdo para os pacotes.** Mitigação: D9 e a regra de camada; nome de lugar no código é erro de revisão.

## 13. A cena e as specs de desempenho abertas

Para o dono ordenar: qual trecho expõe cada item.

| Item | Estado (2026-11-21) | Trecho que expõe |
|---|---|---|
| Spec 005: tamanho do `room.ts` e dono do quadro | Fase 6 aberta (`room.ts` abaixo de 1.200 linhas); o dono do tempo veio pela 010 | todos: a cena sem `game-test-room` prova o que precisa sair do `room.ts` |
| Spec 008: Jolt como único solver | Fases 0–3 feitas; T8.1 (apagar o solver próprio) aberta | `breach`, `blast`, `escape` (corpos soltos, destroços, carro): a cena roda só no Jolt |
| Spec 009: coordenador de workers | parcial; `world.region` só declarada | `horde` (`crowd.physics`, linha da horda), `blast` (`destruction.ground-tiles`), `escape` (G15) |
| Specs 017/018: quadro da explosão | 017 fechada sem C1 (~65 ms); 018 Fase 0 feita, D2 aberta, M67 é a referência | `blast` e a secundária do `fire` |
| Atualizar o three.js | nenhuma avaliação escrita no repositório; nenhum ganho esperado | só valeria se `renderCpu` aparecer entre os três maiores em `interior` ou `fire`; até lá, nada |
| Física da fase `input` fora do passo fixo | registrado em `docs/desempenho-explosoes.md:235` | `loot` e `breach` (portas, gavetas, ferramenta); aparece como hash diferente entre 60 e 144 Hz (A5) |
| Lâmpada quebrada recompila shaders | `docs/desempenho-explosoes.md:129` | `loot` (se G5 mudar o número de luzes) e `blast` (postes e lâmpadas quebrados): contador de programas |
| ~800 nós do sedã recalculando matriz parado | `docs/desempenho-explosoes.md:130` | `street` em diante: 10 carros parados na rua (custo em repouso) |
| ~100 ms do dano do carro na horda | `docs/desempenho-explosoes.md:171-173` (`tearOff`/`panelBand` ~72 ms, GC ~25 ms) | `blast` (explosivo perto do carro) e `escape` (batidas) |
| ~220 MB/s de lixo numa rajada de explosão | **não registrado no repositório**; o número veio do pedido | `blast` e `fire`, pela taxa de alocação da régua (G19) |
