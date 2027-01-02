import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The skin of a body that goes down for a low punch (owner, 2026-12-23: "a pele do jogador estica e distorce"): frame by frame, the bones keep their length, the joints their range, and no edge of the drawn
 * trunk and thighs stretches more than the same body's does in the crouch and in its kicks, at the groin's midline and away from it.
 */
const STEP = 1 / 20
/** Shorter edges than this at rest are not read: a ratio over them says nothing seen. Metres. */
const SHORTEST = 0.004
/** An edge this near the midline at rest is the groin's: each thigh takes its own side of it, and it stretches in any kick. Metres. */
const MIDLINE = 0.02
/** The bones' length and the joints' range, metres and degrees. */
const SAME_LENGTH = 1e-6
const IN_RANGE = 1e-6
const BLOWS = [['punch_right', 'R'], ['jab', 'L'], ['hook', 'L'], ['uppercut', 'R']] as const
/** The hips, a thigh, a knee and a shin of who stands, and a body lying, metres over the floor. */
const HEIGHTS = [0.93, 0.68, 0.48, 0.28, 0.15] as const
const KICKS = ['kick_front_R', 'kick_round_R'] as const

type Stretch = { groin: number; body: number }

const open = (id: string) => {
  const body = GRID_ROW.find((each) => each.id === id)!
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  mannequin.apply(posed)
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  const skins: { readonly position: THREE.BufferAttribute; readonly edges: readonly { readonly from: number; readonly to: number; readonly rest: number; readonly groin: boolean }[] }[] = []
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !/^skin:(pelvis|thoracic|lumbar|neck)$/.test(mesh.name)) return
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const index = mesh.geometry.index!
    const seen = new Set<string>()
    const edges = []
    for (let t = 0; t < index.count; t++) {
      const from = index.getX(t), to = index.getX(t % 3 === 2 ? t - 2 : t + 1)
      const key = `${Math.min(from, to)}:${Math.max(from, to)}`
      if (seen.has(key)) continue
      seen.add(key)
      const rest = a.fromBufferAttribute(position, from).distanceTo(b.fromBufferAttribute(position, to))
      if (rest >= SHORTEST) edges.push({ from, to, rest, groin: Math.min(Math.abs(a.x), Math.abs(b.x)) < MIDLINE })
    }
    skins.push({ position, edges })
  })
  /** Poses the body, adds the stretch of its skin to `most`, and answers how far a bone is from its length and a joint past its range. */
  const measure = (pose: Float64Array, most: Stretch): { bone: number; past: number } => {
    pure.poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    for (const { position, edges } of skins) {
      for (const { from, to, rest, groin } of edges) {
        const ratio = a.fromBufferAttribute(position, from).distanceTo(b.fromBufferAttribute(position, to)) / rest
        const where = groin ? 'groin' : 'body'
        if (ratio > most[where]) most[where] = ratio
      }
    }
    let bone = 0, past = 0
    skeleton.defs.forEach((def, j) => {
      const p = skeleton.parent[j]!
      const length = (at: ArrayLike<number>): number => Math.hypot(at[j * 3]! - at[p * 3]!, at[j * 3 + 1]! - at[p * 3 + 1]!, at[j * 3 + 2]! - at[p * 3 + 2]!)
      if (p >= 0) bone = Math.max(bone, Math.abs(length(posed.position) - length(skeleton.reference)))
      def.axes.forEach((_, k) => {
        const angle = posed.angles[skeleton.slot[j]! + k]!
        past = Math.max(past, angle - skeleton.max[j * 3 + k]!, skeleton.min[j * 3 + k]! - angle)
      })
    })
    return { bone, past }
  }
  return { skeleton, mannequin, measure }
}

describe('the skin of a body striking low', () => {
  it.each(['average_m', 'average_f', 'elder_m', 'tall_m'])('%s: no more stretched than in the crouch and the kicks', (id) => {
    const { skeleton, mannequin, measure } = open(id)
    const animations = pure.bodyAnimationsOf(skeleton)
    const pose = pure.createPose(skeleton)
    const known: Stretch = { groin: 0, body: 0 }
    for (const clip of [animations.find((each) => each.id === 'crouch_idle')!, ...KICKS.map((kick) => pure.kickAnimationOf(skeleton, kick))]) {
      const compiled = pure.compileSequence(skeleton, clip)
      const own: Stretch = { groin: 0, body: 0 }
      for (let t = 0; t <= clip.duration; t += STEP) {
        pure.samplePose(compiled, t, pose)
        measure(pose, own)
      }
      console.log(`strike skin: ${id} ${clip.id}: groin ${own.groin.toFixed(1)}, body ${own.body.toFixed(1)}`)
      known.groin = Math.max(known.groin, own.groin)
      known.body = Math.max(known.body, own.body)
    }
    const stoop = pure.createStrikeStoop(skeleton)
    const most: Stretch = { groin: 0, body: 0 }
    let bone = 0, past = 0
    for (const [strike, hand] of BLOWS) {
      const clip = animations.find((each) => each.id === strike)!
      const compiled = pure.compileSequence(skeleton, clip)
      const hit = clip.events.find((event) => event.type === 'impact')!.t
      const contactPose = pure.createPose(skeleton)
      pure.samplePose(compiled, hit, contactPose)
      const j = skeleton.index.get(`middleMCP${hand}`)! * 3
      const point = { joint: `middleMCP${hand}`, at: [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!] as const }
      const own: Stretch = { groin: 0, body: 0 }
      for (const height of HEIGHTS) for (const beside of [-0.13, 0.13]) for (const away of [0.35, 0.65]) {
        const contactIn = Math.max(hit, pure.stoopSecondsOf(skeleton, 1).down)
        stoop.begin({ point, contactPose, target: [beside, height, away], contactIn, recoverIn: 0.5 })
        for (let t = STEP; t < contactIn + 0.8; t += STEP) {
          stoop.step(STEP)
          pure.samplePose(compiled, Math.min(clip.duration, t < contactIn ? (t / contactIn) * hit : hit + t - contactIn), pose)
          stoop.apply(pose, true)
          const frame = measure(pose, own)
          bone = Math.max(bone, frame.bone)
          past = Math.max(past, frame.past)
        }
        stoop.release()
        stoop.step(5)
      }
      console.log(`strike skin: ${id} ${strike}: groin ${own.groin.toFixed(1)}, body ${own.body.toFixed(1)}`)
      most.groin = Math.max(most.groin, own.groin)
      most.body = Math.max(most.body, own.body)
    }
    mannequin.dispose()
    expect(bone, 'bone length').toBeLessThan(SAME_LENGTH)
    expect(past, 'joint past its range').toBeLessThan(IN_RANGE)
    expect(most.groin, 'groin').toBeLessThanOrEqual(known.groin)
    expect(most.body, 'trunk and thighs').toBeLessThanOrEqual(known.body)
  }, 600000)

  it('keeps its shape through the end of the hip flexion', () => {
    const { skeleton, mannequin, measure } = open('average_m')
    const pose = pure.createPose(skeleton)
    const at = (flexion: number): Stretch => {
      pose.fill(0)
      const hips = { hipL: [flexion, 2, 9], hipR: [71, -14, 37] } as const
      for (const [hip, angles] of Object.entries(hips)) angles.forEach((angle, k) => (pose[skeleton.slot[skeleton.index.get(hip)!]! + k] = angle))
      const most: Stretch = { groin: 0, body: 0 }
      measure(pose, most)
      return most
    }
    // the turn's quaternion changes half between the two (at 120 degrees in all): the skin does not
    const before = at(119.6), after = at(119.9)
    mannequin.dispose()
    expect(Math.abs(after.groin - before.groin)).toBeLessThan(0.2)
    expect(Math.abs(after.body - before.body)).toBeLessThan(0.2)
  })
})
