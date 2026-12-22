import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionWorld, JointSpec, PartSpec, Vec3 } from '../src'

/**
 * A split builds its halves from what the world remembers of the specs (contacts, spans, cast members, sections shot away, what a part's spec gives). This
 * walks the ways that memory must be left aside or measured again between splits: a slab and later its bond beam moved (`setPartPose`), a pillar shot so
 * the units out of it grow across two splits, a bond beam broken along a stretch over a void, and a half set back as it was (`reset`). The hash was
 * recorded on the code that measured everything again at every split, and again when every detach of an operation came at its end (the same events and
 * world, the detach events of an update after the others).
 */
const LENGTH = 10
const DEPTH = 4
const PILLARS = [0, 3.5, 6.5, 10]
const UNITS: PartSpec['units'] = { size: [0.19, 0.09, 0.14], bond: 'running', mortar: 'mortar' }
const STEEL: PartSpec['reinforcement'] = { material: 'steel', spacing: 0.1, diameter: 0.01 }
/** The concrete of a cast member as 0.1 m blocks, as the houses lay it: rounds wear its section away block by block. */
const MEMBER_UNITS: PartSpec['units'] = { size: [0.1, 0.1, 0.15], bond: 'stack', mortar: 'concrete' }

const rests = (a: string, b: string, kind: JointSpec['kind'] = 'mortar'): JointSpec => ({ a, b, kind, bears: 'a_on_b' })

/** Two walls of units on ground beams, cast pillars and bond beams, a slab on both: a void under one breaks its bond beam over the opening only. */
const twoWallHouse = (): DestructibleSpec => {
  const line = (pre: string, z: number): PartSpec[] => [
    { id: `${pre}gb`, material: 'concrete', anchored: true, structure: { role: 'foundation' }, shape: { kind: 'box', size: [LENGTH, 0.3, 0.15] }, position: [LENGTH / 2, -0.15, z] },
    { id: `${pre}wall`, material: 'brick', structure: { role: 'wall' }, units: UNITS, shape: { kind: 'box', size: [LENGTH, 2.8, 0.15] }, position: [LENGTH / 2, 1.4, z] },
    ...PILLARS.map((x, k): PartSpec => ({ id: `${pre}p${k}`, material: 'concrete', structure: { role: 'column' }, reinforcement: STEEL, units: MEMBER_UNITS, shape: { kind: 'box', size: [0.15, 2.8, 0.15] }, position: [x, 1.4, z] })),
    { id: `${pre}cinta`, material: 'concrete', structure: { role: 'beam' }, reinforcement: STEEL, shape: { kind: 'box', size: [LENGTH, 0.2, 0.15] }, position: [LENGTH / 2, 2.9, z] },
  ]
  const lineJoints = (pre: string): JointSpec[] => [
    rests(`${pre}gb`, 'ground', 'rebar'), ...PILLARS.map((_, k) => rests(`${pre}p${k}`, 'ground', 'rebar')), rests(`${pre}wall`, `${pre}gb`), rests(`${pre}cinta`, `${pre}wall`),
    ...PILLARS.map((_, k) => rests(`${pre}cinta`, `${pre}p${k}`)), ...PILLARS.map((_, k): JointSpec => ({ a: `${pre}wall`, b: `${pre}p${k}`, kind: 'mortar', bears: false })),
  ]
  return {
    name: 'two-walls',
    tags: ['structure'],
    parts: [
      { id: 'ground', material: 'concrete', anchored: true, hp: 1e12, structure: { role: 'foundation' }, tags: ['terrain'], shape: { kind: 'box', size: [LENGTH + 12, 0.5, DEPTH + 12] }, position: [LENGTH / 2, -0.25, DEPTH / 2] },
      ...line('s_', 0), ...line('n_', DEPTH),
      { id: 'slab', material: 'concrete', structure: { role: 'slab' }, reinforcement: { material: 'steel', spacing: 0.15, diameter: 0.008 }, shape: { kind: 'box', size: [LENGTH, 0.1, DEPTH] }, position: [LENGTH / 2, 3.05, DEPTH / 2] },
    ],
    joints: [...lineJoints('s_'), ...lineJoints('n_'), rests('slab', 's_cinta'), rests('slab', 'n_cinta')],
  }
}

/** Every loose group of every object becomes an object of its own, logged. */
const splitAll = (world: DestructionWorld, log: string[]): string[] => {
  const made: string[] = []
  for (const id of world.serialize().objects.map((o) => o.id)) {
    for (let guard = 0; guard < 64 && (world.state(id)?.groups.length ?? 0) > 1; guard++) {
      const piece = world.splitGroup(id, 1)
      made.push(piece)
      log.push(`split ${id} -> ${piece} ${JSON.stringify(world.state(piece)?.parts.map((p) => p.id))}`)
    }
  }
  return made
}

const steps = (world: DestructionWorld, log: string[], frames: number): void => {
  for (let i = 0; i < frames; i++) for (const e of world.update(0.1)) log.push(`${e.type} ${e.object} ${'part' in e ? String(e.part) : ''}`)
}

/** Rounds into the pillar at the west end of the south wall: its section wears away where they land (`chipped`). */
const shootPillar = (world: DestructionWorld, log: string[], rounds: number, y: number): void => {
  for (let i = 0; i < rounds; i++) log.push(JSON.stringify(world.shoot([0.02, y, -5], [0, 0, 1], 3300, 7.62, 'test').map((r) => [r.object, r.part])))
}

/** A fan of rays across the house: what they meet says where the cast members of the walls are and what still stands. */
const rays = (world: DestructionWorld): unknown[] => {
  const out: unknown[] = []
  for (let a = 0; a < 48; a++) {
    for (const y of [0.4, 1.4, 2.5]) {
      const angle = (a / 48) * Math.PI * 2
      const origin: Vec3 = [LENGTH / 2 + Math.cos(angle) * 12, y, DEPTH / 2 + Math.sin(angle) * 12]
      const hit = world.raycast(origin, [-Math.cos(angle), 0, -Math.sin(angle)], 24)
      out.push(hit ? [hit.object, hit.part, ...hit.point] : null)
    }
  }
  return out
}

const scenario = (): { hash: string; log: string[] } => {
  const world = createDestruction({ seed: 3 })
  const id = world.add(twoWallHouse())
  const log: string[] = []
  // the slab moved a millimetre: what touches it is measured again
  world.setPartPose(id, 'slab', [LENGTH / 2, 3.051, DEPTH / 2])
  shootPillar(world, log, 40, 1.0)
  steps(world, log, 5)
  // a void under the south wall breaks its bond beam over the opening; the pillars over it fall
  world.groundLoss({ x: 5, z: 0, radius: 3.6, depth: 1.5, source: 'crater' })
  steps(world, log, 200)
  const first = splitAll(world, log)
  // the bond beam the slab rests on moved too, then more rounds on the pillar: its units out grow after the split
  world.setPartPose(id, 'n_cinta', [LENGTH / 2, 2.901, DEPTH])
  shootPillar(world, log, 40, 0.6)
  steps(world, log, 10)
  const second = splitAll(world, log)
  // a half set back as it was, then a blast that splits again
  const half = first[0] ?? second[0]
  if (half !== undefined) world.reset(half)
  world.explode([LENGTH / 2, 1, DEPTH + 1], 2e7, 8, 'test')
  steps(world, log, 10)
  splitAll(world, log)
  steps(world, log, 10)
  log.push(JSON.stringify(world.serialize()))
  log.push(JSON.stringify(rays(world)))
  return { hash: createHash('sha256').update(log.join('\n')).digest('hex'), log }
}

describe('split caches: the same world as measuring everything again', () => {
  it('poses, sections shot across splits, a broken bond beam and a reset half', () => {
    const { hash, log } = scenario()
    if (process.env.PRINT_SPLIT_HASH) console.log(`[HASH] ${hash}\n[LOG] ${log.filter((l) => l.startsWith('split')).join('\n')}`)
    // recorded again when a blast came to loosen only the joints within the stretch it breaks of a long part, and again when a round on a member wore the block it
    // entered (`wearMember` looks a hair inside the face): on the face itself the pillars' 15 cm blocks were missed by the rounding and their rounds wore nothing;
    // and again when only the cover of a member spalls off: a block behind one already out, held by the bars, is worn by the rounds into the gap and goes with the
    // band when it is cut, no longer breaking off at a few rounds as the cover does (`wearMember`); and again when the bars across a cut came to hold the weight
    // above them with what they hold pressed limited by buckling over their bared length (`barsMoment`), and a charge to cut the bars it is big enough for; and again
    // when the cover of a block a round breaks off (outside the stirrups) came to leave the band's section, not only the craters in it (`wearMember`); and again when
    // a member cut through came to break along a ragged face, a share of the blocks of the bands either side of the cut going with it (`breakRagged`); and again when
    // a member cut through came to part in two at the cut, the side above a new part of the object, instead of letting go at the seam it was cast in (`partAtCut`); and again
    // when the band the cut opened came to stay with the side that stands (`partAtCut`), and the bars a charge bares and does not cut to bow (`barBowOf`, Perry-Robertson);
    // and again when the bow came to take Jones's λ for a round bar (m·V₀²·L²/(M₀·H), 3π/2 of the old one), to need the blow to bring three times what the bar stores
    // elastic (energy ratio), and to count only across a cut inside the stretch it bowed; and again when a block past the cut band that a bar runs through came to stay
    // gripped by it (`breakRagged`, `PartRuntime.clinging`: out of the concrete, its mass kept, no fragment) and the bare run of a bar to go on through every piece a
    // cut parted (`bareOn`); and again when the blocks a bar grips came to keep which piece of concrete each is part of (`PartRuntime.clingingPiece`); and again when
    // the bars of a cage came to yield at their grade (CA-50, `rebarYield`: the hinges hold twice what they held at 250 MPa) and the cage of a standing member where its
    // concrete is gone to hold no more than its bars hold bare over that length (`cageHolds`); and again when the blocks a blow throws off a member's bars came to leave
    // the bond zone round each bar on it (`bondShells`, `PartRuntime.clingingBox`: the cover round the bar stays as a lump, the rest of the block flies); and again when
    // the weight a standing member carries through a place came to be that of its blocks still standing over it (`standingAbove`), not its length's share; and again
    // when a hole came to say its round's caliber and how deep it went (`Hole.caliber`, `penetration`), met here with the members cast in blocks of the lines above; and
    // again when a blast came to crush a member cast in blocks by the work of its wave on the face toward it (`crushMember` with `WaveWork.shock`), not to empty every
    // layer behind a disc of fixed reach (`blastUnits`): the blast by the north pillars takes their near face, not through them; and again when the blocks of a member
    // came to be cast as deep as they are wide (`unitDepth`), and the far face of a member to spall by UFC 3-340-02 §4-55 (`concreteSpall`); and again when a gun's
    // round on a reinforced part came to take only its crater (two calibres deep), its tunnel and the scab of a face it went through, a block coming out once the
    // craters dug across it (`ROUND_CRATER_CALIBRES`, `PartRuntime.cellDug`), and its crater to say how deep it is (`spall.depth`); and again when the section a
    // member cast in layers of blocks lost came to be the area its blocks out took (`measureSections`), not the width they span across it, and a member its load
    // overloaded to give way at its weakest section before letting go of what rests on it (`failPart`), and a round on such a member to shake only the joints
    // within the stretch it lands on (`wearJoints` from `ballistic`), not one at its other end
    expect(hash).toBe('c92406bca11c3b8c939acaf468235cf7a2b6ce87d97f944055d92f4dae6361db')
  })
})
