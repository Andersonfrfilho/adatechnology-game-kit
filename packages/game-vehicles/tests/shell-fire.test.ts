import { describe, expect, it } from 'vitest'
import { SHELL_FIRE, burnShare } from '../src'
import { makeKit } from './helpers/kit'

/**
 * A burnt-out shell burns what it has and goes out (owner's decision, 2026-12-01): the low fire lasts a few minutes, dies down, the smoke goes on a while
 * and ends, and from then on the wreck gives off nothing. It used to burn for ever: three sources, their flames and smoke and their cost in every frame.
 */
const kit = makeKit({ locale: 'en' })

function burnt() {
  return kit.build('proto', 'intact', { flags: { burnt: true } })
}

function run(c: ReturnType<typeof burnt>, time: number): void {
  for (let t = 0; t < time; t += 1 / 30) kit.tick(c, 1 / 30)
}

describe('the fire of a burnt-out shell', () => {
  it('starts with a fire over the engine, one in the cabin and smoke', () => {
    const c = burnt()
    expect(c.emitters.filter((e) => e.kind === 'fire').length).toBe(2)
    expect(c.emitters.filter((e) => e.kind === 'black').length).toBe(1)
    run(c, 2)
    expect(c.particles.length).toBeGreaterThan(0)
  })

  it('goes out: the cabin first, the engine after, the smoke last, and then nothing', () => {
    const c = burnt()
    run(c, SHELL_FIRE.cabinSeconds + 1)
    expect(c.emitters.filter((e) => e.kind === 'fire').length).toBe(1)
    run(c, SHELL_FIRE.engineSeconds - SHELL_FIRE.cabinSeconds)
    expect(c.emitters.filter((e) => e.kind === 'fire').length).toBe(0)
    expect(c.emitters.filter((e) => e.kind === 'black').length).toBe(1)
    run(c, SHELL_FIRE.smokeSeconds - SHELL_FIRE.engineSeconds)
    expect(c.emitters.filter((e) => e.kind === 'fire' || e.kind === 'black').length).toBe(0)
    // the last puffs rise and fade, and the cold shell has nothing left in the air
    run(c, 20)
    expect(c.particles.length).toBe(0)
  })

  it('dies down before it ends: less in its last half minute than at full', () => {
    expect(burnShare(SHELL_FIRE.dieDownSeconds * 2)).toBe(1)
    expect(burnShare(SHELL_FIRE.dieDownSeconds / 2)).toBeCloseTo(0.5)
    expect(burnShare(0)).toBe(0)
    const full = burnt()
    run(full, 10)
    const low = burnt()
    run(low, SHELL_FIRE.smokeSeconds - 6)
    run(full, 0)
    expect(low.particles.length).toBeLessThan(full.particles.length / 2)
  })
})
