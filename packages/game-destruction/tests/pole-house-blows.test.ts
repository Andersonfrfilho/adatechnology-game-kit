import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, Vec3 } from '../src'

type Yield = Extract<DestructionEvent, { type: 'yield' }>

/** The padrão de entrada as the furniture area lays it in the whole house (`?area=house_complete`), where it stands there. */
const house = JSON.parse(readFileSync(new URL('./fixtures/service-entrance-house.json', import.meta.url), 'utf8')) as { position: Vec3; spec: DestructibleSpec }
const P = house.position

// the M32's 40 mm round (game-weapons `m79_40mm`): 102.4 kJ, 45 g of TNT, a 90 g steel case in 250 pieces
const GRENADE = { energy: 102400, radius: 12, options: { charge: { tnt: 0.045, casing: { mass: 0.09, material: 'steel', fragments: 250, chargeMass: 0.032, gurneyVelocity: 2700 } } } }
// a 7.62x39 round
const RIFLE = { energy: 2000, caliber: 7.62 }

const setUp = () => {
  const world = createDestruction({ seed: 3 })
  world.add(house.spec, { id: 'pole', position: P })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const settle = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) world.update(1 / 60)
  }
  const yields = (): Yield[] => events.filter((e): e is Yield => e.type === 'yield')
  /** A round gone off `off` metres in front of the axis (0.17: on the face of the base, 0.12: in the hole the ones before broke out of it, as the room's rounds do). */
  const grenade = (i: number, off = 0.17): void => {
    world.explode([P[0] + 0.03 * ((i % 3) - 1), 0.2, P[2] - off], GRENADE.energy, GRENADE.radius, 'player', GRENADE.options as never)
    settle(0.5)
  }
  return { world, events, settle, yields, grenade }
}

describe('the padrão of the whole house under rifle fire and grenades at its base', () => {
  it('rifle rounds on its foot break the concrete out to the bars, cut them one by one and the pole comes down; the stub stays set in the ground', () => {
    const h = setUp()
    // a round digs only its crater (two calibres) and its tunnel: the 30 cm foot takes hundreds of rounds before it is cut
    for (let i = 0; i < 800 && h.yields().at(-1)?.moment !== 0; i++) {
      h.world.shoot([P[0] + 0.1 * ((i % 3) - 1), 0.12 + 0.006 * (i % 4), P[2] - 3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test')
      h.settle(0.05)
    }
    const moments = h.yields().map((y) => y.moment)
    expect(moments.length, 'the foot is cut and what stands above it leans on its bars').toBeGreaterThan(1)
    expect(moments.at(-1), 'every bar cut through').toBe(0)
    // the foot above the cut stood on those bars only: it comes down with what stood on it, never left standing over the cut (CLAUDE.md §12)
    const cut = h.yields()[0]!.point[1]
    for (const y of [cut + 0.2, 0.7]) {
      const sight = h.world.raycast([P[0], y, P[2] - 3], [0, 0, 1], 6)
      expect(sight?.object === 'pole' && sight.part === 'concrete' ? sight.point : null, `nothing of the foot left at ${y.toFixed(2)} m`).toBeNull()
    }
    expect(Math.abs(h.yields()[0]!.point[1] - 0.12), 'at the height of the rounds').toBeLessThan(0.1)
    expect(h.events.some((e) => e.type === 'expose'), 'the bars show').toBe(true)
    expect(h.events.some((e) => e.type === 'collapse'), 'the pole comes down').toBe(true)
    expect(h.world.fixedInPlace('pole')).toBe(true)
  })

  it('rifle rounds fired from a standing man 2.2 m off, down at 30 cm up its foot, cut it as well: where the blocks they broke out at the front lie under ones out at the back, no concrete stands on concrete and the pole comes down', () => {
    const h = setUp()
    const eye: Vec3 = [P[0], 1.6, P[2] - 2.2]
    // a round digs only its crater (two calibres) and its tunnel: hundreds of them before the foot is cut
    for (let i = 0; i < 800 && !h.events.some((e) => e.type === 'collapse'); i++) {
      const at: Vec3 = [P[0], 0.3 + 0.006 * (i % 4), P[2]]
      const d: Vec3 = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]
      const l = Math.hypot(...d)
      h.world.shoot(eye, [d[0] / l, d[1] / l, d[2] / l], RIFLE.energy, RIFLE.caliber, 'test')
      h.settle(0.05)
    }
    expect(h.yields().length, 'the foot gives where it was cut').toBeGreaterThan(0)
    expect(Math.abs(h.yields()[0]!.point[1] - 0.3), 'at the height of the rounds').toBeLessThan(0.1)
    expect(h.events.some((e) => e.type === 'expose'), 'the bars show').toBe(true)
    expect(h.events.some((e) => e.type === 'collapse'), 'the pole comes down').toBe(true)
    expect(h.world.fixedInPlace('pole')).toBe(true)
  })

  it('grenades at its base cut the concrete there, their case pieces cut the bars bared at the cut, and the pole comes down', () => {
    const h = setUp()
    // a grenade breaks out the cover of the base; the concrete behind it, held by the bars, goes only as the blasts and pieces take it: 19 of them. The 30 cm base is
    // cast in blocks of 10 cm every way (`unitDepth`): cast as deep as the base, every block a round broke out of the face went through it, and twelve cut it
    for (let i = 0; i < 20 && h.yields().at(-1)?.moment !== 0; i++) h.grenade(i)
    expect(h.yields().length).toBeGreaterThan(1)
    expect(h.yields().at(-1)!.moment, 'the pieces of the cases cut every bar at the cut').toBe(0)
    expect(h.events.some((e) => e.type === 'collapse')).toBe(true)
  })

  it('grenades that go off in the hole the first ones broke out of the base (where the next rounds strike) still cut its bars: their pieces fly from inside it', () => {
    const h = setUp()
    h.grenade(0)
    // each 45 g round crushes about a block of 10 cm of the base by the work of its wave on the face (`crushMember`): 16 rounds, about as many as at its face (above)
    for (let i = 1; i < 20 && h.yields().at(-1)?.moment !== 0; i++) h.grenade(i, 0.12)
    expect(h.yields().length).toBeGreaterThan(1)
    expect(h.yields().at(-1)!.moment).toBe(0)
    expect(h.events.some((e) => e.type === 'collapse')).toBe(true)
  })

  it('a grenade flying at the cut its first blast opened meets the bars there, never passes through the pole to go off behind it', () => {
    const h = setUp()
    // the first round goes off on the face of the base, as it does in the room
    h.world.explode([P[0], 0.19, P[2] - 0.16], GRENADE.energy, GRENADE.radius, 'player', GRENADE.options as never)
    h.settle(0.5)
    expect(h.world.part('pole', 'concrete')!.chipped!.length, 'the blast broke the base out to its bars').toBeGreaterThan(0)
    // the next round flies the same line, a body 4 cm across: it meets what its middle or its rim meets first (as the room sweeps a flying body); flown at a bar
    // of the cage it strikes it (between two bars 10 cm apart a 4 cm body would pass, as it would in a real cage)
    const along = (x: number, y: number) => {
      let best: ReturnType<typeof h.world.raycast> = null
      for (const [dx, dy] of [[0, 0], [0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]] as const) {
        const hit = h.world.raycast([x + dx, y + dy, P[2] - 20], [0, 0, 1], 25, { body: true })
        if (hit && (!best || hit.distance < best.distance)) best = hit
      }
      return best
    }
    for (const [x, y] of [[P[0], 0.19], [P[0], 0.12], [P[0] + 0.1, 0.15], [P[0] - 0.1, 0.15]] as const) {
      const hit = along(x, y)
      expect(hit?.object, `at x ${(x - P[0]).toFixed(2)}, y ${y}`).toBe('pole')
      expect(hit!.point[2], 'on the pole, not past it').toBeLessThan(P[2] + 0.16)
    }
  })
})
