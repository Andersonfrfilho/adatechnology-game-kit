import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import type { Mannequin } from '../src/mannequin'
import { mannequinAt, outsideSkin } from './helpers/anatomy'

/**
 * The skin goes with the bones that move under it (the shoulder girdle: the clavicle and, with it, the shoulder blade) and passes outside the one it slides over (the pelvis, as the hips
 * flex). Asked of the joints themselves, one at a time over their range, on bodies of different builds, not of the demo poses where it was seen first (touch_toes and crouch_idle).
 */
/** The ledgers' 3 mm and one more: the acromion, under the first rows of skin the neck shares with the girdle, stands on the skin at rest (the scapula's ledger) and gains half a millimetre over them. */
const TOLERANCE_MM = 4
const BODIES = ['child', 'average_m', 'full_f', 'strong_m', 'elder_f'] as const

/** How much further out of the skin than at rest a bone stands, millimetres, against the worse of its two sides at rest: they mirror each other, and a point on the skin reads as inside on one (what stands out at rest is the ledger's: tests/fixtures/anatomy-skin-ledger.json). */
const cameOut = (skeleton: pure.Skeleton, mannequin: Mannequin, bones: RegExp, turns: readonly Readonly<Record<string, number>>[]): string[] => {
  const posed = pure.createPosedSkeleton(skeleton)
  const outAt = (turn: Readonly<Record<string, number>>): Map<string, number> => {
    const pose = pure.createPose(skeleton)
    for (const [slot, angle] of Object.entries(turn)) for (const side of ['L', 'R']) {
      const [joint, axis] = slot.split('.') as [string, string]
      pose[pure.poseSlot(skeleton, `${joint}${side}`, axis)] = angle
    }
    pure.poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    return outsideSkin(mannequin.root)
  }
  const rest = outAt({})
  return turns.flatMap((turn) => [...outAt(turn)].flatMap(([bone, depth]) => {
    const mm = (depth - Math.max(rest.get(`${bone.slice(0, -1)}L`) ?? 0, rest.get(`${bone.slice(0, -1)}R`) ?? 0, rest.get(bone) ?? 0)) * 1000
    return bones.test(bone) && mm > TOLERANCE_MM ? [`${bone} ${JSON.stringify(turn)}: ${mm.toFixed(1)} mm`] : []
  }))
}

describe('the skin over the bones that move', () => {
  it.each(BODIES)('the back and the shoulders go with the girdle pulled back, forward and up: %s', async (id) => {
    const { skeleton, mannequin } = await mannequinAt(id, 'skeleton')
    const turns: Readonly<Record<string, number>>[] = [{ 'clavicle.protraction': -10 }, { 'clavicle.protraction': 10 }, { 'clavicle.elevation': 10 }, { 'clavicle.protraction': -10, 'clavicle.elevation': 4.5 }]
    expect(cameOut(skeleton, mannequin, /^(clavicle|scapula|rib\d+)[LR]$/, turns)).toEqual([])
    mannequin.dispose()
  })

  it.each(BODIES)('the groin passes over the iliac spine as the hips flex: %s', async (id) => {
    const { skeleton, mannequin } = await mannequinAt(id, 'skeleton')
    expect(cameOut(skeleton, mannequin, /^(hip_bone[LR]|sacrum)$/, [60, 70, 80, 90, 100].map((flexion) => ({ 'hip.flexion': flexion })))).toEqual([])
    mannequin.dispose()
  })
})
