import { describe, expect, it } from 'vitest'

import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import { checkTaskKind, firstDifference } from '@adatechnology/game-workers'
import { nodeSpawn } from '@adatechnology/game-workers/node'

import { skinning } from '../src/index'

/**
 * The skin weights of a body drawn on the GPU (game-characters-three `mannequin-gpu`): the pure fit (`fitSkinWeights`), the bones it reads (`packBones`), and its kind in a worker
 * (CLAUDE.md §14: the same bytes on the main thread, in a worker on the same thread and in a `worker_threads` worker).
 */
const { BONE_FLOATS, ORIGIN, fitSkinWeights, packBones, skinWeightsKind, transformByBone } = skinning
const WORKER = new URL('./fixtures/skeleton-worker.mjs', import.meta.url)

/** A seeded generator. */
const random = (seed: number): (() => number) => {
  let s = seed >>> 0 || 1
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

/**
 * A chain of `bones` joints 0.3 m apart up y, each bending about z (and twisting about y), and `vertices` around it skinned with known weights (two neighbouring bones, or one):
 * the job the fit gets, with the weights it should find.
 */
const chainJob = (seed: number, bones = 4, vertices = 40, poses = 6): { job: skinning.SkinFitInput; truth: Float32Array; truthIndex: Uint16Array } => {
  const next = random(seed)
  const position = new Float64Array(bones * 3)
  const orientation = new Float64Array(bones * 4)
  for (let b = 0; b < bones; b++) {
    position[b * 3 + 1] = b * 0.3
    orientation[b * 4 + 3] = 1
  }
  const bind = { count: bones, position, orientation }
  const parent = Int32Array.from({ length: bones }, (_, b) => b - 1)
  const rest = new Float32Array(vertices * 3)
  const home = new Int32Array(vertices)
  const truth = new Float32Array(vertices * 4)
  const truthIndex = new Uint16Array(vertices * 4)
  for (let v = 0; v < vertices; v++) {
    const b = Math.min(bones - 2, Math.floor(next() * (bones - 1)))
    const blend = v % 3 === 0 ? 0 : 0.2 + next() * 0.6
    rest[v * 3] = (next() - 0.5) * 0.2
    rest[v * 3 + 1] = (b + 0.3 + next() * 0.7) * 0.3
    rest[v * 3 + 2] = (next() - 0.5) * 0.2
    home[v] = b
    truthIndex[v * 4] = b
    truthIndex[v * 4 + 1] = b + 1
    truth[v * 4] = 1 - blend
    truth[v * 4 + 1] = blend
  }
  const fitPoses = Array.from({ length: poses }, () => {
    // forward kinematics of the chain: each joint turned about z by a random angle, its children with it
    const pp = new Float64Array(bones * 3)
    const pq = new Float64Array(bones * 4)
    let angle = 0
    for (let b = 0; b < bones; b++) {
      if (b > 0) {
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        pp[b * 3] = pp[(b - 1) * 3]! - s * 0.3
        pp[b * 3 + 1] = pp[(b - 1) * 3 + 1]! + c * 0.3
      }
      angle += (next() - 0.5) * 1.4
      pq[b * 4 + 2] = Math.sin(angle / 2)
      pq[b * 4 + 3] = Math.cos(angle / 2)
    }
    const packed = new Float32Array(bones * BONE_FLOATS)
    packBones(bind, { position: pp, orientation: pq }, ORIGIN, packed)
    const observed = new Float32Array(vertices * 3)
    const at = new Float64Array(3)
    for (let v = 0; v < vertices; v++)
      for (let k = 0; k < 2; k++) {
        const w = truth[v * 4 + k]!
        if (w === 0) continue
        transformByBone(packed, truthIndex[v * 4 + k]!, rest[v * 3]!, rest[v * 3 + 1]!, rest[v * 3 + 2]!, at)
        for (let c = 0; c < 3; c++) observed[v * 3 + c] = observed[v * 3 + c]! + w * at[c]!
      }
    return { bones: packed, observed, weight: 1 }
  })
  return { job: { bones, boneRest: position, parent, rest, home, poses: fitPoses }, truth, truthIndex }
}

describe('fitSkinWeights', () => {
  it('finds the weights the vertices were skinned with, and the rigid ones their own joint alone', () => {
    const { job, truth, truthIndex } = chainJob(3)
    const fit = fitSkinWeights(job)
    expect(fit.stats.failed).toBe(0)
    // within 0.05: the pull toward the own joint moves a weight a little where the bones barely separate the vertex's motion
    for (let v = 0; v < job.home.length; v++) {
      const weightOf = (bone: number): number => {
        let w = 0
        for (let k = 0; k < 4; k++) if (fit.index[v * 4 + k] === bone) w += fit.weight[v * 4 + k]!
        return w
      }
      expect(weightOf(truthIndex[v * 4]!)).toBeCloseTo(truth[v * 4]!, 1)
      expect(weightOf(truthIndex[v * 4 + 1]!)).toBeCloseTo(truth[v * 4 + 1]!, 1)
    }
    expect(fit.stats.rigid).toBeGreaterThan(0)
    // the small pull toward the vertex's own joint (the ridge) leaves a few tenths of a millimetre at most
    expect(fit.stats.maxError).toBeLessThan(5e-4)
  })

  it('is deterministic: the same job twice gives the same bytes', () => {
    const { job } = chainJob(9)
    const a = fitSkinWeights(job)
    const b = fitSkinWeights(job)
    expect(firstDifference(structuredClone(a), structuredClone(b))).toBeNull()
  })

  it('runs in a worker_threads worker to the same bytes as on the main thread (CLAUDE.md §14)', async () => {
    const report = await checkTaskKind(skinWeightsKind, [chainJob(1).job, chainJob(2, 6, 120, 10).job, chainJob(5, 3, 30, 4).job], [nodeSpawn(WORKER)])
    expect(report.problems).toEqual([])
    expect(skinWeightsKind.id).toBe(WORKER_KIND_ID.CHARACTER_SKIN_WEIGHTS)
    expect(skinWeightsKind.lane).toBe('background')
    expect(skinWeightsKind.lane).toBe(WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_SKIN_WEIGHTS].lane)
  }, 120000)
})

describe('packBones', () => {
  it('a helper bone turns half way between its two joints, at the child joint', () => {
    const position = new Float64Array([0, 0, 0, 0, 1, 0])
    const half = Math.sin(Math.PI / 4)
    const orientation = new Float64Array([0, 0, 0, 1, half, 0, 0, half])
    const out = { position: new Float64Array(9), orientation: new Float64Array(12) }
    skinning.extendPose({ position, orientation }, 2, [{ parent: 0, child: 1, share: 0.5 }], out)
    expect([...out.position.subarray(6, 9)]).toEqual([0, 1, 0])
    expect(out.orientation[8]).toBeCloseTo(Math.sin(Math.PI / 8), 6)
    expect(out.orientation[11]).toBeCloseTo(Math.cos(Math.PI / 8), 6)
  })
})
