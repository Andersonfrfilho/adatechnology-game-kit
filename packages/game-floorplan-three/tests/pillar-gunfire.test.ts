import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, Vec3 } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { wallPiece } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { THREE } from './helpers/houses'

/**
 * Concentrated fire on one place of a reinforced concrete pillar (15 cm, the target wall's): its section wears there round by round until the pillar is cut.
 * The rounds are the game's own (energy and `penetration` of `game-weapons` ammo.json): the round goes as deep into concrete as its penetration says.
 */
const ROUNDS = {
  rifle: { energy: 2000, caliber: 7.9, penetration: { steel: 6.5, concrete: 110, brick: 220, wood: 300 } },
  fifty: { energy: 18000, caliber: 12.7, penetration: { steel: 14, concrete: 330, brick: 560, wood: 600 } },
  pistol: { energy: 500, caliber: 9, penetration: { steel: 3, concrete: 25, brick: 50, wood: 80 } },
  // one pellet of 00 buckshot: a shell is nine of them
  pellet: { energy: 350, caliber: 8.4, penetration: { steel: 0.8, concrete: 10, brick: 25, wood: 60 } },
} as const
type Round = (typeof ROUNDS)[keyof typeof ROUNDS]

const PILLAR = 'wall_column_0_1'
const BEAM = 'plate_0_0'

/** The target wall; `section` narrows its pillar under test (the kit's wall has 20 cm pillars, a house of a smaller span 15 cm ones). */
const setup = (section?: number) => {
  const { spec } = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } })
  if (section !== undefined) {
    const shape = spec.parts.find((p: { id: string }) => p.id === PILLAR)!.shape as { size: number[] }
    shape.size = [section, shape.size[1]!, section]
  }
  const world = createDestruction({ seed: 1 })
  const id = world.add(spec, { id: 'w' })
  const part = spec.parts.find((p: { id: string }) => p.id === PILLAR)!
  const size = (part.shape as { size: number[] }).size
  const [x, y, z] = part.position as Vec3
  const events: DestructionEvent[] = []
  world.on('*', (event) => events.push(event))
  return { world, id, x, y, z, bottom: y - size[1]! / 2, top: y + size[1]! / 2, events }
}

/** The pillar was cut through: what rested on it (the bond beam) came off it. */
const isCut = (s: ReturnType<typeof setup>): boolean => s.events.some((e) => e.type === 'detach' && e.parts.includes(PILLAR))

/** Rounds fired at one place until the pillar is cut there, or `max`: how many it took, or null when it stood. */
const fireUntilCut = (round: Round, height: (s: ReturnType<typeof setup>) => number, max: number, perShot = 1, section?: number) => {
  const s = setup(section)
  const at = height(s)
  for (let k = 1; k <= max; k++) {
    for (let n = 0; n < perShot; n++) s.world.shoot([s.x, at, s.z + 5], [0, 0, -1], round.energy, round.caliber, 'test', { penetration: round.penetration })
    s.world.update(1 / 30)
    if (isCut(s)) return { shots: k, s, at }
  }
  return { shots: null, s, at }
}

const middle = (s: ReturnType<typeof setup>): number => (s.bottom + s.top) / 2

/**
 * The blocks out of the pillar and of the piece a cut parted off it (`<id>.cutN`, game-destruction `partAtCut`), each with the heights (world) of its ends: the cut
 * gives each piece its own frame, so the blocks are read from the middle of the piece they are in. The wall stands at the origin, unturned.
 */
const goneOfPillar = (s: ReturnType<typeof setup>): Array<{ low: number; high: number; y: number }> =>
  s.world
    .serialize!()
    .objects.find((o) => o.id === s.id)!
    .spec.parts.filter((p) => p.id === PILLAR || p.id.startsWith(`${PILLAR}.cut`))
    .flatMap((p) => (s.world.part(s.id, p.id)?.chipped ?? []).map((c) => {
      const y = (p.position as Vec3)[1] + c.center[1]
      return { y, low: y - c.size[1] / 2, high: y + c.size[1] / 2 }
    }))

describe('concentrated fire on a pillar', () => {
  // a round takes only the crater of its face (two calibres deep, 3.4 across), the tunnel of its calibre and, through the pillar, the scab of the far face
  // (game-destruction `ROUND_CRATER_CALIBRES`): some 16 cm³ a rifle round that stays in the 15 cm pillar, some 115 cm³ a .50 through it. 90% of a 10 cm band
  // of its section (2 000 cm³) less the cover that spalls off ahead of them is some 120 rifle rounds and 18 of .50
  it('a rifle cuts a 15 cm pillar in 100 to 140 rounds on the same place, a .50 in 14 to 22', () => {
    const rifle = fireUntilCut(ROUNDS.rifle, middle, 200, 1, 0.15)
    const fifty = fireUntilCut(ROUNDS.fifty, middle, 40, 1, 0.15)
    expect(rifle.shots).not.toBeNull()
    expect(rifle.shots!).toBeGreaterThanOrEqual(100)
    expect(rifle.shots!).toBeLessThanOrEqual(140)
    expect(fifty.shots).not.toBeNull()
    expect(fifty.shots!).toBeGreaterThanOrEqual(14)
    expect(fifty.shots!).toBeLessThanOrEqual(22)
  })

  it('the 20 cm pillar of the target wall takes as many more as it has more concrete (1.8 times): a rifle 180 to 250 rounds, a .50 25 to 36', () => {
    const rifle = fireUntilCut(ROUNDS.rifle, middle, 300)
    const fifty = fireUntilCut(ROUNDS.fifty, middle, 50)
    expect(rifle.shots!).toBeGreaterThanOrEqual(180)
    expect(rifle.shots!).toBeLessThanOrEqual(250)
    expect(fifty.shots!).toBeGreaterThanOrEqual(25)
    expect(fifty.shots!).toBeLessThanOrEqual(36)
  })

  it('shows its bars long before it is cut', () => {
    const s = setup()
    for (let k = 0; k < 8; k++) s.world.shoot([s.x, middle(s), s.z + 5], [0, 0, -1], ROUNDS.rifle.energy, ROUNDS.rifle.caliber, 'test', { penetration: ROUNDS.rifle.penetration })
    s.world.update(1 / 30)
    expect(s.events.some((e) => e.type === 'expose' && e.part === PILLAR)).toBe(true)
    expect(isCut(s)).toBe(false)
  })

  it('breaks off the concrete where the rounds land, a block at a time, and keeps the rest on its bars', () => {
    const s = setup()
    const at = middle(s)
    for (let k = 0; k < 12; k++) s.world.shoot([s.x, at, s.z + 5], [0, 0, -1], ROUNDS.rifle.energy, ROUNDS.rifle.caliber, 'test', { penetration: ROUNDS.rifle.penetration })
    s.world.update(1 / 30)
    const chips = s.events.filter((e) => e.type === 'chip' && e.part === PILLAR)
    expect(chips.length).toBeGreaterThan(0)
    expect(isCut(s)).toBe(false)
    // the blocks that came out are where the rounds landed: within a block of the aim, never the length of the pillar
    const gone = goneOfPillar(s)
    for (const c of gone) expect(Math.abs(c.y - at)).toBeLessThanOrEqual(0.1 + 1e-6)
    expect(gone.length).toBeLessThan(4)
  })

  it('a pistol or a shotgun practically never cuts it', () => {
    expect(fireUntilCut(ROUNDS.pistol, middle, 100).shots).toBeNull()
    expect(fireUntilCut(ROUNDS.pellet, middle, 60, 9).shots).toBeNull()
  })

  for (const [name, height, below] of [
    ['under its top', (s: ReturnType<typeof setup>) => s.top - 0.3, true],
    ['in the middle', middle, true],
    ['at its foot', (s: ReturnType<typeof setup>) => s.bottom + 0.15, false],
  ] as const) {
    it(`cut ${name}: the concrete under and above the cut stays on its bars, only the cut is open, and the bond beam rests on the rest of the wall`, () => {
      const { shots, s, at } = fireUntilCut(ROUNDS.fifty, height, 60)
      expect(shots).not.toBeNull()
      for (let t = 0; t < 3; t += 1 / 30) s.world.update(1 / 30)
      // one cut: the blocks its crack breaks out past the band are its broken face, they do not part the stretch past it a second time
      expect(s.events.filter((e) => e.type === 'sever').length).toBe(1)
      // what came out is the cut and the blocks the rounds broke off there, the concrete above and under it stays, bonded to its bars (above it is cast with the
      // bond beam: it hangs from it on the bars, it does not drop off)
      const gone = goneOfPillar(s)
      const lowestGone = Math.min(...gone.map((c) => c.low))
      const highestGone = Math.max(...gone.map((c) => c.high))
      // the cut band and the blocks its crack breaks out past it: concrete fails across a section on a 45° crack, a section's depth along the member, so the face it
      // leaves reaches half the pillar's depth either side of the band (`CUT_CRACK_REACH` of game-destruction), and nothing farther
      const size = (s.world.serialize!().objects.find((o) => o.id === s.id)!.spec.parts.find((p) => p.id === PILLAR)!.shape as { size: number[] }).size
      const depth = Math.min(size[0]!, size[2]!)
      expect(lowestGone).toBeGreaterThanOrEqual(at - 0.16 - depth / 2)
      expect(highestGone).toBeLessThanOrEqual(at + 0.16 + depth / 2)
      if (below) expect(lowestGone).toBeGreaterThan(s.bottom + 0.2)
      // the bond beam stays up on the wall and the other pillars: nothing above the cut floats, and it does not fall either
      const beam = s.world.part(s.id, BEAM)!
      expect(['intact', 'damaged']).toContain(beam.status)
    })
  }
})

describe('a 40 mm grenade on the corner of a pillar', () => {
  // The owner's decision (2026-12-16) on the bars a charge bares and does not cut (bowed by its impulse, N. Jones, Structural Impact, Cambridge 1989, ch. 7; a bowed bar
  // buckles sooner, Perry-Robertson) stands. What changed is how much concrete the grenade takes: its wave crushes the face toward it by the law of a blow (`crushMember`
  // with `WaveWork.shock` of game-contracts, an engineering estimate of the work a charge's wave does on the face next to it), not a disc of fixed reach through the
  // pillar. Told no charge, the blast's 102.4 kJ stand for 0.12 kg of TNT at the arsenal's scale (the round's own 45 g crushes less still): 3 cm off the face, on
  // 20 cm of C25, its far face does not spall (UFC 3-340-02 §4-55, Eq. 4-178, `concreteSpall`: up to 0.13 m). It crushes the corner, it does
  // not cut the pillar, and nothing over it moves. The owner's decision (2026-12-20): accept the physics. A 40 mm grenade crushes the corner; what cuts a 20 cm pillar
  // is a block of C4 or an RPG warhead against it.
  it('takes its cover off at the corner and bares its corner bar; it does not cut the pillar, nothing collapses, and its concrete elsewhere stays', () => {
    const s = setup()
    // 45 g of TNT (a 40 mm HE grenade) going off a few centimetres off the pillar's corner, at chest height
    s.world.explode([s.x + 0.1, 1.3, s.z + 0.13], 102400, 4, 'test')
    for (let i = 0; i < 10; i++) s.world.update(0.1)
    const gone = goneOfPillar(s)
    expect(gone.length).toBeGreaterThan(0)
    expect(s.events.some((e) => e.type === 'expose' && e.part === PILLAR)).toBe(true)
    expect(s.events.some((e) => e.type === 'sever' && e.part === PILLAR), 'a crater, not a cut').toBe(false)
    expect(s.world.part(s.id, PILLAR)!.status).not.toBe('collapsed')
    expect(s.events.some((e) => e.type === 'collapse' && e.parts.includes(PILLAR))).toBe(false)
    // only around the blast
    for (const c of gone) expect(Math.abs(c.y - 1.3)).toBeLessThanOrEqual(0.5)
  })
})

describe('the cut of a pillar, drawn', () => {
  it('leaves lumps of concrete stuck on the bars where its blocks broke off, not the bare cage', () => {
    const piece = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } })
    const world = createDestruction({ seed: 1 })
    const id = world.add(piece.spec, { id: 'w' })
    const root = piece.build(THREE)
    const follower = piece.follow(root, world, id)!
    const part = piece.spec.parts.find((p: { id: string }) => p.id === PILLAR)!
    const [x, y, z] = part.position as Vec3
    const half = (part.shape as { size: number[] }).size.map((v) => v / 2)
    for (let k = 0; k < 80 && !world.part(id, PILLAR)!.chipped?.length; k++) world.shoot([x, y, z + 5], [0, 0, -1], ROUNDS.fifty.energy, ROUNDS.fifty.caliber, 'test', { penetration: ROUNDS.fifty.penetration })
    for (let k = 0; k < 10; k++) world.shoot([x, y, z + 5], [0, 0, -1], ROUNDS.fifty.energy, ROUNDS.fifty.caliber, 'test', { penetration: ROUNDS.fifty.penetration })
    world.update(1 / 30)
    follower.update()
    const gone = world.part(id, PILLAR)!.chipped!
    expect(gone.length).toBeGreaterThan(0)
    // the blocks are in the frame of the pillar as it is now: a cut through it parts it, and the stub's middle moves (`partAtCut` of game-destruction)
    const py = (world.serialize().objects.find((o) => o.id === id)!.spec.parts.find((p) => p.id === PILLAR)!.position as Vec3)[1]
    // broken stones, not boxes: a mesh of their own on the units the breach draws
    const units = root.getObjectByName('breach:wall_0_0')!.getObjectByName('breach-lumps') as THREE.InstancedMesh
    expect(units.geometry.type).not.toBe('BoxGeometry')
    root.updateMatrixWorld(true)
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion()
    let lumps = 0
    for (let i = 0; i < units.count; i++) {
      units.getMatrixAt(i, m)
      m.decompose(p, q, s)
      p.applyMatrix4(units.matrixWorld)
      // small pieces inside the pillar where its blocks are gone
      const inGone = gone.some((c) => Math.abs(p.y - (py + c.center[1])) <= c.size[1] / 2 && Math.abs(p.x - (x + c.center[0])) <= c.size[0] / 2)
      if (inGone && Math.abs(p.x - x) <= half[0]! && Math.abs(p.z - z) <= half[2]! && Math.max(s.x, s.y, s.z) <= 0.07) lumps++
    }
    expect(lumps).toBeGreaterThan(0)
    follower.dispose()
  })
})

describe('a burst sprayed over a pillar', () => {
  it('takes its concrete block by block where the rounds land and never strips it whole into a bare cage', () => {
    const s = setup()
    // a hundred rifle rounds climbing up the pillar from chest height, as a burst does
    for (let k = 0; k < 100; k++) {
      const y = 1.2 + (k % 25) * 0.04, x = s.x + ((k * 7) % 5 - 2) * 0.03
      s.world.shoot([x, y, s.z + 5], [0, 0, -1], ROUNDS.rifle.energy, ROUNDS.rifle.caliber, 'test', { penetration: ROUNDS.rifle.penetration })
    }
    s.world.update(1 / 30)
    const pillar = s.world.part(s.id, PILLAR)!
    expect(s.events.some((e) => e.type === 'fracture' && e.part === PILLAR)).toBe(false)
    expect(pillar.status).not.toBe('broken')
    const gone = pillar.chipped ?? []
    expect(gone.length).toBeGreaterThan(0)
    // only where the rounds went: between 1.2 and 2.2 m up, nothing at its foot or under the bond beam
    const local = (h: number) => h - (s.bottom + s.top) / 2
    for (const c of gone) {
      expect(c.center[1]).toBeGreaterThan(local(1.1))
      expect(c.center[1]).toBeLessThan(local(2.3))
    }
  })
})
