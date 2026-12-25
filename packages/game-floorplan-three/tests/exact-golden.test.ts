import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionWorld } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { engine } from '@adatechnology/game-floorplan'
import { register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerRural } from '@adatechnology/game-floorplan-rural'
import { exactSnapshot } from '@adatechnology/golden-tool'
import { describe, expect, it } from 'vitest'

import type { HouseDestruction } from '../src/destruction/types'
import { buildSpecimenMeshes, DEFAULT_SPECIMENS, specimenSpec } from '../src/test-area/specimens'
import { fakeDocument } from './helpers/fake-document'
import { HOUSE_VEGETATION, THREE, TEMPLATES, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

/**
 * Every bit of the houses: the seven templates of the Visor in both qualities and two seeds, at night, cut, one mesh per piece, without terrain
 * and perimeter, a building floor, the abandoned and fortified states, a breached wall and a spalled slab (the destruction renderer's scene too), and the
 * test area's specimens. Recorded on the old path (three's own geometry constructors) before the move to game-shapes, so the move cannot change
 * a byte. `UPDATE_EXACT=1` rewrites it.
 *
 * Recorded again (owner's approval) after PR #836, which changed what a house with a gas stove draws at the rough-in: the copper line is a run of its own in
 * its chase (`gas_pipe`), the stove stands off its wall for the one hose the kit builds, the drains inside a wall lie in chases, and the bed and ground slab are
 * split round the trenches (`backfill`). The 30 cases are the houses of those templates and the destruction scenes; mercado, farmacia and the specimens did not change.
 *
 * Recorded again after PRs #835 and #839: #835 lays each roof patch as a thin slab on its own row up the slope, cut along the drawn planes (the four specimens
 * with a roof and the destruction scenes); #839 routes the drains clear of the structure (every house, the destruction scenes). Only `house_barraca` did not change.
 * The five `apartamento` and `apartamento_novo` cases of seed 1 again after PR #851, which plans the drains of a house together, clear of furniture and lamps.
 *
 * Recorded again after PR #848, which stands the ridge of a gable roof on posts: the four specimens with one draw one object more per post (portico and
 * inteira 11, wood frame 14, tronco 6, the `ridge_post_*` of their structures). Nothing else changed.
 *
 * Recorded again when the eave boards, gables, gutters, hip caps, outbuilding covers and every ceiling fitting came to be pieces of the house (the drawn-is-solid
 * guard): the drawn geometry of the 28 template houses is byte for byte the same; what changed is which piece each vertex range names.
 *
 * Recorded again (owner's approval) when the planter plants came to fit inside their bed: 21 cases (casaA, sobrado, media_terrea_moderna and breach, fracture, spall
 * of the sobrado) change only the positions of the three planter meshes (`veg/wood`, `veg/foliage`, `veg/flowers`): same vertices, objects and materials.
 *
 * Recorded again when a rafter of the structure came to be the beam laid on its slope instead of the box from the eave to the ridge's height round it (shots
 * from above met that box before the tiles): the four specimens with a roof draw their rafters from the spec, so only the rafters' meshes moved; same objects.
 *
 * Recorded again when the blocks a blow throws off a member's bars came to leave the bond zone round each bar on it (game-destruction `bondShells`): only
 * `destruction/fracture` changed, the lumps on the bared bars of its broken members drawn (six objects more).
 * Recorded again when the weight a column cast in blocks carries through a place came to be that of its blocks still standing over it (game-destruction
 * `standingAbove`): only `destruction/fracture` changed, as many objects.
 * Recorded again when the intact parts of a house came to be children of a few static compounds, not a body each (`EngineStatics`): the debris of the three
 * `destruction/*` scenes meets other bodies in another order and lands elsewhere by a few bits; as many objects, the houses unchanged.
 * Recorded again when a contact on a rounded corner came to be taken on the rounding, a flat one on the seam of two ground tiles to keep its face, and the parts that are round
 * to roll about their foot (game-physics-jolt): only the three `destruction/*` scenes, the poses of what broke loose and the particles drawn with it; as many objects.
 */
const FIXTURE = join(process.cwd(), 'tests/fixtures/exact-floorplan.json')

type Root = { traverse(f: (o: unknown) => void): void }
const cases: Array<[string, () => Root]> = []
const house = (template: string, seed: number, build: Record<string, unknown> = {}, state = 'normal'): Root => houseOf(planOf(template, seed, state), {}, build as never).house.group
for (const template of Object.keys(TEMPLATES))
  for (const seed of [1, 3])
    for (const quality of ['high', 'game'] as const) cases.push([`house/${template}:${seed}:${quality}`, () => house(template, seed, { quality })])
cases.push(['house/casaA:3:night', () => house('casaA', 3, { night: true })])
cases.push(['house/sobrado:3:cut', () => house('sobrado', 3, { cut: true })])
cases.push(['house/sobrado:3:pieces', () => house('sobrado', 3, { pieces: 'meshes' })])
cases.push(['house/casaA:1:bare', () => house('casaA', 1, { terrain: false, noPerimeter: true, quality: 'game' })])
cases.push(['house/apartamento:1:floor2', () => house('apartamento', 1, { building: { floors: 4, floor: 2, unit: 1, showBuilding: true } })])

const destroyed = (hit: (s: { world: DestructionWorld; d: HouseDestruction; centre: (id: string) => [number, number, number] }) => void): Root => {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house: built } = houseOf(planOf('sobrado', 3), { destruction: world, destructionRenderer: renderer })
  scene.add(built.group)
  const d = built.destruction
  d.activate()
  const centre = (id: string): [number, number, number] => {
    const p = built.structure.byId.get(id)
    return [(p!.aabb[0] + p!.aabb[2]) / 2, (p!.y0 + p!.y1) / 2, (p!.aabb[1] + p!.aabb[3]) / 2]
  }
  hit({ world, d, centre })
  for (let t = 0; t < 1; t += 0.05) {
    world.update(0.05)
    renderer.update(0.05)
  }
  return scene
}
cases.push(['destruction/breach', () => destroyed(({ world, d, centre }) => world.hitPart(d.id!, 'wall_0_0', { type: 'blunt', point: centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' }))])
// spall and fracture were recorded again when the blast work became the P-I work of a Hopkinson-Cranz wave (not a tenth of the energy): 0.48 kg of TNT on the 13 cm slab
// takes 1% of its hit points (the 40 kJ of contact shock, 0.04 x 0.48 kg x 4.184 MJ/kg x half the sphere), cracks it and breaks the three walls standing over the charge;
// 2.4 kg against wall_0_0 still breaks its window and the baseboard and sidewalk at its foot, and the upper walls over it fall
// breach, spall and fracture recorded again when the doors and jambs came to be held in their walls (they no longer come off as loose pieces: fewer objects)
// breach, spall and fracture recorded again when the lot walls, poles, gates, furniture doors and drawers, thresholds and the gas cylinder came to be held where they stand (the house loads as one group: fewer loose pieces)
// every house recorded again (outside the Visor's scene) when the poles, the lot walls' ground beams and the gate pillars' footings came to be drawn into the terrain, and the gate pillars became pieces of their own set in the ground; breach, spall and fracture with them and the anchors by the buried base
// and the wave began to load only the solid share of a sloped part's box; the breach still opens wall_0_0, the spall still breaks the three walls over it
// spall and fracture once more when the heat of a blast became its fireball's, seen in a straight line: the same parts break and fall, nothing catches fire
// breach, spall and fracture once more when every detach of an operation came at its end with the groups it left (spec 010 T2.1, owner's decision 2026-11-19): the
// renderer now gets the events of the hit before it separates the pieces, so the spall draws the 25 mm dent of the conduit and the colours of the chips it missed before
cases.push(['destruction/spall', () => destroyed(({ world, d }) => world.hitPart(d.id!, 'slab_1_p0', { type: 'explosive', point: d.spec!.parts.find((p) => p.id === 'slab_1_p0')!.position, energy: 4e5, radius: 1.5 }))])
// breach, spall and fracture once more when a blast came to drive the units it breaks out of the far side of the wall, each without its mortar joint, and the breach's body came to
// leave out what the world took (a grenade's bricks no longer stand in the hole as a plate)
// fracture once more when a bonded plate came to break by its own resistance (the sidewalk, the baseboard) and ceramic to shatter off the piece a round lands on
// breach and fracture once more when the grit of a gap came to fall from the rim left over it, not from its middle (fewer trickles draw fewer random numbers)
// fracture once more when the engine stopped dropping the ghost contact at the seam of two ground tiles (spec 008 T3.5, owner's decision 2026-11-27): the debris now crosses it (13 of 908 nodes)
// breach, spall and fracture once more when a chip came to be lifted only onto a piece it was already over, not onto one it reached sideways (#719): the chips that
// climbed the side of an awake piece now bounce off it; the same objects, only where the chips rest changes
// breach, spall and fracture once more when a resting fragment's spin about the line from its foot to its centre stopped going into the speed of its centre (the floor
// stops it): the chips that came down on an edge or a corner spinning lie down where they land; the same objects
// breach, spall and fracture once more when a door's frame came to declare its doorway as its aperture (the part's box had filled the whole opening): the wave, the
// chips and the debris now go through an open doorway instead of meeting an invisible frame in it; the same objects, only where what flies lands changes
// breach, spall and fracture once more when a chip came to end its step outside every part (it no longer lands inside one): only the chips' own poses change, and one chip the breach crushes between two faces is gone
// spall and fracture once more when every brittle plate came to break under a blast at its elastic limit (095d93c15, Biggs mu = 1): the fracture's charge breaks more glass and tile (984 -> 980 objects)
// spall and fracture once more when MDF came to bend to its elastic deflection under a blast (03c4be16d, failureGPa 3): the furniture panels near the charge break as their modulus says; the same objects
// breach, spall and fracture once more when a shot came to dent sheet metal round its hole, not the whole panel (79e82188f, MAX_WIDEN): the same objects, the dented sheets keep their shape away from the hole
// every house recorded again, breach, spall and fracture with them, when the house came to draw its plants only from the vegetation SDK (aca8447d9, owner's decision 2026-12-07): one mesh per plant piece, more objects
// 22 houses, breach, spall and fracture once more when the flowers came to share the foliage's material (2fa811377): the same objects, one material fewer
// media_terrea_moderna (its fruit tree) when each fruit came to hang its stalk's length below where the stalk leaves the leaves, and fracture when a loose piece's engine
// body came to have its centre of mass where the kit has the weight of its parts (`massCentre`): the same objects, only where the fruit hangs and where the debris lands
// breach and fracture once more when a mark came to go on a drawn face or nowhere (bugs-rua R34/R35): the marks the old code laid in the air beside a piece are gone
// (breach 900 -> 899, fracture 1024 -> 1020; with them kept the counts match), and the craters and pits of masonry and concrete are ragged outlines, not discs;
// in fracture the shadow of a gap is drawn after its rim (`renderOrder` 1.5, the same objects)
// spall and fracture once more when a pillar, beam or slab drawn rendered came to carry the plaster coat it is drawn with (bugs-rua R34): the blast takes their plaster
// off first, which the house cuts itself, and knocks fewer units out of what stands by the charge (fracture 1047 -> 985 objects)
// fracture once more when a cut through a pillar came to part it in two (`partAtCut`), the stretch over the cut to hang from the bond beam by its bars without bearing it,
// the bars a charge bares and does not cut to bow, and the blocks the crack breaks out round a bar to stay on it (game-destruction, PR #917); the same objects
// fracture once more when the bars of a cage came to yield at their grade (CA-50, 500 MPa: game-destruction `rebarYield`): the blast curls the free ends of the bars it bares
// at the cut of the pillar a little less (two `expose` of the 423 events differ, every part's status and hp the same); the same objects
cases.push(['destruction/fracture', () => destroyed(({ world, d, centre }) => world.hitPart(d.id!, 'wall_0_0', { type: 'explosive', point: centre('wall_0_0'), energy: 2e6, radius: 2.5, source: 'test' }))])
// the specimens include rural typologies: their pack is registered when the first specimen is drawn (after the houses)
let rural = false
for (const def of DEFAULT_SPECIMENS) cases.push([`specimen/${def.id}`, () => (rural || (registerRural(engine), (rural = true)), buildSpecimenMeshes(THREE, specimenSpec(THREE, engine as never, def, { document: fakeDocument, vegetation: HOUSE_VEGETATION }).spec))])
// last: registering the post-apocalyptic pack also gives the engine a seeded distribution of states for plans drawn without one
let apocalypse = false
const postApocalyptic = (state: string): Root => {
  if (!apocalypse) registerPostApocalyptic(engine)
  apocalypse = true
  return house('casaA', 3, {}, state)
}
for (const state of ['abandoned', 'fortified']) cases.push([`house/casaA:3:${state}`, () => postApocalyptic(state)])

const readFixture = (path: string): Record<string, { hash: string; objects: number }> => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return {}
  }
}
const recorded = readFixture(FIXTURE)

describe('the houses, bit for bit', () => {
  if (process.env.UPDATE_EXACT) {
    it('records the fixture', () => {
      const out: Record<string, { hash: string; objects: number }> = {}
      for (const [id, build] of cases) {
        const { hash, nodes } = exactSnapshot(build())
        out[id] = { hash, objects: nodes.length }
      }
      writeFileSync(FIXTURE, JSON.stringify(out).replace(/},"/g, '},\n"') + '\n')
    }, 1800000)
    return
  }
  it('has a recording of every case', () => {
    expect(Object.keys(recorded).sort()).toEqual(cases.map(([id]) => id).sort())
  })
  it.each(cases)('%s', (id, build) => {
    const snapshot = exactSnapshot(build())
    expect({ hash: snapshot.hash, objects: snapshot.nodes.length }).toEqual(recorded[id])
  })
})
