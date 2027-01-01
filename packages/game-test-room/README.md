# @adatechnology/game-test-room

A self-contained first-person test room for three.js. Drop your own catalogue of objects in, walk around, shoot, hit, burn, cut, throw, drink and pour,
and read what happened in plain words in an on-screen behaviour log that you (or an agent) can also export as JSON or NDJSON. Scripted scenarios
check the behaviour and write pass/fail lines to the same log.

It composes `@adatechnology/game-destruction`, `game-destruction-three`, `game-weapons`, `game-fluids` and `game-fluids-three`. `three` is a peer dependency used only as a type: you pass the namespace in.

Contracts live in [`@adatechnology/game-contracts`](../game-contracts); the types are re-exported here, so existing imports keep working.

## Install

```sh
pnpm add @adatechnology/game-test-room three
```

## Usage

```ts
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'

const room = createTestRoom({
  THREE,
  container: document.getElementById('app')!,
  locale: 'en', // 'en' or 'pt-BR'
  catalog: [], // the room ships no items: load modules (`room.loadModule`) or pass your own
})
room.runScenarios().then((report) => console.log(report.passed, report.failed))
console.log(room.log.toNDJSON())
```

The IIFE build exposes `GameTestRoom`. Without an injected `renderer` the room owns the canvas and its render loop.

## Plugging in your own catalogue and scenarios

```ts
const room = createTestRoom({
  THREE,
  container,
  catalog: [
    { id: 'my_crate', name: 'My crate', group: 'Mine', build: (T) => buildMyCrate(T), specOptions: { /* material per mesh name */ } },
  ],
  scenarios: [
    { id: 'my_crate_breaks', name: 'My crate breaks', run: ({ room, step, expect }) => {
      const o = room.spawn('my_crate', [0, 0, -4])
      room.setTool('pistol_9mm')
      room.waitUntilReady() // setTool plays the draw: the tool answers `drawing` until the rule's draw time is over
      room.look([0, 1, -2], [0, 0.5, -4])
      room.use()
      step(2)
      expect(room.world.state(o.objectId)!.parts.some((p) => p.status !== 'intact'), 'a part was hurt')
    } },
  ],
})
```

`buildFromSpec` turns a `DestructibleSpec` into meshes, and `brickWallSpec` (the arena's target wall) is exported to reuse.

## Breaking: the demo catalogue and the built-in scenarios are gone

The room used to ship 19 procedural box/cylinder items (`demoItems`, `DEMO_ITEMS`, `DEMO_MATERIALS`: chair, sofa, crate, jerrycan...) and its built-in scenarios (`SCENARIOS`, `scenariosFor`, `makeScenarios`) built on them. They were not the game's items, so they were removed: the room now holds only the generic contracts and the arena. Migrate:

- `catalog: demoItems(locale)` becomes `catalog: []`, and the items come from the SDK modules loaded with `room.loadModule` (weapons, items, household furniture, vehicles, characters...). `examples/interactables-test-area` loads all of them; `examples/test-room` opens with that set.
- `room.scenarios` is empty until the host passes `scenarios` or a module brings its own. The destruction checks the removed ones made (steel sheet, glass, concrete, fire, collapse) are covered by the tests of `game-destruction`, `game-fluids` and the module scenarios of the content packages.
- A test that needs a throwaway item should define it in its own fixture (see `tests/fixtures/demo-items.ts`, not exported).

## Scenery

The arena holds three destructible pieces by default, hand-made from boxes: `target_wall` (a brick wall of 48 panels at z = -11), `table` (with the water tap on a post beside it, at x = 3.5) and `shelf` (x = -3.5). `scenery` is a registry keyed by arena object id, so a host can use its own pieces without touching the room:

| `scenery[id]` | Effect |
|---|---|
| a key of a default (`target_wall`, `table`, `shelf`) | replaces that piece; `position` defaults to the replaced one's |
| `null` | removes the piece (no table: no tap either) |
| a new key | adds a piece; `position` is required |

```ts
createTestRoom({ ..., scenery: {
  target_wall: { spec: wallSpec, position: [0, 0, -11], build: (THREE) => drawWall(THREE) },
  table: { spec: tableSpec, build: drawTable, top: { part: 'wood_0', y: 0.78 } },
  crate: { spec: crateSpec, position: [0, 0, -4], rotationY: 0.4, label: 'Crate' },
  shelf: null,
} })
```

A `SceneryObject` is `{ spec, position?, rotationY?, colors?, build?, label?, top? }`:

- `spec`: the `DestructibleSpec` the world is given. The player collider is the footprint of its parts (what lies lower than 10 cm is walked over); the `target_wall` collider also closes the arena behind the wall.
- `build(THREE)`: draws the piece as a group whose meshes are named by part id (`userData.destructionPart` too), like `buildFromSpec` does. Without it the room draws one plain mesh per part with `buildFromSpec` and `colors`.
- `top: { part, y }`: loose things rest on that part's footprint at height `y` while the part stands (`room.groundAt`), and liquids pool on it. The tap stands beside the `table` top.
- `spout`: where a water tap of the piece pours (a sink, a tub), in the spec's space. The room's tap pours from the first piece that has one, so the piece's own model is the tap; without one the tap stands on the `table` top (see `tap` below).
- `label`: the name in the inspector and the log (the defaults are translated).

`tap` is the room's water tap: omitted, the room draws a post with an arm beside the table; `{ build(THREE), spout, position?, rotationY? }` puts the host's model there (the origin where it stands, `spout` where the water leaves it; by default it stands on the table top with the spout over its right half); `null` removes it.

## Test table

`room.testTable` lays the catalogue on a table a page at a time, so every item can be tried one by one with the same hit. The table is a `scenery` piece with a `top` (id `test_table`, or `testTable: { scenery }`); the room never draws one of its own, the host passes its model (the example uses the long dining table of the furniture catalogue, `furnitureSpec` of `game-floorplan-three`). Without that piece the table lays nothing; `testTable: false` also leaves the panel out.

```ts
createTestRoom({ ..., scenery: { test_table: { spec, build, top, position: [-8, 0, 3] } } })
room.testTable.open('Items')          // clears the room and lays the first page of the group along the front edge of the table
room.testTable.next()                 // the next page (a page holds what fits on the table)
room.testTable.find('item_canned_beans') // the page that holds that item, with it picked
room.testTable.select(objectId)       // the item the trials hit (the first one until another is picked)
room.testTable.trial('shot')          // 'shot' | 'punch' | 'stab' | 'fire' | 'blast'
room.testTable.relay()                // puts the table and the page back as they were
```

A trial equips its tool, puts the player in front of the item, aims at its centre and uses the tool: a 9 mm pistol from 2.5 m, the fists and a knife up close, a flamethrower burst from 1.6 m, and a fragmentation grenade set off just behind the item (`DEFAULT_TRIALS`; `testTable: { trials: { shot: { weapon: 'rifle_5_56' } } }` changes one). What happens goes to the log like any other hit. With the UI on, the **Test table** panel (between the inspector and the log) has the group, the pages, a search that lays the page of an item, the items on the table (a click picks one) and a button per trial plus **Put back**.

`room.measure(itemId)` gives the width (x), depth (z) and height of a catalogue item's model at rotation 0, in metres (built once and kept; null for an id the catalogue does not have), without putting it in the room. The test table lays its rows by it, and an area that packs pieces of several modules side by side (the example's house and yard on tables, `?area=house_tables`) lays them by it too.

## Models of thrown and placed explosives

The room knows the arsenal's ids, not the weapons' models. `projectileModel({ weapon, explosive, kind })` (`kind`: `grenade`, `molotov`, `rocket` or `charge`) is the host's hook: it answers `{ model, axis? }` (`axis`: the length of the model, default +y; a rocket points it along its flight) or `null`, and the room draws a plain primitive (a sphere, a cylinder, a box) only where it answers nothing. `@adatechnology/game-weapons-three` has one: `projectileModel(THREE, query)`.

## Loading a module

A game module hands the room a `TestableModule` from `@adatechnology/game-contracts` (items, each with an optional `impl` for its own destruction and `animations`, plus scenarios):

```ts
const report = room.loadModule(RENTAL_CARS) // { module, items, scenarios, ok, problems }
```

The items join the catalogue under the module's group and its scenarios become buttons. The contract checks run at once and write one line per result to the log: `checkDestructible` for every item with an `impl`, `checkAnimation` for every clip (`✓ Rental car: destructible contract ok (4 parts...)` or `✗ ...: <problem>`). The animations panel lists the clips of the aimed or held item; `room.playAnimation(clipId)` plays one (poses are offsets from the rest pose, events go to the log and `sound` events to `onSound`). The example (`examples/test-room`) loads the SDK's content modules (the same set as `examples/interactables-test-area`).

## Loading indicator

Anything slow shows a spinner or a bar with a line of text over the room, so the page never looks frozen. `room.loading` (`RoomLoading`) is the component and `room.busy(label, work)` its shortcut: `busy` shows the indicator, waits for it to be painted (a synchronous job cannot paint it itself), runs `work` and takes it down, even when `work` throws. For a job in steps use `const task = room.loading.begin(label, { total })`, `task.step(text, done)`, `await task.paint()` and `task.end()`; tasks nest and the last one to end hides the card. `await room.loading.idle()` resolves when no task is open: the way for a scenario or a test to wait for a rebuild that runs behind the indicator. `room.openAreaAsync(area)` is `openArea` behind it. The text follows the room's `locale`, a room with `ui: false` draws nothing and tells the state through `room.loading.on(...)`.

A module declares what is slow and the room does the rest: `ModuleControl.slow` (an action or a control that takes a third of a second or more) and `TestableItem.slow` (a vehicle) make the room's own panel and catalogue run the press or the spawn behind the indicator (`bench().act/set` and `spawn` stay synchronous for scenarios). A module with a job of its own (a house rebuilt after a seed change) calls `host.loading.busy(...)`. `LOADING_CSS` and `loadingMarkup` are the same card as static HTML, for a page that must show it before its scripts run (the default test room's first frame does). The indicator itself lives in `@adatechnology/game-kit-defaults/world` (`createLoading`, `KitLoading`), so a game shows the same card while it assembles its world; the room re-exports it under its old names.

## How long debris stays on screen

`debris: { fragmentLife, maxFragments, particles }` sets it for the whole room. `fragmentLife` is in seconds (default 12, `0` = forever) or a rule per fragment
(`(fragment, objectId) => seconds`, from its material, size and object). `maxFragments` is the live budget (default 160). `particles` tunes the sprites by kind, for
example `{ dust: { life: [10, 30] }, chips: { life: [60, 120] } }`. Loose pieces stay in the map with collision.

## Blasts shove what is around them

An `explosion` moves the loose items, the heavy furniture that is not fixed, and the bodies of the modules that answer it. One rule, `blastShove` of `@adatechnology/game-contracts`: `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2` away from the centre with some lift, and nothing under `minSpeed`. The room's `blastShove` option sets the numbers (`coupling` 0.02, `maxSpeed` 20 m/s, `lift` 0.3, `minSpeed` 0.3, `falloffPower` 2) for the renderer's pieces and, as `host.blastShove`, for modules such as the characters area, which slide and knock their people down.

## Module bench

The room makes **one** effects world (`game-vfx` and its `game-vfx-three` layer) and steps it once per frame, after the destruction renderer. The destruction
renderer draws into it, every module gets it as `host.effects` (an `EffectSink`: `play({ effect: 'm67', point })`, `catalog()`), grenades and rockets play the
profile of their explosive (`explosive` is on the `explosion` host event), the camera shakes and the screen flashes through an overlay in the container, and the
`particles` metric counts its pools. The same sink is `room.effects`, for what a page builds before its module loads (the vehicle kit's `effects`); `room.vfx` is the
world under it, whose `play` takes an id and a point, so a request given to it plays nothing. Without a DOM nothing is drawn on the screen. `TestRoom.applyCamera()` wraps a host's own `render`; the room's loop does it itself.
`craters: true` swaps the floor for a deformable patch that big explosions dig into.

A module that declares `controls`, `layers` or `metrics` (see `@adatechnology/game-contracts`) gets a bench: `loadModule` checks it with
`checkBench` (a `✓ ... bench ok` / `✗ ... bench broken` line), lends `host.bench` to `attach`, then sends one change per control and layer. The
panel between the animations and the tests shows the active module (the one of the last `openArea`; else the first loaded with a bench, a later module never takes the panel from the one on screen): a
range per number, a checkbox per boolean, buttons (up to four options, no groups) or a select per choice (options with a `group` sit under `optgroup`s), a button per action, the layers, and the
module counters at 4 Hz with a bar when they have a budget (`warn` from 80 %, `bad` past it). A compact line on top shows the room counters
(`fps`, `frame_ms`, `draw_calls`, `triangles`, `objects`, `fragments`, `particles`, `decals`); `fps` uses the real frame time, so slow motion
does not change it.

```ts
const room = createTestRoom({ ..., metrics: ['fps', 'draw_calls'], bench: { state: { lab: params.get('bench.lab') ?? '' }, onChange: (moduleId, encoded) => keepInUrl(moduleId, encoded) } })
room.bench()?.set('size', 2) // clamped and snapped; false for an unknown id, a wrong type or an option not offered
room.metrics() // { room: { fps, draw_calls, ... }, module: { particles: 120 } }
```

The room's explosions take the blast options of `game-destruction` (`createTestRoom({ blast: { shelter: true } })`, `room.blast()`, `room.setBlast({ fragmentHits: true })`); three HUD toggles (Shelter, Fragments, Confinement; Abrigo, Estilhaços, Confinamento) flip them, and the numbers of the last blast show as the room metrics `blast_shelter` (% that reached the most sheltered target), `blast_confinement` and `blast_fragments`, and as a `blast_report` line in the log.

A module can put a **sheet** on the panel (`host.bench.sheet(sheet)`, `BenchSheet` of the contracts): a card with a kicker, a title, a text, facts, steps, colour swatches and a timeline of named segments whose playhead follows one of the module's numeric metrics.
The room also runs the film of the liquids that have one (`createFilmManager` of `game-fluids-three`): a leak of fuel, oil or blood drips into grids on the floor near the camera.

The state is `id=value;id=value` (`encodeBenchState` / `decodeBenchState`); decoding treats it as hostile input. `bench.state` is keyed by
module id, so two modules can share a control id; a module loaded again keeps its live values. The room never touches
`location`: the example page keeps it in `?bench.<moduleId>=`. `fps` and `frame_ms` use the real frame time, even past the 50 ms the simulation is clamped to. Loading a module again detaches the previous `attach` first. Q now reports the new fire
mode (`mode` event) and `shot` events carry `rounds` and `mode`.

Grenades are cooked: hold the button to pull the pin and let go to throw with the fuse that is left (`cook` host events: `start`, `throw`, `burst` when it goes off in the hand; `room.use(hold)` does the same
by script). A charge set down gets a marker (`charge_marker`, a stake with a flag) and, when it waits for a trip wire (the Claymore), the wire is drawn (`charge_wire`) and the charge goes off by itself
when a body (the player, an object of the room) crosses it; whatever was already on the wire when it was set is let through until it steps off. Y only fires the charges for the remote detonator (C4).

## Controls

| Input | Action |
|---|---|
| Click / Esc | capture / release the mouse (without pointer lock: drag to look) |
| WASD, Shift, Space | walk, run, jump |
| 1-0, wheel | pick a tool from the hotbar |
| Left button | use the tool (shoot, hit, flame, heat, throw, work a joint, extinguish, grab) |
| E | what the hand does with the aimed piece: one action (open, use, grab, push) runs at once; more than one opens the choice by priority (open or use before grab, grab before push), the first already picked (E or Enter runs it, the arrows move it). E again lets go of a piece being pushed; with something in hand E drops it |
| R | rotate the held item |
| Right button or G | throw |
| L | sit on the seat aimed at (`seat.keys`, default `['KeyL']`) or get up when seated; hold it (`seat.holdSeconds`, 0.45 s) to lie down where the thing has a `lie` seat |
| U | the action menu (`actionMenu.keys`, default `['KeyU']`; `actionMenu: false` leaves it out): everything that can be done with the aimed piece (sit, lie down, open or close, its own controls from `TestableItem.controls` such as turning a TV on or running a wash, pick up, push only what stands on the floor to be pushed, put in the bag only when the bag takes it now, equip the weapon), each with its own key; a control that cannot run now is greyed with why; a number or a click does it, Esc or U closes it |
| K | kick with the `kick` tool whatever is in hand (`kick.keys`, default `['KeyK']`; also the Kick button and `room.kick()`); a 250 J blunt blow, ten times the punch, that lands from the leg (`kickHeights`, every 10 cm from 0.25 to 0.85 m above the feet, level) on what stands low in front, else where the eye aims |
| , | thumb the hammer of the revolver in hand back for a single-action shot, or lower it (`hammer.keys`, default `['Comma']`); the trigger of a double action still cocks and drops it by itself, and a cocked hammer has already turned the cylinder to the next chamber |
| J | put away what is in the hands (`stow.keys`, default `['KeyJ']`): a pistol or revolver goes to its holster with the hand seen going there, each weapon to the slot the rule lists for it (`rules.hands.weaponSlots`); with the hands bare it draws back what is on the body |
| F | use a fluid item (drink); Z tilt; C fill from the tap; V pour (holding a fluid item); otherwise V toggles 1st/3rd person when a body is set (`setAvatar`), and kicks when there is none (Shift+V kicks with a body too; the `kick` tool whatever is selected) |
| Tab | show / hide the panels |

**What the body does for a control.** The object times what the body does for its use and moves it through the body the host lends (`ItemControlsHost.body`, a `ControlledBody`): the room's (`createBodyActions`) checks the pose can be taken (`blocked`: the object is there, it has the seat), takes it (`begin`: `relieve_sit` sits the body on the object's seat by the room's seating, `relieve_stand` and `plunge` put the player on its feet at the control's spot facing the object with the walk held), draws it with the time the object tells (`step`, handed to the body as `RoomAvatarState.fixture`) and lets it go (`end`: up at the seat's exit). The controls' host also lends the room's liquids to an object: its basin's litres are its fluid container (`setBasin`), what goes over a rim (gathered by the object) splashes on the floor out from its front (`spill`), the loose objects in it are listed (`looseInside`) and what a drain swallows is drawn sliding down into it by the progress the object tells, and leaves the room at the end (`swallow`). The body's sex (`RoomAvatar.sex`, `?body=female` on the room's page) is the body's (`ControlledBody.sex`).

Panels: catalogue tabs (spawn, Clear, Reset all), slow motion 0.25x, time x10, quality select, inspector (material, state, hp, temperature, char, marks, joints, load and stress) and the behaviour log with filters.

## The player's body and the third-person camera

The room is a bare first-person camera until you give it a body. `room.setAvatar(avatar | null)` takes anything shaped like `RoomAvatar` (the room imports no character code):

```ts
interface RoomAvatar {
  root: Object3D
  update(dt: number, state: { speed: number; running: boolean; crouch: boolean; down: boolean; armed: boolean; pitch: number }): void
  hand?(side: 'R' | 'L'): Object3D
  firstPerson?: { root: Object3D; update(dt: number, state: { camera: Object3D; targets: HandTargets | null; stance: string; speed: number; running: boolean; crouch: boolean }): void }
  strike?(clipId: string): number | null
  headElevation?(): number
  falling?(): boolean
}
```

**The first-person view of a fall.** A body that says how high its head faces (`headElevation`, radians from the level) turns the view with it while it is down: at most 25° up and 60° down (a body that does not say it: 60° up on its back, 60° down on its face), never faster than 100° a second, and back to the player's own look once up. It is down while the room's knock has it, or while the body says `falling()` (a fall the room knows nothing of: one that ends face down, from where the player crawls). Lying down by choice is not a fall. `toRoomAvatar(createPlayerAvatar(THREE))` says neither: its view takes the headless limits (60° up on its back, 60° down on its face). Only the first-person view is turned and held to these limits: from the third-person camera the mouse keeps its whole range during a knock (`createPlayer({ atEyesOf })`; the room passes it).

Every frame the room puts `root` at the player's feet turned to where the player looks (the body's front is +z, as the catalogue items'; `rotation.y` is the yaw plus pi) and calls `update` with the ground speed of the player's movement, Shift, `armed` (a firearm is the tool in hand) and the camera `pitch` (radians, positive looking up). `crouch` and `down` are not known to the room: a player module sets them with `room.setAvatarState({ crouch, down })` (`avatarState()` reads them back). `@adatechnology/game-characters-three` has such a body: `toRoomAvatar(createPlayerAvatar(THREE))`.

**Blows on the player.** A module whose bodies strike the player tells the room with `room.strikePlayer({ direction, strength, place? })` (`RoomBodyHit`: the way the fist went, world, 0 to 1, where it landed): in the first person the view jolts along it (3 to 6 degrees by the strength, back in a quarter of a second: `BLOW_JOLT`; a blow that folds the body, `fold: true`, one to the stomach, jolts it down: `blowJoltOf`), the edge of the screen flashes, the body plays its hit reaction (`RoomAvatar.hitBy`), and the blow is counted (`room.playerHits`) and logged (`player_struck`). A body with a bare-handed guard (`RoomAvatar.guard(on)`) gets the right button while the hands are empty (no item, no weapon or tool): held, the guard is up; with something in the hands the right button throws as before. A page adds its own keys to the help (F1) with `room.addKeyHelp(text)` (answers what takes them off). A module's body that lays the player out (a knockout in a fight) calls `room.knockOutPlayer({ away, lieSeconds, blackout? })` (`RoomPlayerKnock`): the view falls to the floor where the player stands (a `Knock` floored where it stands: on its back when thrown back, on its face when thrown forward), the controller does not walk, and after `lieSeconds` it gets up; with `blackout` the screen goes dark while the view lies, in the first person only (0.9 black in 0.6 s, back in 0.8 s as it rises: `room.playerKnockout`), logged `player_knocked_out`; with `longer` the knockout on now lasts that much more and is not logged again. `room.standPlayer()` ends it early, when a blow finds the body nearly up and puts it on its feet.

**Pushing furniture.** Against a piece that stands on the floor, with bare hands, a tap on E grabs as ever and holding E fills a ring around the crosshair (longer the heavier). Then W pushes, S pulls, slower with the mass; letting go ends it. Before each step the volume of the piece is swept (`world.sweepBox`) against everything and the arena: at an obstacle the piece and the player stop and the player strains, and a piece too heavy for the player (`RoomOptions.push`, `FurniturePushRules` of game-player) never moves. A piece lower than a table is pushed from above, bent over it. Scripted: `room.push`. Try it: `?scene=push` in the example.

**Kicking what lies at the feet.** A light piece (under 6 kg) the walk reaches at the feet is kicked as two bodies colliding: the player's mass (`playerMass`) against its own along the line to its centre of mass, with the restitution of a shoe on it (0.5), an impulse (1 + e) m M / (m + M) times the speed they close in at. A can leaves at about 1.5 times the walk and rolls on; one lower than a step (a can, a bottle) is not leaned on by the walk and does not stop it. Each kick writes a `kick` line (mass and impulse).

**Opening by hand.** A tap of E on a leaf (a part an `open_*` clip of the item moves: furniture doors, drawers and lids, vehicle doors, hood and trunk) opens it, and E again closes it; looking into what an open leaf opened, E closes that leaf. The player steps up to the handle, the body's hand goes to the free edge of the leaf (a drawer by its front) through the same `reach` as a held tool, in both views, pulling while the handle is within the arm's reach (the arm bends, the body leans back) and letting go at the limit, or, for a leaf that goes away, shoving it on with the palm on its face (`push` phase of `RoomAvatarState.door`) and letting go; the leaf then finishes on its own and the hand never stretches after a handle out of reach. A door that swings into the player makes the player step back. The leaf swings along the item's own clip at a speed set by its mass, its sweep tested against the world (`world.sweepBox`) and the arena: it stops at what is in its way with a knock. A locked leaf (`room.lockLeaf`) only rattles. Latch, hinge creak, the leaf meeting the frame and the rattle play by material. Holding E still pushes the piece. Scripted: `room.useLeaf`, `room.leafOpening`, `room.leaves`, `room.door`; the numbers are `RoomOptions.doors` (`DoorUseRules` of game-player). A module that moves its own leaves (the doors of a house) asks for the same hand and body with `host.reachFor`. Try it: `?scene=doors` in the example.

**Hands and strikes.** The body is the only set of arms, in both views: the room hands its hands where the tool in them asks them to be (`reach`, every frame after the modules' frame hooks) and an avatar may answer `strike(clipId)`. The hand targets come from the module that places the tool (`host.setHandTargets(source)`, `HandTargets` of `@adatechnology/game-contracts`: world-space poses of the right and left hand plus the grip closure and the size of the hands), else from the carried item, else null; the stance is `hold` when there are targets, else `handStances[toolId]` (default `{ fists: 'fists' }`) or `relaxed`. A melee strike (`fists`, `shove`, Shift+V kick) no longer lands at the click: the room calls `avatar.strike(strikeClips[toolId])` (default `{ fists: 'punch_right', shove: 'shove_two_hands', kick: 'front_kick' }`), which plays the clip on the body (in both views) and answers the seconds to its impact, writes a `strike` line to the log, and calls the existing `meleeUse` at that second with the aim read again. The left click with bare hands (`hand`, the default tool) punches too (E or the right button grab). Punches alternate hands, right first (`punchHand`: `alternate`, `left`, `right`; `punchTools`, default `['hand', 'fists']`): the room calls `strike(clip, { hand })` and logs the hand, as the kick does with `kickLeg` and `{ leg }`. A **strike combo** is an ability the page gives (`strikeCombo`, such as `PUNCH_COMBO` of `game-characters-people`: jab, cross, hook, uppercut): while it is on (N, its button, `setStrikeCombo(true)`, `strikeComboOn`) each blow of its tools plays its next step (`{ clip, hand }`) and a pause longer than its `reset` starts it over; off, the tools strike as usual. The strike line carries `combo` and `step`. A click of the bare hands or of a punch or combo tool (`fists`) while a punch plays is kept and thrown in the window of that punch (its contact by default, `createStrikeChain` of game-player; the pause of `reset` is counted from `strikePhases(...).end`): the first click counts, the rest are let go, a held button does not repeat into it, a click the tool's own rate refuses waits for it, and a kept click is let go while the player is down, seated or on a ladder; a body that answers `lead()` 'R' (southpaw) throws the combo's steps with the other hands. The room's page (`examples/test-room`) starts with `PUNCH_COMBO` on (`?combo=0` off), so its first punch is the left jab, not the right one. A tool without a clip, or an avatar that answers null, keeps the instant blow; a strike pending blocks the same tool. `toRoomAvatar(createPlayerAvatar(THREE))` already gives all of it .

`room.setCameraMode('first' | 'third')` (option `cameraMode`, property `cameraMode`, event `room.on('camera', fn)`; every change is a `camera` action in the log). V toggles it when a body is set. In `first` the body is hidden; in `third` it is shown, the camera stands over the shoulder, and a carried item rides `avatar.hand('R')` instead of the camera frame. Option `thirdPerson` changes the view; the defaults are the team game's shoulder camera (`zombiada-modo-livre.html`, `cameraUpdate`, line 76546): `back` 3.8 m, `side` 0.9 m to the right, `up` 1.95 m (`crouchUp` 1.4 m), `lift` 0.1 m, three probe rays (`probes` 0 and +-0.2 m) that pull the camera in `margin` 0.3 m short of a wall (never closer than `minDistance` 0.2 m) and let it out at `recover` 4 per second.

The simulation always sees the eye: tools, grabs, scripted walks and the listener work as in first person. Only the render moves the camera (`applyCamera()` does it, a host that renders by itself calls it around its `render`). A shot or grab leaves the eye toward the point the camera ray hits, so the crosshair stays true.

## Log format

One JSON object per line (`log.toNDJSON()`, "Baixar NDJSON"):

```json
{"seq":1,"t":0,"channel":"action","type":"spawn","text":"Spawned Steel sheet with stand at (0.0, 0.0, -4.0)","objectId":"steel_sheet_1","itemId":"steel_sheet","data":{"position":[0,0,-4],"movable":false,"massKg":43.6}}
```

`channel` is `action`, `event` or `check`; `t` is room time in seconds; `data` is machine-readable. `log.toText()` gives the plain-text version and `log.entries({ type, objectId })` filters.

## Scenarios

`room.scenarios` lists them; `room.runScenarios(list?)` resets the room, runs each one deterministically with `step(seconds)` instead of rendering, and returns
`{ passed, failed, results: [{ id, name, ok, checks: [{ label, ok }] }] }`. 21 ship with the package (bullets vs steel, concrete and glass, hammer, shotgun, kick, screwdriver,
fire and torch, gas bottle, bottle drop, thrown chair, coffee sips and spills, jerrycan leak, fuel fire, columns and a roof, extinguisher). Open the example with `?scenario=all` to run them.

### Inside a claude.ai Artifact

An Artifact page cannot use `<a download>` or blob links. When `globalThis.claude.use('downloads')` resolves, `log.download(format)` offers the file through that capability (the NDJSON goes out as `test-room-log.ndjson.txt`, since `.ndjson` is not on the allowlist) and a declined save writes an `export_cancelled` line to the log; otherwise it falls back to the blob link. **The artifact page must declare the `downloads` capability.** "Copy JSON" falls back to selecting the text in a textarea when `navigator.clipboard` is missing.

## Português

Uma sala de testes em primeira pessoa para three.js. Você passa o seu catálogo de objetos, anda, atira, bate, queima, corta, arremessa, bebe café e
derrama líquidos, e lê o que aconteceu em linguagem simples no registro de comportamento (também exportável em JSON, NDJSON ou texto). Os cenários
automáticos conferem o resultado e gravam aprovado/reprovado no mesmo registro. Use `locale: 'pt-BR'` para textos em português.

Um módulo que declara controles, camadas ou contadores ganha um painel de bancada genérico; o estado vai para a URL do exemplo (`?bench.<idDoMódulo>=`) e
`room.bench()` / `room.metrics()` dirigem e leem a bancada por script.

Corpo do jogador: `room.setAvatar(corpo)` põe um corpo (qualquer objeto no formato `RoomAvatar`) nos pés do jogador; `room.setCameraMode('first' | 'third')` e a tecla V alternam entre 1ª e 3ª pessoa (câmera sobre o ombro com os números do jogo da equipe, puxada para perto de paredes). `room.setAvatarState({ crouch, down })` deixa um módulo de jogador agachar e derrubar o corpo. Com corpo, V alterna a câmera; K (ou Shift+V, o botão Chute e `room.kick()`) chuta com qualquer ferramenta na mão. Em primeira pessoa o corpo pode trazer braços e mãos (`avatar.firstPerson`) que seguram a arma onde o módulo manda (`host.setHandTargets`): mão direita no punho, esquerda no guarda-mão, as duas na pistola, esquerda ao carregador na recarga; sem nada na mão ficam relaxadas, e `fists` levanta os punhos. Soco, empurrão e chute tocam o clipe (`avatar.strike`, opção `strikeClips`) e o efeito só acontece no instante do impacto, não no clique; um golpe pendente bloqueia a mesma ferramenta.

## Known limitations

The quality select does not recreate the destruction renderer; it only changes the room's own settings. Unit tests use an injected stub renderer (no WebGL).

## The player shoved

`room.shovePlayer({ away, distance, seconds, strength })` moves the player's body away along `away` (a smoothstep through `moveBy`), jolts the view back and sways it (`turnBy`); `room.playerShoves` counts them. A module's player slot (`shoved`) calls it when a body shoves the player. `planted: true` keeps the keys from walking while it lasts (a blow struck with the feet on the floor). The fall that follows a strong shove is the module's (`knocked`).
