# @adatechnology/game-vfx-three

The three.js renderer of [`@adatechnology/game-vfx`](../game-vfx). It draws a `VfxWorld` with the shaders of the Explosion Lab and lends the host an
`EffectSink` (`@adatechnology/game-contracts`) so modules ask for effects by id without bringing particles of their own.

- **Puffs**: one icosahedron instance each, faceted, with the five-band posterised heat ramp, the noise dissolve and the banded light of the Lab
  (shader verbatim; the only change is the r160 `colorspace_fragment` chunk). **Shrapnel** streaks, additive **halos**, the **shock** shell and the dust
  ring on the ground, glowing **debris** (two instanced meshes, rocks and plates), the **blast lights** and **fire lights** as point lights.
- **Marks**: scorch, dirt, rim rocks and blood as meshes. A scorch or dirt mesh conforms to the ground as it was when the mark was made, so craters
  and marks agree. `createGroundPatch(THREE, { field })` is the Lab's 60 m patch as a mesh that follows a `GroundField`.
- **Screen**: `overlay` puts the Lab's white flash (`mix-blend-mode: screen`) and the Workshop's white, red edge, sides and gas tint inside your container.
  `applyCamera()` shakes the camera for the render that follows and answers the function that puts it back.
- **Solid particles**: the Workshop's `MeshPool` (cones, spheres, icosahedra: the first-person muzzle flash and smoke) is drawn as one three.js mesh each (`workshop-meshes`), with the geometry, flat or lit material, blending, turn and scale the particle says; the geometry and the material go with the mesh.
- **Workshop layers**: what `world.play` fills is drawn too, made when the first recipe plays: the two sprite systems with the page's soft-point shader, streaks,
  500 instanced debris boxes, the decals (wet and dry), the expanding rings and the flash and fire lights. The Workshop's rain (`engine.rain`, up to 4 000 streaks, `workshop-rain` line segments) is drawn too; `game-weather-three` drives it. The Workshop's screen state joins the overlay (the
  stronger value of each field). The lens blobs and the post-processing the page paints on a 2D canvas are not drawn yet.
- **Bench module**: `createVfxTestModule({ locale })` (id `vfx`, group `effects`) for `game-test-room`: pick an explosion or a recipe (listed by team), its variant,
  replay or auto replay, distance, LOD band, quality and six layers (`show_puffs`, `show_sparks`, `show_glows`, `show_debris`, `show_shock`, `show_sprites`),
  with the sheet of the effect, a timeline whose playhead follows the effect's clock, and the counters against the budget (particles 400, debris 40, lights 6).
  It plays through `host.effects`, or into a renderer of its own when the host lends none.
- Lights use the raw colours of the Lab and are multiplied by `lightScale` (default `Math.PI`: r155+ lights are physical, the Lab's r128 ones were not).

- **Water**: `createWaterEffectsLayer(THREE, effects)` draws a `WaterEffects` of game-vfx with four instanced meshes (one draw call each): the rings, shock
  rings, wave crests and foam on the surface, the drops, bubbles and mist as sprites facing the camera, and the columns (a ragged open cone that leans
  and flares) and the domes of thrown water. Add `layer.group` to the scene, call `sync()` after `effects.update(dt)`, `dispose()` frees it all.

```ts
import * as THREE from 'three'
import { createVfxRenderer } from '@adatechnology/game-vfx-three'

const vfx = createVfxRenderer(THREE, { scene, camera, overlay: container, vfx: { profile: 'high', seed: 1 } })
vfx.play({ effect: 'm67', point: [0, 0.1, 0], seed: 7 }) // EffectSink: a handle, or null for an unknown id

// every frame: steps the world, redraws, then render with the shake around it
vfx.update(dt)
// ...the frame moves the things (the gun posed, the view turned); a flash played with `track` is put on this frame's muzzle
vfx.present()
const restore = vfx.applyCamera()
gl.render(scene, camera)
restore()
```

Pass a `VfxWorld` as `vfx` to share one world between renderers (the test room does): the renderer that owns the loop calls `update`, nobody else.
The halos, puffs, sparks and sprites hold what lies past the camera's far plane (the world's view distance) just inside it (`KEEP_PAST_FAR`): a burst or a tracer in
the sky draws however far it is, over the sky dome and behind anything of the world nearer.
`configure({ lod_band: 'auto' | 'near' | 'middle' | 'far' })` forces the scale, `configure({ quality: 'high' | 'medium' | 'low' })` thins the recipes and `configure({ layer_puffs: false })` hides a layer (`puffs`, `sparks`, `glows`, `debris`, `shock`, `sprites`). In Node (tests) pass `createCanvas` so the marks can draw their textures.

### The look of fire and smoke (`puffLook`)

Every flame, fireball and puff of smoke (a blast's, a hearth's, a burning part's, a car's, a molotov's) is drawn by one puff layer, `vfx-puffs`. Its look is set by options, never by a second layer or a per-source flag:

| Option (`VfxRendererOptions.puffLook`, type `PuffLook`) | Default | What it does |
|---|---|---|
| `flameOpacity` | `1` | How much of what is behind a flame (the hot part of a puff) it hides, 0..1. |
| `smokeOpacity` | `1` | The same for the smoke (the part that is not hot), 0..1. |
| `writesDepth` | `true` while both are `1`, else `false` | Whether the puffs write depth. A translucent look makes the material transparent; the puffs are not sorted by distance, so it blends in pool order (fine for thin smoke, approximate close to the camera). `true` with a translucent look hides what is behind each puff. |
| `detail` | `1` (faceted), `2` (soft) | Subdivisions of each puff's icosahedron, 0..4: 0 is 60 vertices, 1 the Lab's 240, 2 is 540. |

`puffStyle: 'faceted' | 'soft'` stays the shader choice (the Lab's default is `faceted`; `soft` keeps its own alpha and takes only `detail`). The defaults are the faceted 3D standard of the Lab. `LIGHT_SMOKE` (`{ smokeOpacity: 0.5, writesDepth: false }`) is the preset of checklist 10.16, light translucent faceted smoke over opaque flames: `createVfxRenderer(THREE, { scene, camera, puffLook: LIGHT_SMOKE })`, or `createKitWorld(THREE, { fireLook: LIGHT_SMOKE })` from `game-kit-defaults`.

## Install

```sh
pnpm add @adatechnology/game-vfx-three three
```

Browser without a bundler (the global is `GameVfxThree`; load three.js first):

```html
<script src="https://unpkg.com/@adatechnology/game-vfx-three/dist/index.global.js"></script>
<script>
  const vfx = GameVfxThree.createVfxRenderer(THREE, { scene, camera })
</script>
```
