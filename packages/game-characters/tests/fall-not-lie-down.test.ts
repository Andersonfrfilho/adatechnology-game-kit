import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A fall is not lying down (owner, 2026-12-21: "precisa adicionar animações de quedas, não usar a de deitar; são coisas bem diferentes"; "rasteira tira o pé de apoio"): no way a body goes
 * down off its feet (every cause made, the player's as the bodies', a fall caught on the hands and knees) plays `lie_down` or goes on into it; that clip is the body that lies down on purpose.
 * A sweep drops the body on its back or a side, never face first.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const LIE_DOWN = 'lie_down'
/** Every way a body is thrown (its own frame: +x its left, +z its front), every 30 degrees. */
const DIRECTIONS = Array.from({ length: 12 }, (_, i) => [Math.sin((i * Math.PI) / 6), Math.cos((i * Math.PI) / 6)] as const)

describe('a fall never plays the lie-down', () => {
  it.each(pure.FALL_CAUSES_MADE)('%s: no clip a fall of it may play is the lie-down', (cause) => {
    const ids = pure.fallClipIdsOf(cause)
    expect(ids.length, cause).toBeGreaterThan(0)
    expect(ids, cause).not.toContain(LIE_DOWN)
  })

  it.each(pure.FALL_CAUSES_MADE)('%s: every planned fall, every way, hard or light, all the way down or caught: neither its clips nor where it ends lead into the lie-down', (cause) => {
    let planned = 0
    for (const direction of DIRECTIONS)
      for (const energy of [0.3, 0.6, 1])
        for (const outcome of ['complete', 'partial'] as const) {
          const plan = pure.fallOf(MAN, { direction, cause, energy }, undefined, outcome)
          if (!plan) continue
          planned++
          const at = `${cause} ${direction.map((v) => v.toFixed(2)).join(',')} ${energy} ${outcome}`
          expect(plan.down, at).not.toBe(LIE_DOWN)
          expect(plan.up, at).not.toBe(LIE_DOWN)
          // the player's handing over to the floor stance after a fall that ends face down (`fallEndsProne`): it may only take the body lying where it is, never play the lie-down from a posture of it
          expect(pure.fallEndsProne(plan)?.from ?? null, at).toBeNull()
          expect(pure.ground.groundAnimationsOf(MAN).find((a) => a.id === plan.down)!.keys.some((k) => k.posture === 'prone_rest' && cause === 'sweep'), `${at}: a sweep face down`).toBe(false)
        }
    expect(planned, cause).toBeGreaterThan(0)
  }, 120000)

  it('a sweep is never caught on the hands and knees: every way, every energy, 200 seeds, the plan falls with a sweep clip (review, 2026-12-21: 10% ended face first on all fours)', () => {
    const downs = Object.values(pure.SWEEP_CLIPS).map((clips) => clips.down)
    for (const direction of DIRECTIONS)
      for (const energy of [0.3, 0.6, 1])
        for (let i = 0; i < 200; i++) {
          const request: pure.FallRequest = { direction, cause: 'sweep', energy }
          const plan = pure.fallOf(MAN, request, pure.fallSeedOf(request, `body#${i}`))!
          const at = `${direction.map((v) => v.toFixed(2)).join(',')} ${energy} seed ${i}`
          expect(downs, at).toContain(plan.down)
          expect(plan.partial, at).toBeUndefined()
        }
    // asked for a partial one, a sweep still goes all the way down
    expect(downs).toContain(pure.fallOf(MAN, { direction: [0, 1], cause: 'sweep', energy: 0.4 }, undefined, 'partial')!.down)
    expect(pure.fallClipIdsOf('sweep')).not.toContain(pure.PARTIAL_CLIPS.down)
  }, 120000)

  it('a sweep drops the body on its back or a side, fast (the measured fall), the feet out from under it first', () => {
    for (const side of ['back', 'left', 'right'] as const) {
      const clips = pure.SWEEP_CLIPS[side]
      const animation = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === clips.down)!
      const postures = animation.keys.filter((k) => !k.between).map((k) => k.posture)
      expect(postures[1], side).toMatch(/^sweep_off_/)
      expect(postures.at(-1), side).toBe(side === 'back' ? 'ko_supine' : side === 'left' ? 'ko_side_l' : 'ko_side_r')
      // the rise goes from where the fall ends
      expect(pure.ground.groundAnimationsOf(MAN).find((a) => a.id === clips.up)!.keys[0]!.posture, side).toBe(postures.at(-1))
    }
    const plan = pure.fallOf(MAN, { direction: [0, -1], cause: 'sweep', energy: 1 }, undefined, 'complete')!
    const stature = MAN.measures.stature
    expect(pure.fallPelvisHeightAt(MAN, plan, pure.FALL_MEASURED.within + 0.01)).toBeLessThan(pure.FALL_MEASURED.pelvisBelow * stature)
  }, 120000)
})
