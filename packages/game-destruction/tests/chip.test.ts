import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import { SOFT_BRICK } from './soft-brick'
import type { DestructionEvent, DestructionOptions, PartSpec } from '../src'

/** A plastered brick wall as the houses' assembly gives it: units of 23 x 7.5 cm, a breach, the plaster coat. */
const wall: PartSpec = {
  id: 'wall', material: 'brick', shape: { kind: 'box', size: [4, 2.4, 0.13] }, position: [0, 1.2, 0], thickness: 0.13, mass: 1800,
  units: { size: [0.23, 0.075, 0.11], bond: 'running', mortar: 'plaster' }, breach: { area: 0.25 }, layers: [{ material: 'plaster', thickness: 0.02, faces: 'both' }],
}

const setup = (options: DestructionOptions = {}) => {
  const world = createDestruction({ seed: 1, materials: SOFT_BRICK, ...options })
  world.add({ parts: [wall] }, { id: 'w' })
  const chips: Array<Extract<DestructionEvent, { type: 'chip' }>> = []
  world.on('chip', (e) => chips.push(e as Extract<DestructionEvent, { type: 'chip' }>))
  // a 9 mm round: about 500 J, it stops in the brick
  const pistol = (y = 1.2) => world.shoot([0.05, y, 5], [0, 0, -1], 500, 9, 'test')
  return { world, chips, pistol }
}

describe('chipping a wall of units', () => {
  it('a few pistol rounds on the same brick break it where they land: a crater through it, the rest of the brick stays; the wall stays', () => {
    const { world, chips, pistol } = setup()
    pistol()
    expect(chips).toHaveLength(0)
    for (let i = 0; i < 4; i++) pistol()
    expect(chips.length).toBeGreaterThanOrEqual(1)
    const chip = chips[0]!
    expect(chip.part).toBe('wall')
    // a crater a few centimetres across, not the whole 23 cm brick
    expect(chip.size[0]).toBeGreaterThan(0.03)
    expect(chip.size[0]).toBeLessThan(0.1)
    expect(Math.abs(chip.center[0] - 0.05)).toBeLessThan(0.05)
    // small bits of the inside of the brick, most out of the far face (the shot goes -z)
    expect(chip.fragments.length).toBeGreaterThanOrEqual(4)
    expect(chip.fragments.every((f) => f.inner && Math.max(...f.size) < 0.05)).toBe(true)
    expect(chip.fragments.filter((f) => f.center[2] < 0).length).toBeGreaterThan(chip.fragments.length / 2)
    const part = world.part('w', 'wall')!
    expect(part.status).not.toBe('broken')
    expect(part.chipped?.length).toBe(chips.length)
  })

  it('rounds that keep breaking one brick take the rest of it out, in pieces', () => {
    const { world, chips } = setup()
    for (let i = 0; i < 40 && !chips.some((c) => c.size[0] > 0.2); i++) world.shoot([-0.1 + (i % 9) * 0.025, 1.2, 5], [0, 0, -1], 2100, 7.62, 'test')
    const rest = chips.find((c) => c.size[0] > 0.2)
    expect(rest).toBeDefined()
    expect(rest!.size[0]).toBeCloseTo(0.23, 2)
    expect(rest!.fragments.length).toBeGreaterThanOrEqual(4)
    expect(rest!.fragments.every((f) => f.inner && Math.max(...f.size) < 0.06)).toBe(true)
  })

  it('a round through the gap passes', () => {
    const { pistol, chips } = setup()
    for (let i = 0; i < 5; i++) pistol()
    expect(chips.length).toBeGreaterThanOrEqual(1)
    const after = pistol()
    expect(after.every((r) => r.part === undefined || r.penetrated)).toBe(true)
  })

  it('rounds spread over the wall wear many bricks and knock out none', () => {
    const { chips, world } = setup()
    for (let i = 0; i < 10; i++) world.shoot([-1.5 + i * 0.3, 0.3 + (i % 5) * 0.4, 5], [0, 0, -1], 500, 9, 'test')
    expect(chips).toHaveLength(0)
  })

  it('chipEnergy 0 turns it off; the state saves and loads', () => {
    const off = setup({ breach: { chipEnergy: 0 } })
    for (let i = 0; i < 8; i++) off.pistol()
    expect(off.chips).toHaveLength(0)
    const on = setup()
    for (let i = 0; i < 5; i++) on.pistol()
    const saved = on.world.serialize()
    const again = createDestruction({ seed: 1 })
    again.load(saved)
    expect(again.part('w', 'wall')!.chipped).toEqual(on.world.part('w', 'wall')!.chipped)
  })

  it('world.reset puts the bricks back', () => {
    const { world, pistol } = setup()
    for (let i = 0; i < 5; i++) pistol()
    world.reset('w')
    expect(world.part('w', 'wall')!.chipped ?? []).toHaveLength(0)
  })
})

/** A bond beam of the houses: concrete with a cage of four bars and its concrete as 0.1 m blocks (`MEMBER_CAGE` of game-floorplan-structure). */
const beam: PartSpec = {
  id: 'beam', material: 'concrete', shape: { kind: 'box', size: [4, 0.2, 0.15] }, position: [0, 2.9, 0], mass: 276,
  reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.008 }, units: { size: [0.1, 0.1, 0.15], bond: 'stack', mortar: 'concrete' },
}

const beamWorld = () => {
  const world = createDestruction({ seed: 3 })
  world.add({ parts: [beam] }, { id: 'b' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const fire = (energy: number, caliber: number, n: number) => {
    for (let i = 0; i < n; i++) world.shoot([0.05, 2.95, 5], [0, 0, -1], energy, caliber, 'test')
  }
  const of = <T extends DestructionEvent['type']>(type: T) => events.filter((e) => e.type === type) as Array<Extract<DestructionEvent, { type: T }>>
  return { world, fire, of }
}

describe('concrete under fire: a material answers each kind of blow its own way', () => {
  it('9 mm rounds only crater it: dust and chips, no block comes out', () => {
    const b = beamWorld()
    b.fire(500, 9, 10)
    expect(b.of('spall').length).toBe(10)
    expect(b.of('spall').every((e) => e.layer === -1)).toBe(true)
    // each crater says the face the round hit (+z, toward the shooter): a square member has no thin axis a renderer could find it by (bugs-rua R34)
    for (const e of b.of('spall')) expect(e.normal?.map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 0, 1])
    expect(b.of('chip')).toHaveLength(0)
    expect(b.of('expose')).toHaveLength(0)
  })

  it('7.62 rounds on one place take its cover off within a few rounds and its bars show there, the beam still whole', () => {
    const b = beamWorld()
    b.fire(3300, 7.62, 3)
    // at most the block of concrete the rounds wore breaks off there, one block
    expect(b.of('chip').every((e) => (e.units?.length ?? 1) === 1)).toBe(true)
    const bars = b.of('expose').at(-1)!.bars
    expect(bars.length).toBeGreaterThan(0)
    // the bars that show are the ones in the band the rounds wore: no longer than it
    for (const [a, c] of bars) expect(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])).toBeLessThanOrEqual(0.1 + 1e-9)
    expect(b.world.part('b', 'beam')!.status).not.toBe('broken')
  })

  it('5.56 rounds wear it slowly: two take nothing out, four one block of the near face at most; a fist takes nothing, however many', () => {
    // the 15 cm beam is cast in two layers of 7.5 cm (`unitDepth`: its blocks as deep as they are wide across it): cast as one block through it, 1.5 litres, four
    // rounds took nothing and the fifth took it; a block of the near layer is half that, and the third takes it (about the same work per litre)
    const b = beamWorld()
    b.fire(1750, 5.56, 2)
    expect(b.of('chip')).toHaveLength(0)
    b.fire(1750, 5.56, 2)
    const units = b.of('chip').flatMap((e) => e.units ?? [])
    expect(units.length).toBeLessThanOrEqual(1)
    for (const u of units) expect(u.center[2], 'a block of the near face').toBeGreaterThan(0)
    const p = beamWorld()
    for (let i = 0; i < 40; i++) p.world.hit('b', { type: 'blunt', point: [0.05, 2.95, 0.075], direction: [0, 0, -1], energy: 25, radius: 0.05 })
    expect(p.of('chip')).toHaveLength(0)
  })

  it('a round into the gap a block left meets the concrete beside it there, not the old face in the air (its mark goes on what is left)', () => {
    const b = beamWorld()
    for (let i = 0; i < 80 && b.of('chip').length === 0; i++) b.fire(3300, 7.62, 1)
    const cell = b.world.part('b', 'beam')!.chipped![0]!
    // the block's side toward +x, in the world (the beam is not turned)
    const side = cell.center[0] + cell.size[0] / 2
    const front = cell.center[2] + cell.size[2] / 2
    // a ray slanted toward +x that enters the gap through the old face, 2 cm in from the block's side
    const target: [number, number, number] = [side - 0.02, 2.9 + cell.center[1], front]
    const dir: [number, number, number] = [0.5, 0, -1]
    const origin: [number, number, number] = [target[0] - dir[0] * 4, target[1], target[2] - dir[2] * 4]
    const hit = b.world.raycast(origin, dir)!
    expect(hit.part).toBe('beam')
    // on the side of the gap, behind the old face, its normal facing back along -x
    expect(hit.point[0]).toBeCloseTo(side, 3)
    expect(hit.point[2]).toBeLessThan(front - 0.01)
    expect(hit.normal[0]).toBeCloseTo(-1, 5)
    // straight into the gap the round goes through the block that is gone and out of the beam
    const straight = b.world.raycast([cell.center[0], 2.9 + cell.center[1], 5], [0, 0, -1])
    expect(straight === null || straight.part !== 'beam' || straight.point[2] < cell.center[2] - cell.size[2] / 2).toBe(true)
  })

  it('concentrated fire on one place cuts its section there, and only there: the band of the cut comes out, the rest of the beam stays', () => {
    const b = beamWorld()
    let shots = 0
    while (b.of('chip').length === 0 && shots < 80) {
      b.fire(3300, 7.62, 1)
      shots++
    }
    expect(b.of('chip').length).toBeGreaterThanOrEqual(1)
    const st = b.world.part('b', 'beam')!
    // a lying member: only the band that was shot comes out (nothing above it falls), across its whole section
    const along = st.chipped!.map((c) => c.center[0])
    expect(Math.max(...along) - Math.min(...along)).toBeLessThanOrEqual(0.1 + 1e-6)
  })
})

describe('a row of shots along a wall', () => {
  /** A free-standing brick wall ten metres long with a concrete bond beam on top, on a slab of ground (the wall of the test room). */
  const longWall = () => {
    const world = createDestruction()
    world.add({
      parts: [
        { id: 'wall', material: 'brick', shape: { kind: 'box', size: [10.15, 2.8, 0.13] }, position: [0, 1.4, 0], structure: { role: 'wall' } },
        { id: 'beam', material: 'concrete', shape: { kind: 'box', size: [10.15, 0.2, 0.15] }, position: [0, 2.9, 0], structure: { role: 'beam' } },
        { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [16, 0.5, 6] }, position: [0, -0.25, 0], anchored: true, tags: ['terrain'] },
      ],
      joints: [
        { a: 'wall', b: 'ground', kind: 'mortar', strength: 400, bears: 'a_on_b' },
        { a: 'beam', b: 'wall', kind: 'mortar', strength: 400, bears: 'a_on_b' },
      ],
    }, { id: 'W', position: [0, 0, -11] })
    return world
  }
  const row = (world: ReturnType<typeof createDestruction>, y: number, shots: number) => {
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    for (let k = 0; k < shots; k++) {
      const x = -2.4 + (k % 24) * 0.2
      const d = [0, y - 1.6, -4], len = Math.hypot(d[0], d[1], d[2])
      world.shoot([x, 1.6, -7], [d[0] / len, d[1] / len, d[2] / len], 2102.5, 7.9, 'player', { penetration: { steel: 6.5, concrete: 110, brick: 220, wood: 300 } })
      for (let t = 0; t < 7; t++) world.update(0.1)
    }
    return events
  }

  it('leaves the wall standing after two passes of 7.62 across its middle', () => {
    const world = longWall()
    const events = row(world, 1.3, 48)
    expect(events.filter((e) => e.type === 'detach' || e.type === 'collapse')).toEqual([])
    expect(world.part('W', 'wall')!.status).not.toBe('collapsed')
  })

  it('does not shake the bond beam off the wall with a row of 7.62 along it', () => {
    const world = longWall()
    const events = row(world, 2.9, 48)
    expect(events.filter((e) => e.type === 'detach' || e.type === 'collapse')).toEqual([])
    expect(world.part('W', 'beam')!.status).not.toBe('collapsed')
  })
})

describe('a wall of units shot along its base', () => {
  /** The wall of the test room: ten metres of plastered brick with a concrete bond beam on top, on a slab of ground. */
  const roomWall = () => {
    const world = createDestruction({ materials: SOFT_BRICK })
    world.add({
      parts: [
        {
          id: 'wall', material: 'brick', shape: { kind: 'box', size: [10.15, 2.8, 0.13] }, position: [0, 1.4, 0], mass: 7673, thickness: 0.09,
          layers: [{ material: 'plaster', thickness: 0.02, faces: 'both' }], units: { size: [0.23, 0.075, 0.11], bond: 'running', mortar: 'plaster' },
          breach: { area: 0.25 }, structure: { role: 'wall', capacity: 12929 },
        },
        { id: 'beam', material: 'concrete', shape: { kind: 'box', size: [10.15, 0.2, 0.15] }, position: [0, 2.9, 0], mass: 731, structure: { role: 'beam', capacity: 1624 } },
        { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [16, 0.5, 6] }, position: [0, -0.25, 0], anchored: true, structure: { role: 'foundation' }, tags: ['terrain'] },
      ],
      joints: [
        { a: 'wall', b: 'ground', kind: 'mortar', strength: 400, bears: 'a_on_b' },
        { a: 'beam', b: 'wall', kind: 'mortar', strength: 400, bears: 'a_on_b' },
      ],
    }, { id: 'W', position: [0, 0, -11] })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    const shoot = (x: number, y: number) => {
      world.shoot([x, y, -7], [0, 0, -1], 2102.5, 7.9, 'player', { penetration: { steel: 6.5, concrete: 110, brick: 220, wood: 300 } })
      for (let t = 0; t < 3; t++) world.update(0.1)
    }
    const settle = () => { for (let t = 0; t < 100; t++) world.update(0.1) }
    return { world, events, shoot, settle }
  }
  const fell = (events: DestructionEvent[]) => events.some((e) => e.type === 'collapse' || e.type === 'fracture')

  it('brings down the masonry a slot cut along its base takes away the bearing of, and the rest stands on either side', () => {
    const { world, events, shoot, settle } = roomWall()
    let n = 0
    for (const y of [0.25, 0.33, 0.41]) for (let x = -2; x <= 2; x += 0.08, n++) shoot(x, y)
    settle()
    // the courses over the slot step in by half a brick each: the triangle over the 4 m slot, up to about 1.3 m over it, comes down as bricks
    const fallen = events.flatMap((e) => (e.type === 'chip' && e.units ? e.units : []))
    expect(fallen.length).toBeGreaterThan(100)
    expect(Math.max(...fallen.map((unit) => unit.center[1]))).toBeGreaterThan(1.2)
    for (const unit of fallen) expect(Math.abs(unit.center[0])).toBeLessThan(2.2)
    expect(world.part('W', 'wall')!.status).not.toBe('broken')
    // a gap of one or two bricks holds (the units over it bear on, or are wedged between, their neighbours): the first ones fall once it is wider
    const first = events.findIndex((e) => e.type === 'chip' && !!e.units)
    expect(events.slice(0, first).filter((e) => e.type === 'chip').length).toBeGreaterThan(6)
  })

  it('keeps standing under as many rounds spread over its face', () => {
    const { world, events, shoot, settle } = roomWall()
    for (let k = 0; k < 150; k++) shoot(-4.5 + ((k * 0.618) % 1) * 9, 0.2 + ((k * 0.381) % 1) * 2.4)
    settle()
    expect(fell(events)).toBe(false)
    expect(world.part('W', 'wall')!.status).not.toBe('broken')
  })
})
