import { createHash } from 'node:crypto'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionWorld, Vec3 } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { houseOf, planOf } from './helpers/houses'

/**
 * The world's split (`splitGroup`) builds the halves from what it remembers of the specs (contacts, cast members, spans, what a part's spec gives): the
 * result is the one measuring everything again gave. The hashes were recorded on the code that measured everything at each split, and again when trim held
 * by its back (the baseboard's and the floors' tiles) came to break where it is struck: what a part's spec and its joints give, read again at each split.
 */
const scenario = (template: string, seed: number): string => {
  const world = createDestruction({ seed: 5 })
  const { house } = houseOf(planOf(template, seed), { destruction: world })
  const d = house.destruction
  d.activate()
  const id = d.id as string
  for (let i = 0; i < 20; i++) world.update(0.05)
  const at = world.serialize().objects.find((o) => o.id === id)!.state.position
  const lines: string[] = []
  // the room's charge: by the house, half a metre up
  world.explode([at[0] - 2.5, 0.6, at[2]], 4e6, 6, 'test')
  for (let frame = 0; frame < 40; frame++) {
    world.update(1 / 60)
    for (const objectId of world.serialize().objects.map((o) => o.id)) {
      for (let guard = 0; guard < 64 && (world.state(objectId)?.groups.length ?? 0) > 1; guard++) lines.push(`${frame} ${objectId} -> ${world.splitGroup(objectId, 1)}`)
    }
  }
  lines.push(JSON.stringify(world.serialize()))
  lines.push(JSON.stringify(rays(world, at)))
  return createHash('sha256').update(lines.join('\n')).digest('hex')
}

/** A fan of rays through the house: what they meet says where the cast members of the walls are (`castIn`). */
const rays = (world: DestructionWorld, at: readonly number[]): unknown[] => {
  const out: unknown[] = []
  for (let a = 0; a < 48; a++) {
    for (const y of [0.4, 1.2, 2.2]) {
      const angle = (a / 48) * Math.PI * 2
      const origin: Vec3 = [at[0]! + Math.cos(angle) * 12, y, at[2]! + Math.sin(angle) * 12]
      const hit = world.raycast(origin, [-Math.cos(angle), 0, -Math.sin(angle)], 24)
      out.push(hit ? [hit.object, hit.part, ...hit.point] : null)
    }
  }
  return out
}

// recorded again when a concrete slab came to be cast as blocks over its steel (`CAGED_ROLES`): the world holds its units; and when a door's frame came to
// declare its doorway as its aperture (the rays and the blast pass the open doorway): without the aperture the old hashes come back, the split is untouched
// recorded again when desks got a drawer and hampers and water tanks a lid; and when the roof came to be laid in patches and its drawn timber to rest on the
// timber under it; and when each lighting point came to be a piece of the house hung from what is over it; and when the houses came to draw their pictures and mirrors
// as framed panels, the water tank stand as concrete and the sawn-board furniture board by board (101ceea3f, 31fbccf97, 55fc2d3c9: the world the charge goes off in holds other parts)
// and when each roof patch came to be a thin slab on its own row up the slope (#835) and the drains came to be routed clear of the structure (#839)
// and when the ridge came to stand on posts (#848: new parts in the world) and the rafters to declare the supports they need (`JointSpec.required` in the
// joints the world serializes; what breaks and what falls in these two scenes is the same as on #848 alone)
// and when the eave boards, gables, gutters, hip caps and outbuilding covers came to be pieces of the house (drawn is solid), the soffit and fascia hung on the
// rafters (the cover over them) and a ridge or hip cap on both planes it is bedded on (other joints)
// and when what stands on the lot's wall came to rest on its coping instead of its bond beam (other joints)
// and when a rafter came to be the beam laid on its slope, not the box from the eave to the ridge's height round it: the parts that break and fall after
// the charge are the same, part for part; what changed is where the rafters are in the world it serializes
// and when the gates came to hang on pillars of the structure (`lot_column_gate_*`, with their piles) and the stub of lot wall inside one went: other parts in the lot
// and when each gate came to declare what it hangs on, with its pistons, track and fittings as pieces of the lot (other joints)
// and when the pistons gave way to the spindle opener with its counterweights, solid to a walking body (other parts and colliders in the lot)
// and when the gate leaves came to be 1.5 mm steel instead of a solid block (other masses)
// and when every door opening came to be at least 0.8 m (a person passes): other wall pieces beside the doors, other door frames and leaves
// and when the bars across a cut pillar came to hold the plastic moment of the bars left with the weight above, pressed bars limited by buckling, and a charge
// to cut the bars it is big enough for (game-destruction `barsMoment`, `cutBarsByCharge`): other moments on the hinges, other bars cut
// and when the pillars, beams and slabs drawn rendered came to carry the plaster coat they are drawn with (bugs-rua R34): other layers in the world, other spalls
// and sobrado's when the weight a column cast in blocks carries through a place came to be that of its blocks still standing over it (game-destruction
// `standingAbove`): other stresses on its worn pillars
// and when a blast came to crush a solid member cast in blocks by the work of its wave on the face toward it (game-destruction `crushMember` with `WaveWork.shock`),
// not to empty every layer behind a disc of fixed reach (`blastUnits`): other blocks out of the pillars and beams the charge reaches
// and when the blocks of a cast member came to be as deep as they are wide across it (game-destruction `unitDepth`) and its far face to spall by UFC 3-340-02
// §4-55 (`concreteSpall`): other blocks out of the pillars and beams, other holes and chips of the rounds
describe('split rebuild: the same world as measuring everything again', () => {
  it.each([
    ['single_storey_a', 1, '36202407c74a838c20bd66f7bcb7c185d2a0e670acd221e5052b3f7937140ee6'],
    ['sobrado', 2, 'd2f7723ce5f305d7fc5b56cba2eb17f7e736544c8d6aefe828717952b334dc2f'],
  ])('%s:%s', (template, seed, hash) => {
    const got = scenario(template, seed)
    if (process.env.PRINT_SPLIT_HASH) console.log(`[HASH] ${template}:${seed} ${got}`)
    expect(got).toBe(hash)
  })
})
