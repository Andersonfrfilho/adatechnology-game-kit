import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * What a body on the floor shows of a punch to the hips, an arm or a leg (owner: "todo golpe que acerta tem reação visível no oponente"): the limb hit is drawn in and the other one stays, the hips turn under
 * a chest that stays, on its back, face down and on its side; and it does not jump off the floor for it.
 */
const BODIES = {
  man: pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' })),
  woman: pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 34, build: 1, muscularity: 'medium' })),
}
/** The clips that lay a body down, and whether it ends on its face. */
const LYING = [['knockout_back', false], ['shove_fall_forward', true], ['knockout_left', false], ['knockout_right', false]] as const

const lyingWith = (skeleton: pure.Skeleton, clip: string, region: pure.GroundBlowRegion | null, side = 1) => {
  const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!
  const t = animation.duration - 1e-6
  const pose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, animation), t, pose)
  const posed = pure.createPosedSkeleton(skeleton)
  const place = (): void => {
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
  }
  place()
  const prone = pure.liesProne(skeleton, posed)
  if (region) {
    pure.layGroundKickReaction(skeleton, pose, region, side, 1, prone)
    place()
  }
  const at = (joint: string): number[] => [0, 1, 2].map((c) => posed.position[skeleton.index.get(joint)! * 3 + c]!)
  /** A joint from the pelvis: what the body itself does, wherever it is placed. */
  const from = (joint: string): number[] => at(joint).map((v, c) => v - at('pelvis')[c]!)
  return { at, from, prone }
}
const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, c) => v - b[c]!))
/** Moved this much, a limb is seen to move; the other stays within the rest; metres. */
const SEEN = 0.08
const STAYS = 0.02
/** The pelvis comes off the floor by this at most, metres. */
const LIFT = 0.06
/** One hip over the other by less than this, it lies flat, metres. */
const FLAT = 0.05

describe.each(LYING)('a punch to a body lying by %s', (clip, prone) => {
  it.each(Object.keys(BODIES) as (keyof typeof BODIES)[])('draws in the arm or the leg hit and turns the hips: the %s', (who) => {
    const skeleton = BODIES[who]
    const rest = lyingWith(skeleton, clip, null)
    expect(rest.prone).toBe(prone)
    const rows: string[] = []
    const wrong: string[] = []
    for (const [region, ends] of [['armL', 'wrist'], ['armR', 'wrist'], ['legL', 'ankle'], ['legR', 'ankle']] as const) {
      const hit = lyingWith(skeleton, clip, region)
      const own = region.slice(-1)
      const other = own === 'L' ? 'R' : 'L'
      const moved = apart(hit.from(ends + own), rest.from(ends + own))
      const still = apart(hit.from(ends + other), rest.from(ends + other))
      const lift = hit.at('pelvis')[1]! - rest.at('pelvis')[1]!
      const row = `${clip} ${who} ${region}: ${ends} ${(moved * 100).toFixed(1)} cm, the other ${(still * 100).toFixed(1)}, pelvis up ${(lift * 100).toFixed(1)}`
      rows.push(row)
      if (moved < SEEN || still > STAYS || Math.abs(lift) > LIFT) wrong.push(row)
    }
    for (const side of [1, -1]) {
      const hit = lyingWith(skeleton, clip, 'hips', side)
      /** The angle a line across the body turned by, degrees. */
      const turn = (joint: string): number => {
        const [a, b] = [hit, rest].map(({ at }) => at(`${joint}L`).map((v, c) => v - at(`${joint}R`)[c]!)) as [number[], number[]]
        return (Math.acos(Math.min(1, a.reduce((sum, v, c) => sum + v * b[c]!, 0) / (Math.hypot(...a) * Math.hypot(...b)))) * 180) / Math.PI
      }
      const lift = hit.at('pelvis')[1]! - rest.at('pelvis')[1]!
      const knee = apart(hit.from('kneeL'), rest.from('kneeL'))
      // what is up goes away from the blow, on its back as on its face: the hip on that side comes up (on its side one is over the other already)
      const up = ({ at }: typeof rest): number => at('hipL')[1]! - at('hipR')[1]!
      const away = (up(hit) - up(rest)) * side
      const row = `${clip} ${who} hips from ${side}: hips ${turn('hip').toFixed(0)} deg, shoulders ${turn('shoulder').toFixed(0)}, knee ${(knee * 100).toFixed(1)} cm, pelvis up ${(lift * 100).toFixed(1)}, hip off the blow ${(away * 100).toFixed(1)}`
      rows.push(row)
      if ((Math.abs(up(rest)) < FLAT && away <= 0) || turn('hip') < 10 || turn('shoulder') > turn('hip') || knee < SEEN || Math.abs(lift) > LIFT) wrong.push(row)
    }
    console.log(rows.join('\n'))
    expect(wrong).toEqual([])
  }, 120000)
})
