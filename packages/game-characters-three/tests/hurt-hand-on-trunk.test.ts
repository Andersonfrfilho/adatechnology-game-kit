import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createHurtHand, layFlinch } from '../src/test-area/mannequin-npc'

/**
 * The hand a body puts on the place it was hit (owner, 2026-12-20: "o braço entra na barriga quando o NPC leva a mão ao local da dor"): the palm lies ON the skin of the stomach or the ribs, and
 * no skin of the arm (the elbow, the forearm, the hand) lies inside the trunk past what the resting arm presses (`armTrunkDepths` against the reference pose). Read after the fold the blow gives
 * (`BodyBlowLayer`) and the flinch, on a man, a woman and a child, at every place, the hand held (weight 1). Before: the forearm and the hand 7 to 38 mm in the trunk; now the elbow, the forearm and the
 * hand keep out of it (`createHurtHand`'s avoid points and the place pushed out of the shell) and only the stomach's forearm stays within 8 mm of it. The arm starts from the guard's or hanging at rest (the
 * body about is at ease: from there the solve stopped 15 to 35 cm short of the ribs in the browser; a solve that stops 3 cm short is made again from the guard's arm).
 */
const BODIES = [
  ['man', { stature: 1.76, sex: 'male', age: 30 }],
  ['woman', { stature: 1.63, sex: 'female', age: 30 }],
  ['child', { stature: 1.17, sex: 'male', age: 6 }],
] as const
const PLACES: readonly pure.BodyBlowPlace[] = ['stomach', 'ribsL', 'ribsR']
/** What the soft tissue of a resting arm may press beyond the reference, plus a hair of the solver's (metres). */
const SLACK = 0.008
/** How far the palm may stop from the place (metres). The stomach's right hand across the belly is the worst: its forearm and the palm at the pit cannot both be met, the solver gives the palm 3 to 5 cm. */
const PALM = 0.06

describe.each(BODIES)('the hurt hand on the trunk of the %s', (_name, measures) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(measures))
  const shell = pure.interaction.bodyShellOf(skeleton)
  const rest = new Float64Array(pure.interaction.armTrunkSamples(shell))
  const restPosed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), restPosed)
  pure.interaction.armTrunkDepths(shell, restPosed, rest)
  const guard = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton).find((a) => a.id === 'fight_guard')!), 0, guard)
  const layer = pure.createBodyBlowLayer(skeleton)

  it.each(PLACES.flatMap((place) => ['guard', 'rest'].map((start) => [place, start] as const)))('%s, the arm starting from the %s: the palm on the skin and no arm skin inside the trunk', (place, start) => {
    const hand = createHurtHand(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const depths = new Float64Array(rest.length)
    let worst = 0
    let palm = 0
    for (const w of [1]) {
      const pose = start === 'guard' ? new Float64Array(guard) : pure.createPose(skeleton)
      layer.lay(pose, place, w)
      layFlinch(skeleton, pose, w)
      hand.reset()
      const target = pure.bodyHurtPlaceOf(skeleton, place)
      const miss = hand.reach(pose, posed, pure.createPose(skeleton), target, w, guard)
      if (w === 1) palm = miss
      pure.poseSkeleton(skeleton, pose, posed)
      pure.interaction.armTrunkDepths(shell, posed, depths)
      for (let k = 0; k < depths.length; k++) {
        // the arm that went to the place (the other is the guard's, laid by the clip and the fold, not by the hand)
        const o = Math.floor(k / 6) % 2
        if ((place === 'ribsL' ? 0 : 1) !== o && place !== 'stomach') continue
        if (place === 'stomach' && o !== 1) continue
        worst = Math.max(worst, depths[k]! - rest[k]!)
      }
    }
    expect(worst, `${place}: the deepest arm skin in the trunk past rest, metres`).toBeLessThanOrEqual(SLACK)
    expect(palm, `${place}: the palm's distance from the place, metres`).toBeLessThanOrEqual(PALM)
  })

  it('the low guard and the shin raised against a kick: no forearm or hand in the trunk (the capsules 2 to 5: forearms and hands)', () => {
    const posed = pure.createPosedSkeleton(skeleton)
    const depths = new Float64Array(rest.length)
    const low = new Float64Array(guard)
    pure.lowGuardPoseOf(skeleton, shell, guard, low)
    const checks = (['L', 'R'] as const).map((side) => pure.kickCheckPoseOf(skeleton, side, 'L', new Float64Array(guard)))
    for (const pose of [low, ...checks]) {
      pure.poseSkeleton(skeleton, pose, posed)
      pure.interaction.armTrunkDepths(shell, posed, depths)
      for (let k = 12; k < depths.length; k++) expect(depths[k]! - rest[k]!, `capsule ${Math.floor(k / 6)} sample ${k % 6}`).toBeLessThanOrEqual(0.001)
    }
  })
})
