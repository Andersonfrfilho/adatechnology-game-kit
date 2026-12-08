import { describe, expect, it } from 'vitest'
import { THROW_CHARGE, throwSpeedOf } from '@adatechnology/game-weapons'
import type { Vec3 } from '@adatechnology/game-destruction'

import { createThrownBlades } from '../src/thrown-blades'
import type { BladeHit, BladePiece } from '../src/thrown-blades'
import { chargedBowShots, chargedThrowSpeed, createChargeHold } from '../src/charge-hold'

// A blade thrown end over end (owner, 2026-12-08) bites into soft stuff when its edge leads and it has the energy, and is held there by that stuff alone; it bounces off steel.

/** A wall at z = -`at`: a flat board of `material`, the blade thrown straight at it along -z from z = 0. */
const setup = (material: { penetration: number; slash?: number }, at: number, weapon = 'axe', mass = 1.3) => {
  const position = { x: 0, y: 1.5, z: 0 }
  const piece: BladePiece = { velocity: [0, 0, 0], angularVelocity: [0, 0, 0], held: false, sleeping: false, mass, root: { position } }
  const struck: { energy: number }[] = []
  const pinned: Vec3[] = []
  const blades = createThrownBlades({
    piece: () => piece,
    material: () => material,
    strike: (_hit: BladeHit, blow) => void struck.push({ energy: blow.energy }),
    pin: (_id, point) => void pinned.push(point),
  })
  /** Throws it at `speed`; the physics carries it straight to the wall, where the room's impact of a thrown thing asks the blade first. Whether it bit in. */
  const fly = (speed: number): boolean => {
    piece.velocity = [0, 0, -speed]
    blades.launch('axe#1', weapon, [0, 0, -1], speed)
    position.z = -at + 0.2
    blades.update()
    return blades.meet('axe#1', { object: 'wall', part: 'board', point: [0, 1.5, -at], normal: [0, 0, 1] })
  }
  return { piece, struck, pinned, blades, fly }
}

describe('a blade thrown end over end', () => {
  // one turn of the blade: a throw's spin is its speed over the arm's length, so it has turned once at 2π arm lengths, whatever the speed
  const oneTurn = 2 * Math.PI * THROW_CHARGE.armLength
  const fullSpeed = throwSpeedOf(1.3, 1)

  it('turns top forward as it leaves the hand, about the level axis across the throw', () => {
    const { piece, blades } = setup({ penetration: 9, slash: 1.5 }, 10)
    piece.velocity = [0, 0, -fullSpeed]
    blades.launch('axe#1', 'axe', [0, 0, -1], fullSpeed)
    // a turn about -x carries the top (+y) toward -z, the way it goes
    expect(piece.angularVelocity[0]).toBeLessThan(0)
    expect(Math.hypot(...piece.angularVelocity)).toBeCloseTo(fullSpeed / THROW_CHARGE.armLength, 6)
  })

  it('is no blade in flight when it was never thrown: a thing thrown bounces', () => {
    const { blades } = setup({ penetration: 9, slash: 1.5 }, oneTurn)
    expect(blades.meet('axe#1', { object: 'wall', part: 'board', point: [0, 1.5, -oneTurn], normal: [0, 0, 1] })).toBe(false)
  })

  it('bites into soft wood at one turn and stays there, held by the board', () => {
    const { piece, struck, pinned, blades, fly } = setup({ penetration: 9, slash: 1.5 }, oneTurn)
    expect(fly(fullSpeed)).toBe(true)
    expect(struck).toEqual([{ energy: expect.closeTo(0.5 * 1.3 * fullSpeed * fullSpeed, 6) }])
    expect(piece.held, 'the renderer does not move it any more').toBe(true)
    expect(piece.velocity).toEqual([0, 0, 0])
    expect(pinned.length).toBe(1)
    expect(blades.lodged('axe#1')).toMatchObject({ object: 'wall', part: 'board' })
  })

  it('falls when the board round it breaks', () => {
    const { piece, blades, fly } = setup({ penetration: 9, slash: 1.5 }, oneTurn)
    fly(fullSpeed)
    blades.event({ type: 'fracture', object: 'wall', part: 'board', point: [0, 1.6, -oneTurn] } as Parameters<typeof blades.event>[0])
    expect(piece.held).toBe(false)
    expect(piece.velocity[1], 'it leaves away from where the stuff went: down').toBeLessThan(0)
    expect(blades.lodged('axe#1')).toBeUndefined()
  })

  it('bounces when it meets the wall handle first (half a turn)', () => {
    const { piece, struck, fly } = setup({ penetration: 9, slash: 1.5 }, oneTurn * 1.5)
    expect(fly(fullSpeed)).toBe(false)
    expect(struck).toEqual([])
    expect(piece.held).toBe(false)
  })

  it('a kitchen knife thrown point first sticks in soft wood and in hardwood at a full throw, its point concentrating the energy; a weak toss only marks the board', () => {
    // a kitchen knife of 0.2 kg: a full throw carries about 30 J; on its 2 mm point that goes centimetres in, where on the face of a 9 mm round it would go 5 mm into pine
    const knife = 0.2
    expect(setup({ penetration: 9, slash: 1.5 }, oneTurn, 'knife', knife).fly(throwSpeedOf(knife, 1))).toBe(true)
    expect(setup({ penetration: 14, slash: 1.2 }, oneTurn, 'knife', knife).fly(throwSpeedOf(knife, 1))).toBe(true)
    expect(setup({ penetration: 9, slash: 1.5 }, oneTurn, 'knife', knife).fly(1.5)).toBe(false)
  })

  it('a club thrown is no blade: it bounces whatever it meets', () => {
    expect(setup({ penetration: 9, slash: 1.5 }, oneTurn, 'baseball_bat', 1).fly(fullSpeed)).toBe(false)
  })

  it('bounces off steel, which a blade does not cut', () => {
    const { blades, fly } = setup({ penetration: 120, slash: 0.2 }, oneTurn)
    expect(fly(fullSpeed)).toBe(false)
    expect(blades.meet('axe#1', { object: 'wall', part: 'board', point: [0, 1.5, -oneTurn], normal: [0, 0, 1] }), 'met once: it is not in flight any more').toBe(false)
  })
})

describe('hold to charge', () => {
  it('throws harder the longer the wind-up is held, up to the full wind-up', () => {
    const charge = createChargeHold()
    const speeds = [0, 0.3, 0.6, 0.9, 2].map((held) => {
      charge.begin('throw', 10)
      return chargedThrowSpeed(1.3, charge.end('throw', 10 + held)!)
    })
    for (let index = 1; index < speeds.length; index++) expect(speeds[index]).toBeGreaterThanOrEqual(speeds[index - 1]!)
    expect(speeds[3]).toBeGreaterThan(speeds[0]! * 2)
    expect(speeds[4]).toBeCloseTo(speeds[3]!, 9)
  })

  it('shows how far it is charged while held, and nothing once let go', () => {
    const charge = createChargeHold()
    charge.begin('bow', 0)
    expect(charge.kind).toBe('bow')
    expect(charge.share(0.5)).toBeGreaterThan(charge.share(0.1))
    expect(charge.share(5)).toBe(1)
    expect(charge.end('throw', 1), 'a throw was not being charged').toBeUndefined()
    expect(charge.end('bow', 1)).toBe(1)
    expect(charge.share(2)).toBe(0)
  })

  it('looses an arrow with the energy of the draw: a full draw has it all, a snap a tenth', () => {
    const shot = { origin: [0, 0, 0], direction: [0, 0, -1], energy: 100, caliber: 9, caliberId: 'arrow', speed: 90, energyAt: () => 80, pellet: 0, weapon: 'bow_compound' } as Parameters<typeof chargedBowShots>[0][number]
    const full = chargedBowShots([shot], 1)[0]!
    const snap = chargedBowShots([shot], 0)[0]!
    expect(full.energy).toBeCloseTo(100, 9)
    expect(full.speed).toBeCloseTo(90, 9)
    expect(snap.energy).toBeCloseTo(10, 9)
    expect(snap.energyAt(10)).toBeCloseTo(8, 9)
    expect(snap.speed).toBeCloseTo(90 * Math.sqrt(0.1), 9)
  })

  it('a bow held drawn too long tires the arm: the view sways after the steady seconds, the draw creeps and the arrow carries less', () => {
    const shot = { origin: [0, 0, 0], direction: [0, 0, -1], energy: 100, caliber: 9, caliberId: 'arrow', speed: 90, energyAt: () => 80, pellet: 0, weapon: 'recurve_bow' } as Parameters<typeof chargedBowShots>[0][number]
    const draw = { peakN: 178, letOff: 0, strokeM: 0.52, storage: 0.53, efficiency: 0.8 }
    const run = (seconds: number): { energy: number; turned: number; firstSecond: number } => {
      let turned = 0
      let firstSecond = 0
      let energy = 0
      const charge = createChargeHold({ turn: (pitch, yaw) => void (turned += Math.hypot(pitch, yaw)), seed: 4 })
      charge.begin('bow', 0)
      for (let t = 0; t < seconds; t += 1 / 60) {
        charge.step(1 / 60, draw)
        if (t < 1) firstSecond = turned
      }
      charge.loose(seconds, () => void (energy = charge.bowShots([shot])[0]!.energy))
      return { energy, turned, firstSecond }
    }
    const steady = run(2)
    expect(steady.firstSecond).toBe(0)
    expect(steady.energy).toBeCloseTo(100, 6)
    const long = run(20)
    expect(long.turned).toBeGreaterThan(0.01)
    expect(long.energy).toBeLessThan(80)
    expect(createChargeHold().bowShots([shot])[0]!.energy, 'no bow being loosed: the shot as it is').toBe(100)
  })
})
