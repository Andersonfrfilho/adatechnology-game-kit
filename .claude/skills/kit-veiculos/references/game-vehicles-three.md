# @adatechnology/game-vehicles-three

three.js output of the vehicles of @adatechnology/game-vehicles: a vehicle in a game frame (front on +z, centred, on the ground) at full detail or fused into six meshes (the team's Frota Leve light mode), coloured by seed, with its damageable boxes; and the vehicles test module.

API completa: `packages/game-vehicles-three/README.md`.

## Quando usar e quando não usar
- Use para: pôr carros, motos, barcos e aeronaves numa cena; muitos veículos de uma vez (modo `lite`, cerca de 20 mil triângulos e 6 chamadas por carro); saber onde um tiro acerta metal, vidro, borracha ou tanque.
- Não use para: dirigir (`game-vehicles-driving`) nem para dano por zona de um veículo detalhado (use o `kit` e o `context` que o modo `high` devolve).

## Como usar
```ts
const vehicles = createVehiclesThree(THREE, { kit })      // kit = createVehicleKit + installFleet
const carro = vehicles.build('midsize_sedan', { quality: 'lite', seed: 42 })
cena.add(carro.group); carro.damageables                  // [{ material, zone, part, side, box }]
```

## API principal
| Export | Para que serve |
|---|---|
| `createVehiclesThree(THREE, { kit, groupOf? })` | cria a fábrica; `build(chave, { quality, seed, color, state })` |
| `BuiltVehicle` | `group`, `damageables`, `triangles`, `drawCalls`, `length/width/height`, `pruned`, `context`, `dispose()` |
| `fuse`, `classify`, `liteMaterials` | o miolo do modo leve, caso um jogo queira outro agrupamento |

## Compõe com
`game-vehicles` (`kit.build(..., { lod: true })`, `kit.damageables`), `game-vehicles-fleet` (`colorFromSeed`, `fleetDims`), `game-urban-three` (carros da rua pelo provedor de veículos).

## Cascos convexos (colisor do motor)
`createVehicleColliders(THREE, vehicle, frame, { hulls: true, maxHulls, hullLevel?, planCache?, workers?, planKey? })`: `hulls()` dá os cascos convexos (um por pedaço da T3.0b, cada pedaço dividido sozinho até nenhum casco flutuar mais que `hullLevel`, o nível do modelo em `fleetHullLevelOf`, com o teto da classe como limite), `pieces()` as caixas. Mudar uma peça muda só os cascos dela. A divisão é a mesma para todo carro do modelo: `createHullPlanCache()` guarda os cascos do carro intacto (chave: chave do veículo, semente e estado) e o segundo carro do modelo os recebe em < 2 ms; carro amassado não dá nem recebe; `dispose()` do cache solta tudo. Com `workers`, o primeiro plano roda na categoria `vehicles.hull-plan` (`@adatechnology/game-vehicles-three/worker-kinds`; faixa `build`, prioridade 120, `keep-waiting`): `hulls()` devolve vazio e `isHullPending()` é verdadeiro até o plano voltar, o carro usa as caixas de `pieces()` e a chamada seguinte instala o plano (chame `hulls()` no passo fixo). Sem `workers` o mesmo kernel roda na chamada, com os mesmos bytes. Aceite K1–K7 e catracas: `design/veiculos.md` 10.3.

## Ambiente de teste
`createVehiclesTestModule({ locale, document?, three?, vehicles?, effects? })` (e `loadVehiclesTestModule(room, options)`, que aprende o three.js da sala sozinho para trazer os clipes de porta, capô e porta-malas) entra na sala com `room.loadModule` (`examples/vehicles-test-area`, global `VehiclesArea`). Itens: os oito da Frota (`hatch`, `sedan`, `pickup`, `sport_bike`, `box_truck`, `city_bus`, `battle_tank`, `attack_helicopter`), cada um com a própria destruição. Treze cenários: os onze da página do time, literais (`vehicles_9mm_windshield` ... `vehicles_melt`, com os ids da página em `PAGE_SCENARIO_ALIASES`), mais `vehicles_drive_arcade` e `vehicles_drive_semi`. Bancada: qualidade (alta ou leve, vale para os veículos postos depois), pintura pela semente e paleta, direção arcade ou semi, piso, ações repintar e percorrer a pista. Camadas: caixas danificáveis por material, zonas por tipo, eixos do quadro de saída. O módulo não desenha partículas: fogo, explosão, vidro, faíscas, vazamento e escapamento são pedidos por id a `host.effects` (`defaultEffectIds`), quando a sala tem. Tanque furado pede `leak` (`vehicle_leak`, só a poça e o pingar); quando o vazamento pega fogo (faísca, munição incendiária, fogo perto, explosão) o evento `ignite` do tanque pede `leakIgnited` (`vehicle_leak_ignited`, a sequência inteira da Garagem: fogo pela poça e a explosão). `tests/team-golden-module.test.ts` roda o `MODULO_VEICULOS` da página contra a sala do kit e confere os 11 cenários (checks e linhas do log).

## Cuidados
- O modo leve deixa de fora os interiores, o motor e as peças com menos de 3 cm; a placa mantém a textura.
- Peer `three >=0.160.0`: testado em r160 (desde o T9g).
- Sem `Math.random`: a cor vem da semente.

## Peças e dano no motor (`createCrashParts`, spec 008 T6.9)
- `createCrashParts({ THREE, world, vehicle, frame, colliders, mass, onPartLost? })`: `shape()` é o composto mutável dos cascos (filho com o `tag` = id da peça), `bind(chassis)` põe massa, inércia e centro de massa do kit e liga `watchContacts`, `step()` a cada passo, `dispose()` remove os corpos das peças.
- A peça solta vira corpo com os próprios cascos, massa de `PartDef.mass`, inércia da caixa e a velocidade do ponto do chassi; o chassi perde a massa (chassi + peças = massa do kit). Nada é lançado, nada nasce dentro de nada (§12).
- Dano de nível 2: a linha de contato mais forte de cada `tag` vira `crashVehicle`. Parado (< 0,05 m/s por 30 passos), os cascos amassados são refeitos; casco que toca algo só anda para dentro e, para fora, 2 mm (`holdWithin`).
- Cascos: `createHullPlanCache` (cache por modelo; carro amassado sai dele) e o worker `vehicles.hull-plan`; K1 a K7 nos 69 modelos em `vehicle-hulls.test.ts`.
- Medição em AMD (pior quadro e p99 do `hulls()` no passo fixo) fica na T8.6; o interior é da spec 009.

## Aeronave em voo (`createAircraftFlight`)
- `createAircraftFlight(THREE, kit, built, flyBy, { onLeave: 'hide' | 'dispose', leave })`: `step(dt)` por passo fixo (avança o voo, ajusta a velocidade de rotores/hélices (`kit.spinners(context)`) por `pose.rotor` e roda `kit.tick`; não rode o tick do mesmo contexto por fora), `render(alpha)` por quadro (interpola a pose e o ângulo dos rotores), `root` entra na cena (não o grupo do `build`).
- Ao sair: esconde (`restart(outroFlyBy)` reaproveita) ou, com `onLeave: 'dispose'`, libera com `discardObject3D` (§8). Rotor e hélice só em `quality: 'high'`; lite voa sem girar.
- Aeronave em voo não registra pegada, colisor nem célula de navegação.
