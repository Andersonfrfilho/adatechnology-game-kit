# @adatechnology/game-interactables

Renderer-agnostic runtime for interactive world objects: movable parts (doors, drawers, lids, knobs), containers with pickable items and
deterministic loot, a logical power grid (meter, circuits, sockets, switches, devices), fuel (gas bottles, charcoal), a logical water network,
seats and beds, soft volumes that sway instead of blocking, effect emitters, mirrors, colliders and damage.

The package draws nothing. Content packs describe objects as `ObjectSpec` data (see `src/types.ts`), the host adds them to a `World`, calls
`update(dt)` every frame and draws whatever the world reports (part poses, active emitters, mirrors, colliders, sway). `three` is not required.

## Install

```sh
pnpm add @adatechnology/game-interactables
```

Browser without a bundler (the global is `GameInteractables`):

```html
<script src="https://unpkg.com/@adatechnology/game-interactables/dist/index.global.js"></script>
<script>
  const world = GameInteractables.createWorld({ seed: 'level-1' })
</script>
```

## Usage

```ts
import { createWorld, poseOf, type ObjectSpec } from '@adatechnology/game-interactables'

const world = createWorld({
  locale: 'en',
  seed: 'level-1',
  items: { can: { id: 'can', category: 'food', size: [0.07, 0.11, 0.07], weight: 0.4, stack: 6 } },
  loot: { pantry: { fill: 0.7, entries: [{ type: 'can', weight: 1, qty: [1, 3] }] } },
  strings: { en: { 'prompt.door.closed': 'Open {name}', 'prompt.door.open': 'Close {name}', 'type.cupboard': 'cupboard' } },
  onEvent: (e) => console.log(e),
})

const cupboard: ObjectSpec = {
  type: 'cupboard',
  parts: [{ id: 'door', pivot: [-0.4, 0, 0.3], motion: { kind: 'hinge', angle: -Math.PI / 2 }, sweep: [-0.4, 0.3, 0.4, 1.1], label: 'prompt.door' }],
  containers: [{ id: 'main', access: 'door', volume: { center: [0, 0.5, 0], half: [0.4, 0.4, 0.25] }, slots: [{ pos: [0, 0.1, 0], max: [0.3, 0.3, 0.3] }], loot: 'pantry' }],
}
world.add('kitchen_cupboard', cupboard, { x: 2, y: 0, z: -1, ry: Math.PI })

// once, after placing objects next to walls: the door never opens through them
world.fitSweep('kitchen_cupboard', 'door', (x, z) => isWall(x, z))

// every frame
world.update(dt)
const look = world.target({ x: cam.x, y: cam.y, z: cam.z, yaw, pitch }) // best interaction or null
if (look) hud.show(look.label) // "Open cupboard"
if (pressedUse && look) look.act()

// drawing a part: pose is relative to the part's pivot
for (const o of world.objects()) {
  for (const p of o.spec.parts ?? []) {
    const pose = poseOf(p.motion, world.partT(o.id, p.id)) // { position, rotation: { axis, angle }, scale }
  }
}
```

Coordinates in a spec are local to the object: front is `+z`, origin at the center of the footprint on the floor, meters. `Transform.ry` rotates
around `+y` like `three.js` (`+z` turns toward `+x` for a positive angle). View `yaw` follows the camera convention: yaw 0 looks toward `-z`.

## Behaviour

- **Parts** animate toward their target at `motion.speed` (default 2.5 t/s). `requires` keeps a part from opening while another one is not open and closes it
  with that one (a drawer behind a door closes with the door). `fitSweep(object, part, blocked)` samples the swept `sweep` rectangle (rotating the leaf for hinges, translating for slides),
  returns the largest safe `t` (when a part declares `bounds`, the whole closed-pose slab is moved through the motion, so leaf thickness, hinge offset and horizontal hinge axes count) and clamps the part to it for good. A part counts as open from `t >= 0.5` (or 90% of its clamped limit).
  Parts that share a `group` move together: `setPart` or a toggle on any member sets the target of all (blind slats, curtain panels).
- **Default interactions**: when a spec has no `interactions`, the world derives them. Labelled parts give `toggle_part`; containers without an
  access part give `open_container`; devices, switches, fixtures, burners (and `ignite` for `needsIgnition`), gas valves and seats get the
  matching action. Explicit `interactions` replace the derived ones. Ids are `part.<id>`, `open.<container>`, `device.<id>`, `channel.<id>`,
  `switch.<id>`, `fixture.<id>`, `burner.<id>`, `ignite.<id>`, `fuel.<id>`, `seat.<id>`; world-wide `object:interactionId`.
- **Labels**: the world looks up `<label>.open|.closed` (parts, valves, containers) or `<label>.on|.off` (devices, fixtures, burners,
  switches), then `<label>`, then an engine default (`prompt.open`, `prompt.turn_on`, ...). `{name}` is replaced by `type.<type>` or a humanized
  type id. Labels never carry a key hint such as "E:"; the host adds its own.
- **Structured prompts**: every `Interactable` also has `verb` ("Open") and `noun` ("the fridge") so a host can style them separately
  (`object` is the owning object's id). Entries `<key>.verb` / `<key>.object` in the locale win; otherwise the first word of the label is the verb,
  the rest the noun, and a one-word prompt uses the object's type name as the noun.
- **Availability**: `Interactable.available` is false with a `reason` (a locale key: `requires_open`, `no_power`, `locked` when `canInteract`
  refuses, `already_lit`, `needs_ignition`, `turn_on_first`; `world.t(reason)` is the text) while the interaction cannot be used.
- **Targeting**: `target(eye, { reach = 1.8, cone = 0.45, filter?, kinds?, includeUnavailable? })` scores by distance and angle to the view
  direction. Unavailable interactions (closed container `take`/`read`, the wrong half of `ignite`, a part gated by `requires`...) are skipped
  unless `includeUnavailable`; `kinds` limits the action kinds and `filter` is any predicate. A hard-wired lamp (device `kind: 'lamp'` with a
  `circuit`, no `plug`, no `part`) gets **no** derived interaction: switches and `setDevice` drive it, so it never steals the interact key.
- **Driving state from code**: `setDevice(object, device, on)`, `setFixture(object, fixture, on)` and `setBurner(object, burner, on)` do what
  the toggles do (parts, `device`/`fixture`/`burner` events, `no_power` message) and are quiet when the state does not change.
- **Colliders**: `colliders({ merge: true, gap = 0.02, slack = 0.1 })` unions overlapping or adjacent fixed boxes of the same object (same
  rotation) when the merged box adds at most `slack` extra volume; door colliders stay separate. `mergeColliders(list, opts)` is exported for
  lists you already have.
- **Containers**: contents from `contents` or deterministic loot seeded with `seed + object id + container id`. An item fits a slot when its size
  is within the slot's `max` (width and depth may swap). `take` needs the container to be accessible and the item pickable and emits `pickup`.
- **Power**: `grid`, a breaker per circuit (default on), sockets (optionally on a circuit) and devices plugged to a socket (`auto` = nearest free
  socket within 2 m, across the whole world) or hard-wired to a circuit. `powered = grid && breaker && socket found`. A device that is on but
  unpowered stays on, reports `powered: false` and emits the `no_power` message. Switches toggle the listed devices (`object:device` or local ids).
  The `toggle_breaker` action (`{ do: 'toggle_breaker', circuit, part? }`) flips a circuit from a breaker panel, mirrors the optional rocker `part`
  (t = 1 when on; refused while that part is gated by `PartSpec.requires`, e.g. a closed panel door) and uses the prompts `prompt.breaker_on|off` (`{circuit}` is the action's `name` or the circuit id).
- **Fuel**: burners need fuel and, for a bottle with a valve, the valve open. `fuel: 'auto'` = nearest gas source within 2 m. Gas is consumed
  while lit; running out or closing the valve puts the flame out, and a gas knob left on without gas lights by itself when the valve opens. Charcoal needs `ignite`, burns until empty, and `toggle_burner` puts it out.
  Smoke emitters of solid fuel linger 20 s after the fire is out, fading.
- **Water**: tanks (`capacity`, `level`, `rainArea`), a default tank, fixtures that flow while on and supplied. With `options.waterSupply`, fixtures
  draw through it (`flow / 60 * dt` liters, a flush draws `volume` once). Dry fixtures stay "on" but report `flowing: false`.
  A device with `fixture: '<fixtureId>'` (same object, e.g. a washing machine inlet) drives that fixture: it flows while the device is on and
  powered, stops when it is switched off or loses power, and gets no interaction of its own.
- **Gated interactions**: `InteractionSpec.requires = { object, part }` (world-wide object id) makes an interaction available only while that
  part is open (`t >= 0.5`): `target` skips it and `act` refuses it otherwise (a gas valve behind a cabinet door).
- **Seats**: one actor per seat. `sit` returns the world eye position and yaw, `stand` returns the world exit point.
- **Soft volumes** never block and are never colliders. `push(pos, radius, vel)` swings them; they settle back by a damped spring. Wind adds a
  small oscillating force. A `panel` with a `part` opens when pushed from the front.
- **Damage**: `hp` per target. A destroyed gas source with fuel explodes (`radius = 2 + level / 5`) and empties; a damaged tank leaks once and
  drains; glass is just an event.
- **Save/load**: `serialize()` is plain JSON; `load()` restores it onto a world that has the same objects added. Swept limits (`fitSweep`) are
  not saved, call it again after loading.

## API

```ts
createWorld(options?: WorldOptions): World
```

`WorldOptions`: `locale`, `strings`, `items`, `loot`, `seed`, `grid`, `rain`, `wind`, `waterSupply`, `onEvent`, `canInteract`.

| Group | Members |
|---|---|
| Objects | `add(id, spec, transform)`, `remove(id)`, `get(id)`, `objects()` |
| Frame | `update(dt)` |
| Interaction | `interactables()`, `target(eye, TargetOptions)`, `act(id, actor?)` |
| Parts | `partT`, `setPart(object, part, target, instant?)`, `fitSweep(object, part, blocked)` |
| Drive | `setDevice(object, device, on)`, `setFixture(object, fixture, on)`, `setBurner(object, burner, on)` |
| Containers | `contents`, `accessible`, `take`, `put`, `slotPosition` |
| Power | `power.grid`, `setGrid`, `setBreaker`, `breaker`, `isPowered`, `isOn`, `pluggedInto`, `channel` |
| Fuel | `fuelLevel(object, fuel)`, `isLit(object, burner)` |
| Water | `water.setDefaultTank`, `level`, `refill`, `setRain`, `isFlowing` |
| Seats | `sit`, `stand`, `seatOf` |
| Soft | `push`, `sway`, `setWind` |
| Draw | `emitters()`, `mirrors(eye, maxDistance?, count?)`, `colliders({ merge? })` |
| Damage | `damage(object, target, amount, kind?)`, `hp(object, target)` |
| Text | `t(key, vars?)`, `setLocale(locale)` |
| Save | `serialize()`, `load(state)` |

Standalone helpers: `rng(seed)`, `generateLoot(tables, tableId, slots, seed, items)`, `poseOf(motion, t)`, `localToWorld(transform, v)`,
`worldToLocal`, `rotY`, `rotateAxis`, `fitsSize`, `fitsSlot`, `resolveStrings(locale, extra)`, `locales`, `format`, `pickLocale`.

`poseOf(motion, t)` returns `{ position, rotation: { axis, angle }, scale }` relative to the part's pivot: hinge, rocker and knob rotate,
slide translates along `axis * distance * t`, scale scales along `axis`.

## Events

`onEvent` receives every change:

| `type` | Fields |
|---|---|
| `part` | `object`, `part`, `t`, `target` (on a new target and again on arrival) |
| `pickup` | `object`, `container`, `slot`, `stack`, `actor` |
| `device` | `object`, `device`, `on`, `powered`, `channel?` |
| `switch` | `object`, `switch`, `on` |
| `fixture` | `object`, `fixture`, `on`, `flowing` |
| `burner` | `object`, `burner`, `on`, `lit` |
| `seat` | `object`, `seat`, `actor`, `seated` |
| `damage` | `object`, `target`, `hp`, `destroyed` |
| `explosion` | `object`, `pos`, `radius` |
| `leak` | `object`, `target`, `pos` |
| `message` | `key`, `text` (localized): `no_power`, `no_gas`, `no_water`, `locked`, `empty`, `full`, or an item text key from a `read` |
| `power` | `grid` |
| `container` | `object`, `container`, `open` (an open shelf was "opened") |

## Locales

Engine-level strings exist in `en` and `pt-BR`: `prompt.open`, `prompt.close`, `prompt.turn_on`, `prompt.turn_off`, `prompt.take`, `prompt.sit`,
`prompt.lie_down`, `prompt.get_up`, `prompt.light`, `prompt.change_channel`, `prompt.read`, `prompt.open_valve`, `prompt.close_valve` and the
messages above. Content packs add their keys through `options.strings`; unknown keys fall back to English, then to the key itself.

## Destruction

Specs carry tags for the shared destruction SDK, `@adatechnology/game-destruction`; this package does not depend on it and only stores plain ids.

- `PartSpec.destruction`: `{ material, joint?, piece?, explodes?, contains? }`. `material` is an SDK material id (`steel`, `mdf`, `glass`...), `joint` an SDK joint kind (`screw`, `bolt`, `nail`, `weld`, `glue`, `hinge`, `slide`, `clip`, `tie`, `mortar`, `fused`, `stem`), `piece` what the part is (`door`, `drawer`, `lid`...). `explodes` and `contains` have the same shape as in the SDK's `PartSpec`.
- `ObjectSpec.destruction`: the same tags for the static body (everything that is not a movable part).

The host builds SDK parts from the tags and routes hits, fire and blasts to the SDK. `DamageSpec` and `world.damage` are deprecated: they keep working, but get no new features.

## Controls of one object (`createObjectControls`)

For a host that moves the object's parts itself (a test room plays the parts' clips): `createObjectControls({ spec, locale, strings })` gives the
`ItemControls` of `@adatechnology/game-contracts` for one object, from its data only. Its devices, fixtures, burners and fuel run in a world of their own fed by
the mains (a socket at each plug, a tank behind every fixture); a part the world moves (a tap's handle, a flush button) is asked of the host (`setPart`).
`ObjectSpec.uses` add what the object does with the hand or on its own time: `program` (a wash that runs for its seconds with the door shut), `put_in` (what
the hand holds goes in when the access is open and it fits the inside, `fitsInVolume`), `empty`, `fill` (a bowl from the hand: the food it accepts, water poured)
and `relieve` (a basin soiled, washed by the flush whose fixture `cleans` it). `state()` says what to draw (screens on and their channel, bowl levels, soil,
fires); `createControlsView` of game-interactables-three draws it.

### A basin with a trap (a toilet: `BasinSpec.drain`, `createBasinDrain`)

A basin with a `drain` runs as a real siphon toilet. The still water stands at the `weir`; the flush pours the cistern in over `FLUSH_POUR_SECONDS`, the level
rises over the weir and `prime` metres over it the siphon primes and pulls the bowl down, swirling, until air breaks it below the weir; the refill tube brings it
back while the cistern fills again over `refill` seconds (a flush before that gives only what it has). What is in the bowl rides the water: round with it by
the litres moved (`BasinDrainState.turned`), down to the trap by the litres the siphon pulls. A thing whose second size is wider than `trap` lodges there; more
soft waste than one flush `carries` packs there. Either clogs it (`clog`, `cause`), and the next flush rises over the rim: the host spills what goes over it
(`ItemControlsHost.spill`, sewage when the bowl is dirty). The world keeps each drain (`World.drain`), so `serialize` and `load` keep the water, the clog and what is in the trap. The `plunge` use (an item in the hand that works as `tool`, by its catalogue `tools` handed on in `ControlledHand.tools`, never by its id) breaks a packed clog in a few strokes and pulls a
lodged thing back up into the bowl. `relieve` on such a basin depends on the body (`ItemControlsHost.body`): a man pees standing at `stand` with the lid
(`cover`) and the seat ring (`ring`) raised, a woman pees and anyone poos seated on `seat`; what the body leaves lands in the water as it ends. Each answers what
the body does (`ItemControlResult.body`). The object runs the body's time itself (`createUseBody`): it asks the host's body whether it can take the pose
(`ControlledBody.blocked`) before it offers the use, takes it (`begin`), tells it the time each step (`step`) and lets it go (`end`), also when the object leaves
the world; relieving oneself needs free hands, by the rule the sinks ask (`handsAreFree`: `ItemControlsHost.handsFree`, else an empty hand). The times of the drain run here too: what goes over the rim is gathered a quarter-second before the host spills it,
and what the trap swallows goes down over half a second (`swallow` with its progress, at 1 out of the world). The host only shows: the bowl's litres
(`setBasin`), the loose things in the bowl (`looseInside`), the spill and the swallow. A host that lacks one of them, or lends no body, gets the uses refused with
the reason (`host_lacks`, `needs_body`), never answered as done. `state().drains` says the level, phase, swirl, clog and contents of each, `state().body` the pose running.

## Wires strung between two points (`solveSpan`)

A wire with a `span` (`ObjectSpec.wires[].span`: the conductor's material and the section that carries the pull) is strung between two points: the drop of a
service entrance runs from the pole's head to the house. `solveSpan({ span, from, to, ground?, clearance? })` gives the shape it takes between where its ends
are now, the catenary of its strung length (`polylineLength` of its points), lying on the ground where it would hang lower, and the pull at its ends. Pulled
straight past its length it stretches as its material does (E·A·strain, `elasticGPa`), and past `ultimateMPa` it snaps at the end that pulls the harder
(`snaps`; `spanStrength` is its breaking pull). The material numbers are those of game-destruction (`MaterialDef.tension`, `density`). The ends are where the
host says: a wire never holds back a falling pole, since what it takes in before it snaps is a few joules. `hangTail` gives what is left hanging from one end
after it snapped. `createSpanWire` of game-interactables-three draws it.

A wire fixed along what it runs on (a conduit strapped up a pole, an earth cable clipped down it) is laid with `wireRuns({ points, step, holderOf })`: the
runs of the wire by the part under each stretch of it, two runs that follow each other sharing the point at the seam. Whole they read as one wire; when the
parts come apart each run goes with its own and the wire is broken at the seam.

## Português

Runtime sem renderer para objetos interativos do mundo: portas, gavetas e tampas que se movem, recipientes com itens e loot determinístico por
semente, rede elétrica lógica (medidor, circuitos, tomadas, interruptores, aparelhos), combustível (botijão de gás, carvão), rede de água lógica,
assentos e camas, volumes macios (cortinas, folhagem) que balançam sem bloquear, emissores de efeitos, espelhos, colisores e dano.

```ts
const world = createWorld({ locale: 'pt-BR', seed: 'fase-1' })
world.add('armario', especificacao, { x: 2, y: 0, z: -1, ry: Math.PI })
world.update(dt)
const alvo = world.target({ x, y, z, yaw, pitch }) // ex.: "Abrir armário"
alvo?.act()
```

O pacote não desenha nada: você informa o `ObjectSpec` (dados), chama `update(dt)` a cada quadro e desenha o que o mundo reportar. Os textos do
motor (`Abrir`, `Ligar`, `Sem energia`, `Sem gás`, `Sem água`...) vêm em `pt-BR`; os pacotes de conteúdo acrescentam as suas chaves em `strings`.

## Physics engine for the parts (spec 008, T4.4)

`createWorld({ partPhysics: createEnginePartPhysics(physicsWorld) })` (a `SeamWorld` of `@adatechnology/game-physics`) moves the parts that have `bounds` by joints: a door or lid is a leaf on a
hinge limited to the motion's `angle`, a drawer a leaf on a slider limited to its `distance`; `t` is read from the joint, a push or a blow moves it, it stays where it is left, and the next
`act` toggles from there. `EnginePartOptions.breakImpulse` makes a part whose joint breaks over that impulse emit `{ type: 'broke' }`, keep its last `t` and fly as a loose body (`leafOf(object, part)`
gives the body to draw). Soft volumes `curtain`, `cloth` and `strip` hang as swing-twist chains from a rail and `world.sway` reads them; `buildChain` and `chainPoints` make a cable. Without
`partPhysics`, or for a part with no `bounds`, `t` steps at `Motion.speed` as before.
## Destruction delegate

Pass `destruction: { hitPart }` (the shape of `DestructionWorld.hitPart` from `@adatechnology/game-destruction`, no dependency on it) to `createWorld` and `world.damage` forwards to it as a `blunt` (`explosive` for `gas`, `slash` for `fabric`) hit with `energy: amount`; the world stops its own hp bookkeeping and `world.hp` returns `null`. Without it the deprecated `DamageSpec` behaviour is unchanged.
