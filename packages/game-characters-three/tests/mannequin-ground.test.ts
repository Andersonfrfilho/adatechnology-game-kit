import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { mannequinMeasuresOf } from '../src/testing'
import { sweptOver } from './helpers/full-sweep'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The ground clips (crouch, kneel, sit) on the mannequin room's bodies. The pure check (`skeleton.ground.checkGround`: nothing of the body's volume under the floor, nothing
 * clamped, the held postures touching and over their support) runs on every body of the grid. The drawn skin is then read against the floor: the volume the solver puts on the
 * floor is the drawn body's within `SKIN_BELOW` under it and `SKIN_CONTACT` over it at each contact (the skin of the seat is soft tissue the drawing does not compress). And a
 * frame of a ground clip (sample, pose, put on the floor, apply) allocates nothing (CLAUDE.md §15).
 * Mode: a push (CI) runs one body of each list (average_m; average_f for the allocation); the daily run (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) runs every one, same assertions
 * (tests/helpers/full-sweep.ts).
 */
const { ground } = pure
/** How far under the floor the drawn skin may go where the volume rests on it: measured worst 1.0 cm (the seat of a teenager sitting with the legs out). */
const SKIN_BELOW = 0.015
/** How far over the floor the drawn skin of a contact may stay: measured worst 1.6 cm (the seat of a thin body sitting cross-legged). */
const SKIN_CONTACT = 0.02
/** The drawn skin near a contact: the vertices within this distance (over the floor) of the contact point of the volume. */
const NEAR = 0.06
const PR1: readonly pure.ground.GroundPostureId[] = ['crouch_half', 'squat_full', 'stand_on_balls', 'stand_lift_r', 'kneel_one', 'kneel_lift_l', 'kneel_both']
const NOISE_BYTES = 512
const FRAMES = 40
const MAX_BATCHES = 30

const skinOf = (mannequin: Mannequin): [number, number, number][] => {
  mannequin.root.updateMatrixWorld(true)
  const points: [number, number, number][] = []
  const v = new THREE.Vector3()
  mannequin.root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      points.push([v.x, v.y, v.z])
    }
  })
  return points
}

/** The clips of a body in two tests: 30 to 40 s for all of them on CI, 61 on a slow machine, past the time one test has. */
const HALVES = [0, 1] as const

describe('ground clips on the grid', () => {
  it.each(sweptOver(GRID_ROW, GRID_ROW.filter((body) => body.id === 'average_m')).flatMap((body) => HALVES.map((half) => [body.id, half, body] as const)))('"%s", half %i: every clip on the floor, in range, touching and balanced', (id, half, body) => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
    const animations = ground.groundAnimationsOf(skeleton)
    const middle = Math.ceil(animations.length / 2)
    const checked = half === 0 ? animations.slice(0, middle) : animations.slice(middle)
    expect(checked.length).toBeGreaterThan(0)
    const failures = checked.flatMap((animation) => ground.checkGroundAnimation(skeleton, animation))
    expect(failures.slice(0, 5).map((f) => ground.groundFailureLine(id, f))).toEqual([])
  })
})

describe('ground postures on the drawn skin', () => {
  it.each(sweptOver(['average_m', 'average_f', 'child', 'thin_f', 'full_m'], ['average_m']).map((id) => [id, GRID_ROW.find((body) => body.id === id)!] as const))('"%s"', async (id, body) => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
    const mannequin = createMannequin(skeleton, { THREE })
    await mannequin.levelReady()
    const { volume, posture } = ground.groundOf(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const at = new Float64Array(3)
    for (const pid of PR1) {
      const solved = posture(pid)
      const pose = ground.declaredPose(skeleton, solved.angles)
      pose[0] = solved.root[0]
      pose[2] = solved.root[2]
      pure.poseSkeleton(skeleton, pose, posed, false)
      ground.groundBody(volume, posed)
      mannequin.apply(posed)
      const skin = skinOf(mannequin)
      const lowest = Math.min(...skin.map((p) => p[1]))
      expect(lowest, `${id} ${pid}: the drawn skin under the floor`).toBeGreaterThanOrEqual(-SKIN_BELOW)
      const spec = ground.GROUND_POSTURES[pid](skeleton.measures)[solved.variant]!
      for (const touch of spec.touch ?? []) {
        const parts = (typeof touch === 'string' ? [touch] : touch).map(ground.partIndex)
        ground.lowestOfParts(volume, posed, parts, at)
        let near = Infinity
        for (const [x, y, z] of skin) if (Math.hypot(x - at[0]!, z - at[2]!) < NEAR) near = Math.min(near, y)
        expect(near, `${id} ${pid} ${String(touch)}: the drawn skin over the contact`).toBeLessThanOrEqual(SKIN_CONTACT)
      }
    }
    mannequin.dispose()
  })
})

describe('a frame of a ground clip allocates nothing', () => {
  it.each(sweptOver(['child', 'average_f', 'full_m', 'elder_m'], ['average_f']).map((id) => [id, GRID_ROW.find((body) => body.id === id)!] as const))('"%s"', async (_id, body) => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
    const mannequin = createMannequin(skeleton, { THREE })
    mannequin.setLevel('skeleton')
    await mannequin.levelReady()
    const volume = ground.groundOf(skeleton).volume
    // the clips are solved before the measure (solving allocates; it runs when a clip is chosen, never per frame)
    const animations = ground.groundAnimationsOf(skeleton)
    const compiled = animations.map((animation) => pure.compileSequence(skeleton, animation))
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    let t = 0
    let at = 0
    const frame = (): void => {
      t += 1 / 60
      const i = at++ % compiled.length
      pure.samplePose(compiled[i]!, t, pose)
      pure.poseSkeleton(skeleton, pose, posed, false)
      ground.placeGroundFrame(volume, animations[i]!, t, posed)
      mannequin.apply(posed)
    }
    let run = { medianBytes: Infinity, frames: 0 }
    for (let batch = 0; batch < MAX_BATCHES && !(run.frames > FRAMES / 4 && run.medianBytes <= NOISE_BYTES); batch++) {
      for (let i = 0; i < 200; i++) frame()
      await new Promise((done) => setTimeout(done, 10))
      run = await measureFrames(frame, FRAMES)
    }
    expect(run.frames, 'frames measured (a collection cut every one)').toBeGreaterThan(FRAMES / 4)
    expect(run.medianBytes, 'bytes the middle frame allocated').toBeLessThanOrEqual(NOISE_BYTES)
    mannequin.dispose()
  })
})
