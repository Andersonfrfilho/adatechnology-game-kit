# @adatechnology/game-vehicles-driving

Driving for vehicles, without three.js and without a game: an arcade driver (the game's car: acceleration, braking, handbrake, steering, corner collision, crash damage, noise, run-over of bodies) and a semi-simulation driver (suspension, tyre friction, gearbox, surfaces, damage coupling, consumption). Knows nothing about any game.

API completa: `packages/game-vehicles-driving/README.md`.

## Quando usar e quando não usar
- Use para: andar com um carro numa cena, bater, atropelar, fazer barulho que a horda ouve.
- Não use para: desenhar o carro (`game-vehicles-three`) nem para o dano por zona (`game-vehicles`).

## Como usar
```ts
const driver = createArcadeDriver()
const { state, events } = driver.step({ throttle: 1, brake: 0, steer: 0.5, handbrake: false }, dt, { blocked, bodies })
```

## API principal
| Export | Para que serve |
|---|---|
| `createArcadeDriver(opções)` | motorista arcade; `spec` com todos os números do jogo (aceleração 5,5, freio 12, ré 3, máxima 17 m/s, esterço 0,55) |
| `vehicleCorners(spec, x, z, yaw)` | os oito pontos que o jogo testa contra paredes |
| `runOver(velocidade, regras)` | `push`, `knock` ou `kill` (3 e 8 m/s) |
| `createSemiSimDriver(spec)` | semissimulação: suspensão por roda, pneu, câmbio, freio de mão, superfícies, dano que muda a direção, consumo |
| `createSurfaces`, `surfaceGrip` | registro de superfícies (com packs, patch e remove) e aderência com aquaplanagem |
| `semiSpecFromStats(stats, corpo)` | spec a partir das notas da ficha de projeto (`fleetStats`) |
| `impactEnergy`, `bodyDamage`, `vehicleDamageFromImpact`, `speedLoss` | fórmulas de atropelamento do documento (seção 08) |
| tipos `DriveInput`, `DriverState`, `DrivingWorld`, `DrivingEvent` | o contrato |

## Compõe com
`game-vehicles-fleet` (`fleetStats` para os números por veículo), `game-vehicles-three` (o desenho), `game-infection`/multidão (os corpos entram por `world.bodies`).

## Ambiente de teste
`vehicles-test-area`: cenários de direção arcade e semi.

## Cuidados
- Unidades em metros, segundos e radianos; guinada 0 aponta para +x e a frente é `(cos yaw, -sin yaw)`.
- O motorista só emite eventos: dano, sangue, som e câmera são do anfitrião.
- Sem `Math.random`.
- A semissimulação não tem código do time: os números do documento da Frota são os testes; o passo interno é de 1/240 s.

## Atropelar (spec 008, T6.26) e o carro no motor (T6.2)
- `createRunOver`: fase `actors`, carro acima de 1 m/s, agentes da camada `agent` debaixo da caixa; `push` (< 3 m/s), `knock` (até 8, `crowd.knockDown`) ou `kill` (`crowd.kill`, o cadáver nasce com a velocidade comum). Choque inelástico; o agente é golpeado uma vez enquanto fica debaixo do carro. Casa o `Crowd` por tipo (`RunOverCrowd`).
- `vehicleDescFromSemi(spec, { chassis })` e `createPhysicsInputMapper()`: a ficha da semi-simulação vira o veículo do motor (carro criado já andando).

## Voo de aeronaves (`createFlyBy`, `createFlightPath`)
- `createFlyBy({ kind: 'plane' | 'helicopter', bounds, seed, altitude, hover?, startAltitude?, endAltitude?, offscreen?, weave?, speed?, accel?, maxBank?, maxPitch? })`: a aeronave entra fora de uma borda da cena, cruza por cima e sai pelo outro lado, determinístico pela semente. `createFlightPath({ kind, waypoints })` voa pontos seus (`hold` = segundos pairando).
- `flyBy.step(dt)` avança por passo fixo e devolve a pose (`x,y,z,yaw,pitch,roll,speed,rotor,hovering,done`); `flyBy.previous` serve à interpolação; `path.sample(t, out)` é pura e não aloca.
- Avião: velocidade constante, inclina nas curvas (`atan(v²·curvatura/g)`), arfa na subida. Helicóptero: acelera, freia até pairar (oscila de leve), nariz para baixo ao acelerar.
- Quadro da pose = o do grupo do `game-vehicles-three` (frente +z, direita -x), diferente do motorista arcade. Sem pegada de navegação nem colisor: aeronave em voo não é peça parada.
