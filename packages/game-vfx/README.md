# @adatechnology/game-vfx

Visual effects with no renderer, deterministic and testable in Node. It knows nothing about any game: the host gives it a camera position and a clock,
calls `update(dt)`, and reads plain pools (`puffs`, `sparks`, `glows`, `chunks`, `shocks`, `rings`, lights, marks) that a renderer draws (see
[`@adatechnology/game-vfx-three`](../game-vfx-three)).

It is a literal port of the Explosion Lab of the effects team: the layer compositor (`blast`) and the simulation loops, with the same draws from the
same seeded stream in the same order, so the same seed gives the same explosion.

- **Layers of an explosion**, in the Lab's order: flash and light, fireball that cools into smoke, the explosion's own smoke, shock wave (it pushes the
  smoke it meets), low dust, shrapnel and embers, glowing debris, then marks on the ground (scorch, crater with a dented ground field and rim rocks),
  mushroom cloud, lingering fires. Six layers can be turned off one by one (`flash`, `fire`, `shock`, `smoke`, `shrapnel`, `mark`).
- **Pools** (`OrderedPool`): live records in the order they were added, reused instead of allocated, compacted in place. A full pool drops the oldest
  record (chunks drop a resting one first).
- **Random** (`lehmer`, `lcg`, `streamFor`): `randomMode: 'per_event'` (default) gives each explosion a stream of its own seed, so a LAN client repeats the
  visual from a few bytes whatever else is playing; `'shared'` uses one stream for everything, like the Lab page (the goldens).
- **LOD and cap**: `LOD_GAME` (15 / 40 / 80 m, scales 1 / .5 / .2 / .1, default) and `LOD_LAB`; the game's area cap (the 7th explosion within 40 m in 4 s
  is made at 0.3, `AREA_CAP_GAME`).
- **Screen** (`screen()`): shake, flash (the flash grenade blinds only who is near), and the Workshop's white, red, sides, chroma, desaturation, gas and beat,
  with the same decays.
- **Budgets**: `PROFILES` (`high` bench and goldens, `medium` game default, `low`), `EVENT_BUDGET` (400 particles, 40 debris, 4 + 2 lights) and
  `estimateCost(def)` (the number of the Lab's effect sheet).
- **Side requests** (`onRequest`): what an effect cannot do alone. `crater` (dig a ground you own), `blast_front` (glass, characters, with `speed` 340 m/s so
  the host delays by distance) and `ignite` (characters inside the radius catch fire).

```ts
import { createGroundField, createVfx, LOD_LAB } from '@adatechnology/game-vfx'

const vfx = createVfx({
  seed: 42,
  profile: 'high',
  lod: LOD_LAB,
  ground: createGroundField(), // optional: craters dig it, bouncing things read it
  explosions: myExplosions, // Record<string, ExplosionDef>; the 16 of the Lab arrive with the catalogue
  onRequest: (request) => host.handle(request),
})
vfx.setCamera([10, 6.5, 14])
vfx.explosion('m67', [0, 0.1, 0], { seed: 7 }) // or { direction: [1, 0, 0], scale: 2, delay: 0.5 }
vfx.fire({ point: [2, 0, 0], radius: 1.4, life: 7 })

// every frame
vfx.update(dt)
render(vfx.pools(), vfx.screen())
```

`explosion` answers a handle (or `null` for an unknown id), `stop(handle)` ends a fire, `clear()` takes everything away and restarts the clock, `stats()`
reports what is alive, what the last explosion made, the scale it was made at and the seconds since.


## Workshop recipes, sprites and event effects

`vfx.play(id, point, { direction?, normal?, seed?, param? })` plays one of the **39 recipes of the Workshop of VFX** (the 36 of the first pass and the weather ones: `rain_and_puddles` three intensities, `fog_and_ash`, `headlights_in_rain`; the rain lives in `workshop().rain`, a `RainField` that `game-weather-three` also drives) (blood by infection age, headshot,
dismemberment, bloater cloud, scream, muzzle flashes by weapon, impact by material, glass, doors, collapses, fires, cars, the screen effects) into the
Workshop pools (`vfx.workshop()`: additive and normal sprites, streaks, physics debris, decals, rings, flash and fire lights, screen state). The recipes
are **data** (`WORKSHOP_EFFECTS`, `EffectDef`: a small language of expressions and steps) that a runner executes in the page's own order of random draws,
so the goldens (`tests/workshop-golden.test.ts`, 162 assertions over 54 runs) replay the recording of the page. `param` picks the variant of a recipe by
index or id (`'fresh'`, `'ak'`, `'concrete'`); `anchor` and `heading` of the recipe place and turn it at `point` and `direction`; `seed` makes it
repeatable on a LAN client. `patchEffects(base, changes)` tunes, adds or removes recipes like `patchExplosions` does.

The Workshop also keeps **solids**, not only sprites: the `mesh` step spawns a `MeshSpawn` (cone, open cone, sphere or icosahedron with its segments, additive or lit
material, a place and a turn inside a group, a scale ramp, growth, drag, gravity, spin and a fading opacity) into `workshop().meshes` (`MeshPool`), aged each frame in
the order of the gallery's `Particles`. `play` can also take the thing's whole turn (`orientation`, a unit quaternion, pitch and roll included, instead of the turn
about the vertical axis `direction` gives) and named numbers (`values`, read with `variable(name)`). `VIEWMODEL_EFFECTS` use all three: the first-person muzzle flash
(`viewmodel_muzzle_flash`: an open cone, four small cones and a core for 55 ms, a light that holds, six spheres of smoke), `weapon_smoke_puff`, `launcher_backblast` and
`flame_jet`, written in the weapon's own axes (x along the barrel) with the Arsenal gallery's numbers and the order it drew them in. With `track` (a function
answering where the thing is now, asked every frame) an effect rides on the thing it belongs to: its grouped pieces and its light keep their place on it (a muzzle
flash stays on the muzzle the view turns), and the smoke it throws stays in the air; `world.follow()` puts them where the thing is after the frame moved it.

Two emitters ride on a round in flight by `track` and stop when it answers `null` or on `stop(handle)`: `smoke_trail` lays the world's 3D smoke along the path (a
sustainer motor; past every 160 puffs the spacing doubles and the puffs are born as much wider, so the trail stays a line) and `tracer` makes a burning tracer a hot
point with a steady light for `values.life` seconds (its halo never shrinks under 0.01 rad of the view, `Glow.minAngle`, so it still reads at 1 km).

`vfx.burst(kind, point, normal, count, speed?)` and `vfx.spawn(kind, point, velocity)` are the **sprite kinds** that destruction, fluids and weapons share
(debris, sparks, ash, steam, drips, leaks...: `data/sprite-kinds.json`, `patchSpriteKinds`), with `onLand(owner, ...)` to hear where a drop touched the ground.

`effectForEvent(event)` maps the destruction events to effects (`data/event-effects.json`): `spall` plays `impact_<material>`, the stages
`stage_crack_<family>`, `breach_dust_<family>` and `collapse_dust_<family>` (and a collapse `collapse_dust_<family>`), `expose` `rebar_expose` (concrete
chips and rust), a fracture of glass `glass_burst`; `muzzle_*` and `casing_*` are the weapon slices. The family is the `material` of the event
(`DEBRIS_EFFECT_FAMILIES`: `wood` splinters, `masonry` chips and dust, `glass` shards, `metal` sparks and no dust, `soft` flakes, `soil` clods and dust), and
the host draws them in the colour of the material that broke by passing `values: { debrisColor, dustColor }` to `play`. A stage with no family plays nothing.
`GAME_EFFECTS`
is the recipes plus these, what a world plays by default. Texts of every recipe (name, cost, when, look, budget, network) are in `locales` (`en`, `pt-BR`).

## Vehicle effects

`VEHICLE_EFFECTS` hold the glass of a car by its kind (`vehicle_glass_chip`: dust and grains off a laminated pane that cracks and stays; `vehicle_glass_shatter`: the glints and dust of a tempered pane letting go, whose dice the vehicle throws itself; never `glass_burst`, the shards of a shopfront) and
`VEHICLE_EFFECTS` write the Garagem's recipes around a car: `vehicle_fire` and `vehicle_exhaust` (`engine_smoke`), `vehicle_leak` and `vehicle_leak_ignited` (`fuel_leak`). A normal bullet through a tank only leaks, so
`vehicle_leak` is the page's pool and drips without the fire and the explosion (`FUEL_LEAK_ONLY`: the same `decal` and `emit` steps); `vehicle_leak_ignited` is the whole sequence (the spark, the fire running along
the pool to the tank and the blast at 7.2 s), played when the leak catches fire.

## Water: rounds and blasts on water

`createWaterEffects({ levelAt, limits, seed })` draws what a round or a charge does to water, renderer-free (`createWaterEffectsLayer` of game-vfx-three draws it).

- `shot({ point, direction, profile, speed, depth })`: the splash of a class of round where it meets the surface. The classes are data
  (`WATER_SHOT_PROFILES`, `patchWaterShotProfiles`): `rimfire`, `pistol`, `magnum`, `rifle` (5.56, 7.62x39: a tall thin spout, many fast drops),
  `battle_rifle`, `sniper` (.338, .50: a tall wide column, a wide ring), `buckshot` (a small spout and a lot of shallow foam per pellet), `birdshot`,
  `slug`, `arrow`, `fragment` and `object` (a thrown thing falling in). `WATER_SHOT_BY_CALIBER` gives the class of every calibre of `game-weapons`;
  `waterShotClassOf` classes an unknown round by mass and speed. A round below `ricochetBelowDeg` skips off (`plan.ricochet`: the new direction and
  the share of speed kept) with a low spout leaning its way; a steeper one throws a column, a crown of drops, rings and foam, and leaves a trail of
  bubbles that stops where it is spent (`slowing`: metres to lose 1/e of its speed) or at the bed.
- `blast({ point, level, depth, explosive | tnt, kind })`: a charge by Hopkinson scaling (lengths go with the cube root of the TNT): the tallest column
  a little under the surface, a lower one and the fireball at the surface, a dome of white water and a boil of bubbles deep under (`plan.underwater`:
  no fireball), only the shock ring and spray high over it (`airburst`); a shallow pool cannot throw a full column. Every blast sends a fast shock
  ring, three wave crests, a rain of drops that falls back and rings where it lands, mist and a slick of foam; a fragmentation charge at the surface
  peppers the water around. `WATER_BLASTS` (TNT and kind of each explosive of `game-weapons`) and `WATER_BLAST_KINDS` (`brisance`, column width,
  fragments, mist) are the data.
- `waveAt(x, z)`: the height and the push (m/s) of the waves there, for what floats and for a body standing in the water.
- Every record has a life and every pool a limit (`WATER_LIMITS`, `limits`); far from the camera (`setCamera`, `LOD_GAME`) fewer drops and bubbles
  are made. `levelAt` keeps rings, foam and waves inside the water (they stop at the shore) and rings only the drops that fall back on water.

## Closed spaces (a shut car keeps the smoke out)

`world.enclose(id, { center, halfSize, orientation, openings, leak })` declares a closed space: a turned box the smoke, dust, steam and gas do not
cross. It works on all three particle systems: the puffs (kinds smoke, dust and gas; not blood or bile), the sprite kinds marked `carried`
(`smoke`, `dust`, `steam`, `ash` and `fire`: a flame is burning gas) and the Workshop's light sprites of both blends (`g` under 3; embers and drops fall
and are not held). A step that would cross a wall is put back on the
wall and slides along it; it passes only inside an opening (an opening with a `rate` passes that share per second of what presses on it, like a
bullet hole), or through a closed wall at `leak` per second (the gaps of a shut door). What starts inside stays inside. A puff stops about a third
of its size off a wall it is outside of, so its edge does not show through the glass. Held inside, it stays half its size off the closed walls
(`ConfineMove.inner`), so a flame under a roof does not show over it; it leaves freely by a plain opening, and through a rated gap it is outside the
wall at once. A space whose roof is not flat gives its line as `ceiling` (heights over the centre at equal steps along the box's x: a car's roof
coming down to the windshield): what is in the box over that line is outside the space. Call `enclose` again each time the space moves or opens;
`enclose(id, null)` ends it, and `clear()` keeps the spaces (they are the scene, not effects). The same shape is `Enclosure` of the contracts,
and `game-vfx-three`'s renderer forwards `EffectSink.enclose` here.

`world.solid(id, query)` hands the effects the host's solid world (`VfxSolidQuery`: does this step of a particle go into something solid, and
where, with which normal). The carried smoke, dust, steam and gas of every pool stop at it and slide along, and an explosion's smoke is born on
the blast's side of it: a puff thrown across a wall is put back on the near face. A hole in the solid is no solid, so the smoke goes through a
hole a blast opened and nowhere else. `game-destruction-three`'s renderer declares its destruction world here (`world.raycast`, which passes
where units were taken out); `solid(id, null)` ends it. Each step says whether it meets the bodies the host moves about (`ConfineMove.bodies`): a particle that lives less than `BODIES_MIN_LIFE` (1 s) or is smaller than `BODIES_MIN_SIZE` (6 cm) does not (`meetsBodies`: the fire's tongues, ash, a chip's trail, a thin chip), and the destruction world then leaves the vehicles out of its ray; the rest meet a vehicle at its proxy, never its drawn surface.

## Install

```sh
pnpm add @adatechnology/game-vfx
```

Browser without a bundler (the global is `GameVfx`):

```html
<script src="https://unpkg.com/@adatechnology/game-vfx/dist/index.global.js"></script>
<script>
  const vfx = GameVfx.createVfx({ seed: 1 })
</script>
```

## Port invariants

Each one has a test: pools iterate in insertion order and compact in place; every puff draws its seed even when the caller gives one; chunks draw
rotation and spin first and a hot one adds a halo drawn after; due timers run from the last added to the first; colours are converted once, at spawn;
no pool grows past its profile. The goldens (`tests/team-golden.test.ts`) replay the Lab's 16 scenes against a recording of the page.
