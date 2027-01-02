import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

// The partial fall (owner, 2026-12-20: "pode ter quedas onde ele cai de 4 e consegue subir novamente, e outras quedas completas"): the body catches itself on the hands and knees and gets
// straight up; which one a fall is reads the energy, the balance and the seed.
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const SEEDS = Array.from({ length: 200 }, (_, i) => pure.fallSeedOf({ direction: [0, 1], energy: 0.5 }, `body#${i}`))
/** A shove from behind that fells and is partial or complete over the seeds. */
const MIDDLING = 0.9
const shareComplete = (request: pure.FallRequest): number => SEEDS.filter((seed) => pure.fallOutcomeOf(request, seed) === 'complete').length / SEEDS.length

describe('fall outcome: on the hands and knees or all the way down', () => {
  it('a knockout always goes all the way down; a sweep and a body thrown back always do too (they cannot land on their hands)', () => {
    expect(shareComplete({ direction: [0.3, 1], cause: 'knockout', energy: 0.2 })).toBe(1)
    for (const energy of [0.2, 0.4, 1]) expect(shareComplete({ direction: [0, 1], cause: 'sweep', energy, balance: { base: 'guard', tiredness: 0 } })).toBe(1)
    expect(shareComplete({ direction: [0, -1], cause: 'shove', energy: 0.4 })).toBe(1)
  })

  it('a weak shove from behind tends to the hands and knees, a hard one all the way down; a middling one shows both over the seeds', () => {
    const margin = pure.shoveOutcomeOf(1, [0, 1]).margin
    expect(shareComplete({ direction: [0, 1], cause: 'shove', energy: margin * 1.05 })).toBeLessThan(0.35)
    expect(shareComplete({ direction: [0, 1], cause: 'shove', energy: 1, balance: { base: 'one-leg', tiredness: 1 } })).toBeGreaterThan(0.75)
    const middling = shareComplete({ direction: [0, 1], cause: 'shove', energy: MIDDLING })
    expect(middling).toBeGreaterThan(0.2)
    expect(middling).toBeLessThan(0.8)
  })

  it('tired or on one leg the body goes down further; the outcome is the same for the same request and seed', () => {
    const request: pure.FallRequest = { direction: [0, 1], cause: 'shove', energy: MIDDLING }
    expect(shareComplete({ ...request, balance: { base: 'one-leg', tiredness: 1 } })).toBeGreaterThan(shareComplete(request))
    for (const seed of SEEDS.slice(0, 20)) expect(pure.fallOutcomeOf(request, seed)).toBe(pure.fallOutcomeOf(request, seed))
  })

  it('a partial plan falls with the hands-and-knees clips, gets straight up and is never handed to the prone stance', () => {
    const seed = SEEDS.find((s) => pure.fallOutcomeOf({ direction: [0, 1], cause: 'shove', energy: MIDDLING }, s) === 'partial')!
    const plan = pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: MIDDLING }, seed)!
    expect(plan.partial).toBe(true)
    expect([plan.down, plan.up]).toEqual([pure.PARTIAL_CLIPS.down, pure.PARTIAL_CLIPS.up])
    expect(plan.lie).toBe(pure.PARTIAL_LIE)
    expect(pure.fallEndsProne(plan)).toBeNull()
    for (const id of [plan.down, plan.up]) expect(pure.fallClipIdsOf('shove')).toContain(id)
  }, 120000)
})

describe('fall outcome: the two ends of a push from behind (the same for a body of the area)', () => {
  it('all the way down it ends on the belly and gets up from there; caught it ends on the hands and knees and gets up from them', () => {
    const push: pure.FallRequest = { direction: [0, 1], cause: 'shove', energy: 0.9 }
    const complete = pure.fallOf(MAN, push, undefined, 'complete')!
    const partial = pure.fallOf(MAN, push, undefined, 'partial')!
    expect(complete.partial).toBeUndefined()
    expect(partial.partial).toBe(true)
    expect(complete.down).not.toBe(partial.down)
    const ends = (id: string): string => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!.keys.at(-1)!.posture
    expect(ends(complete.down)).toBe('prone_rest')
    expect(ends(partial.down)).toBe('all_fours')
    const end = (id: string): number => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!.duration - 1e-3
    expect(pure.groundPelvisHeightAt(MAN, complete.down, end(complete.down))).toBeLessThan(0.3)
    expect(pure.groundPelvisHeightAt(MAN, partial.down, end(partial.down))).toBeGreaterThan(0.4)
    // a body of the area gets up by the plan's own rise: from the belly, or from the hands and knees
    expect(complete.up).toBe('get_up')
    expect(partial.up).toBe(pure.PARTIAL_CLIPS.up)
    expect(pure.fallClipIdsOf('shove', 'forward')).toEqual(expect.arrayContaining([complete.down, complete.up, partial.down, partial.up]))
  }, 120000)
})

describe('fall outcome: the partial fall as played', () => {
  const ground = pure.ground.groundOf(MAN)
  const seed = SEEDS.find((s) => pure.fallOutcomeOf({ direction: [0, 1], cause: 'shove', energy: MIDDLING }, s) === 'partial')!
  /** The pelvis height and the lowest point of the hands and of each knee over the floor, frame by frame at 60 Hz: the fall, the breath on the hands and knees, the rise. */
  const played = (): { t: number; phase: 'fall' | 'rise'; pelvis: number; trunk: number; hands: number; kneeL: number; kneeR: number }[] => {
    const plan = pure.fallOf(MAN, { direction: [0, 1], cause: 'shove', energy: MIDDLING }, seed)!
    const down = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === plan.down)!
    const up = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === plan.up)!
    const motion = pure.fallMotionOf(MAN, plan)
    const rise = pure.createRiseMotion(MAN, pure.compileSequence(MAN, up), up)
    const pose = pure.createPose(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    const out = new Float64Array(3)
    const parts = (names: readonly string[]): number[] => names.map((n) => pure.ground.partIndex(n as pure.ground.GroundPart))
    const frames: ReturnType<typeof played> = []
    const read = (t: number, phase: 'fall' | 'rise'): void => {
      frames.push({
        t,
        phase,
        pelvis: posed.position[MAN.index.get('pelvis')! * 3 + 1]!,
        trunk: pure.ground.lowestOfParts(ground.volume, posed, parts(['trunk']), out),
        hands: Math.max(pure.ground.lowestOfParts(ground.volume, posed, parts(['handL']), out), pure.ground.lowestOfParts(ground.volume, posed, parts(['handR']), out)),
        kneeL: pure.ground.lowestOfParts(ground.volume, posed, parts(['kneeL']), out),
        kneeR: pure.ground.lowestOfParts(ground.volume, posed, parts(['kneeR']), out),
      })
    }
    const lying = motion.duration + plan.lie
    for (let t = 0; t < lying; t += 1 / 60) {
      const at = motion.sample(t, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(ground.volume, down, at, posed)
      read(t, 'fall')
    }
    for (let t = 0; t < rise.duration; t += 1 / 60) {
      const at = rise.sample(t, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(ground.volume, up, at, posed)
      read(lying + t, 'rise')
    }
    return frames
  }
  const frames = played()

  it('it lands on the hands and both knees, touching as the hands-and-knees posture does (TOUCH_BAND), and stays on them until it rises', () => {
    const landed = frames.filter((f) => f.phase === 'fall').at(-1)!
    for (const [name, value] of [['the hands', landed.hands], ['the left knee', landed.kneeL], ['the right knee', landed.kneeR]] as const) expect(value, name).toBeLessThan(pure.ground.TOUCH_BAND)
  })

  it('the trunk never reaches the floor and the pelvis never goes under the height it has on the hands and knees (less 5 cm)', () => {
    const fours = frames.filter((f) => f.phase === 'fall').at(-1)!.pelvis
    for (const f of frames) {
      expect(f.trunk, `the trunk at ${f.t.toFixed(2)} s`).toBeGreaterThan(0.15)
      // once down to it: the pelvis held over the hands and knees, never dropped to the floor
      if (f.pelvis < fours + 0.3) expect(f.pelvis, `the pelvis at ${f.t.toFixed(2)} s`).toBeGreaterThan(fours - 0.05)
    }
  })

  it('it gets up without a jump: the hand-over from the fall to the rise is where it was, and the pelvis moves less than 3 cm a frame (60 Hz) in the rise', () => {
    const last = frames.filter((f) => f.phase === 'fall').at(-1)!
    const rise = frames.filter((f) => f.phase === 'rise')
    expect(Math.abs(rise[0]!.pelvis - last.pelvis), 'the hand-over').toBeLessThan(0.02)
    for (let i = 1; i < rise.length; i++) expect(Math.abs(rise[i]!.pelvis - rise[i - 1]!.pelvis), `the pelvis at ${rise[i]!.t.toFixed(2)} s`).toBeLessThan(0.03)
    expect(rise.at(-1)!.pelvis).toBeGreaterThan(0.85)
  })
})
