import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Up off the belly one leg first (owner, 2026-12-22: "a subida quando cai de frente aconteceu, mas não com uma perna dobrando primeiro que a outra — as duas juntas"): every rise that goes over
 * the belly onto the hands and knees (face down after a fall from behind, and every rise that rolls onto the belly: from the back, from a side, from a hip), firm and one leg after the other, as a
 * body plays it (`createRiseMotion`), 60 frames a second: the leading knee passes 90 degrees of flexion before the other passes 45. The leading knee is the leg that goes ahead after
 * (`riseFromFours`): on the one-leg forms the strong side's (a right-handed body's right).
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const RISES = pure.ground.groundAnimationsOf(MAN).filter((a) => a.keys.some((k) => k.posture === 'prone_rest') && a.keys.some((k) => k.posture === 'all_fours') && a.id.includes('get_up'))

const kneeAngles = (id: string): { t: number; L: number; R: number }[] => {
  const animation = RISES.find((a) => a.id === id)!
  const motion = pure.createRiseMotion(MAN, pure.compileSequence(MAN, animation), animation)
  const pose = pure.createPose(MAN)
  const posed = pure.createPosedSkeleton(MAN)
  const ground = pure.ground.groundOf(MAN)
  const from = animation.keys.find((k) => !k.between && k.posture === 'prone_rest')!.t
  const out: { t: number; L: number; R: number }[] = []
  for (let t = from; t < motion.duration; t += 1 / 60) {
    pure.ground.placeGroundFrame(ground.volume, animation, motion.sample(t, pose), (pure.poseSkeleton(MAN, pose, posed, false), posed))
    const at = (j: string): number[] => {
      const i = MAN.index.get(j)! * 3
      return [posed.position[i]!, posed.position[i + 1]!, posed.position[i + 2]!]
    }
    const knee = (s: 'L' | 'R'): number => {
      const [h, k, a] = [at(`hip${s}`), at(`knee${s}`), at(`ankle${s}`)]
      const u = h.map((v, i) => v - k[i]!)
      const v = a.map((x, i) => x - k[i]!)
      return 180 - (Math.acos((u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI
    }
    out.push({ t, L: knee('L'), R: knee('R') })
  }
  return out
}

describe('up off the belly one leg first', () => {
  it('covers every rise over the belly, the face-down one and the one-leg forms of both sides among them', () => {
    const ids = RISES.map((a) => a.id)
    for (const id of ['get_up', 'knockout_get_up_back', 'knockout_get_up_left', 'shove_get_up_left', 'shove_get_up_right', pure.ground.tiredRiseIdOf('get_up', 'r', false), pure.ground.tiredRiseIdOf('get_up', 'l', true)]) expect(ids).toContain(id)
  })

  it('a body that names its hand brings its strong knee off the belly first, firm or on one leg, whatever way it fell (`fallOf`)', () => {
    const firm = new Set<string>()
    for (const handedness of ['right', 'left'] as const)
      for (const cause of ['shove', 'knockout', 'sweep'] as const)
        for (let a = 0; a < 8; a++)
          for (let seed = 1; seed <= 40; seed++) {
            const direction = [Math.sin((a * Math.PI) / 4), Math.cos((a * Math.PI) / 4)] as const
            const plan = pure.fallOf(MAN, { cause, direction, energy: 0.9, handedness }, seed, 'complete')
            const rise = plan && RISES.find((r) => r.id === plan.up)
            if (!rise) continue
            if (plan.rise === 'firm') firm.add(rise.id)
            const knee = rise.keys.find((k) => k.posture.startsWith('prone_knee_'))!.posture
            expect(knee, `${handedness} ${cause} ${a} ${seed}: ${rise.id}`).toBe(handedness === 'right' ? 'prone_knee_r' : 'prone_knee_l')
          }
    // the firm forms among them: off the back, a side and a hip, and face down, both hands
    for (const id of ['knockout_get_up_back', 'knockout_get_up_back_firm_r', 'shove_get_up_left', 'shove_get_up_left_firm_r', 'shove_get_up_right_firm_l', 'get_up', 'get_up_firm_r']) expect([...firm], id).toContain(id)
  })

  it.each(RISES.map((a) => a.id))('%s: the leading knee passes 90 degrees before the other passes 45', (id) => {
    const animation = RISES.find((a) => a.id === id)!
    const lead = animation.keys.find((k) => k.posture.startsWith('prone_knee_'))!.posture.endsWith('_r') ? 'R' : 'L'
    const other = lead === 'L' ? 'R' : 'L'
    // the tired forms lead with the strong side's knee, the leg that goes ahead after (`rise_lunge_m`: the right)
    if (id.includes('_tired_')) expect(lead).toBe(/_tired_r/.test(id) ? 'R' : 'L')
    const frames = kneeAngles(id)
    const bent = frames.find((f) => f[lead] > 90)
    const follows = frames.find((f) => f[other] > 45)
    expect(bent, `${id}: the ${lead} knee never past 90`).toBeDefined()
    expect(follows, `${id}: the ${other} knee never past 45`).toBeDefined()
    expect(bent!.t, `${id}: the ${lead} knee past 90 at ${bent!.t.toFixed(2)} s, the ${other} past 45 at ${follows!.t.toFixed(2)} s`).toBeLessThan(follows!.t)
  }, 60000)
})
