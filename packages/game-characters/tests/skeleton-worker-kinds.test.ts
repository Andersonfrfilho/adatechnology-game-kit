import { describe, expect, it } from 'vitest'

import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import { checkTaskKind, firstDifference } from '@adatechnology/game-workers'
import { nodeSpawn } from '@adatechnology/game-workers/node'

import { skeleton as pure } from '../src/index'

const measuresOf = (stature: number, sex: 'male' | 'female', age: number, build = 1): pure.BodyMeasures => pure.bodyMeasuresOf({ stature, sex, age, build, muscularity: 'medium' })
const MAN = measuresOf(1.75, 'male', 30)
const WOMAN = measuresOf(1.62, 'female', 30, 1.2)
const OLD = measuresOf(1.7, 'male', 70)
const JAB: pure.InteractionRef = { kind: 'duel', attack: 'jab', defence: 'receive', skill: 'trained', stance: 'relaxed' }
const WORKER = new URL('./fixtures/skeleton-worker.mjs', import.meta.url)

describe('the skeleton’s solves in a worker (CLAUDE.md §14)', () => {
  it('solves a ground clip in a worker_threads worker to the same bytes as on the main thread', async () => {
    const samples: pure.GroundKeysJob[] = [
      { measures: MAN, clip: 'crouch_half' },
      { measures: WOMAN, clip: 'squat_full' },
      { measures: OLD, clip: 'crouch_half' },
    ]
    const report = await checkTaskKind(pure.groundKeysKind, samples, [nodeSpawn(WORKER)])
    expect(report.problems).toEqual([])
  }, 180000)

  it('stages an interaction in a worker_threads worker to the same bytes as on the main thread', async () => {
    const samples: pure.StageInteractionJob[] = [
      { interaction: { kind: 'catalogue', id: 'handshake' }, measures: [MAN, WOMAN], distance: 0.8 },
      // the distance read in the kernel: the mean of what two strikes ask for these bodies
      { interaction: { kind: 'catalogue', id: 'handshake' }, measures: [WOMAN, MAN], distance: { meanOf: [JAB, { ...JAB, attack: 'hook' }], measures: [MAN, WOMAN] } },
      { interaction: { kind: 'duel', attack: 'jab', defence: 'receive', skill: pure.DEFAULT_SKILL, stance: 'relaxed' }, measures: [WOMAN, MAN], distance: 0.8 },
    ]
    const report = await checkTaskKind(pure.stageInteractionKind, samples, [nodeSpawn(WORKER)])
    expect(report.problems).toEqual([])
  }, 180000)

  it('solves a kick clip in a worker_threads worker to the same bytes as on the main thread', async () => {
    const samples: pure.KickKeysJob[] = [
      { measures: MAN, clip: 'kick_front_R' },
      { measures: WOMAN, clip: 'kick_round_L' },
      { measures: OLD, clip: 'kick_sweep_R_southpaw' },
    ]
    const report = await checkTaskKind(pure.kickKeysKind, samples, [nodeSpawn(WORKER)])
    expect(report.problems).toEqual([])
  }, 180000)

  it('solves the steps of a stumble (a shove\'s, a bump\'s) in a worker_threads worker to the same bytes as on the main thread, and as the body solves them itself', async () => {
    const planOf = (way: readonly [number, number], steps: number): pure.Stepping => pure.shoveRecoveryOf(way, { kind: 'stagger', ratio: steps / 3, margin: 1, steps, hard: false, side: pure.shoveSideOf(way) })!.steps
    const samples: pure.SteppingKeysJob[] = [
      { measures: MAN, plan: planOf([0, -1], 3) },
      { measures: WOMAN, plan: planOf([1, 0], 1) },
      { measures: OLD, plan: planOf(pure.shoveSectorWay(3), 2) },
    ]
    const report = await checkTaskKind(pure.steppingKeysKind, samples, [nodeSpawn(WORKER)])
    expect(report.problems).toEqual([])
    // the kernel's keys are the body's own (`steppingKeysOf` on its skeleton)
    expect(firstDifference(structuredClone(pure.solveSteppingKeys(samples[1]!)).keys, pure.steppingKeysOf(pure.buildSkeleton(WOMAN), samples[1]!.plan))).toBeNull()
    expect(pure.steppingKeysKind.id).toBe(WORKER_KIND_ID.CHARACTER_STEPPING_KEYS)
    expect(pure.steppingKeysKind.lane).toBe(WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_STEPPING_KEYS].lane)
  }, 180000)

  it('gives a body the same kick clip seeded from the kernel as solved on its own skeleton', () => {
    for (const clip of ['kick_front_R', 'kick_side_L_southpaw']) {
      const seeded = pure.buildSkeleton(WOMAN)
      expect(pure.kickKeysReady(seeded, clip)).toBe(false)
      pure.seedKickKeys(seeded, clip, structuredClone(pure.solveKickKeysJob({ measures: WOMAN, clip })).keys)
      expect(pure.kickKeysReady(seeded, clip)).toBe(true)
      const direct = pure.kickAnimationOf(pure.buildSkeleton(WOMAN), clip)
      expect(firstDifference(pure.kickAnimationOf(seeded, clip).keys, direct.keys)).toBeNull()
    }
  }, 60000)

  it('gives a body the same ground clip seeded from the kernel as solved on its own skeleton', () => {
    for (const clip of ['crouch_half', 'squat_full', 'get_up']) {
      const seeded = pure.buildSkeleton(WOMAN)
      expect(pure.ground.groundKeysReady(seeded, clip)).toBe(false)
      pure.ground.seedGroundKeys(seeded, clip, structuredClone(pure.solveGroundKeys({ measures: WOMAN, clip })).keys)
      expect(pure.ground.groundKeysReady(seeded, clip)).toBe(true)
      const direct = pure.ground.groundAnimationsOf(pure.buildSkeleton(WOMAN)).find((animation) => animation.id === clip)!
      const read = pure.ground.groundAnimationsOf(seeded).find((animation) => animation.id === clip)!
      expect(firstDifference(read.keys, direct.keys)).toBeNull()
      expect(read.duration).toBe(direct.duration)
      expect(firstDifference(pure.compileSequence(seeded, read), pure.compileSequence(pure.buildSkeleton(WOMAN), direct))).toBeNull()
    }
  }, 60000)

  it('makes from the kernel’s keys the same staging stageInteraction gives: placements, openings, keys and compiled sequences', () => {
    const cases: { job: pure.StageInteractionJob; interaction: pure.interaction.BodyInteraction }[] = [
      { job: { interaction: { kind: 'catalogue', id: 'wave' }, measures: [MAN, OLD] }, interaction: pure.interaction.WAVE },
      { job: { interaction: { kind: 'duel', attack: 'hook', defence: 'block', skill: pure.DEFAULT_SKILL, stance: 'relaxed' }, measures: [MAN, WOMAN], distance: 0.75 }, interaction: pure.interaction.duelInteraction('hook', 'block', pure.DEFAULT_SKILL, 'relaxed') },
    ]
    for (const { job, interaction } of cases) {
      const solved = structuredClone(pure.solveStagedKeys(job))
      const made = pure.interaction.stagedInteractionOf(interaction, job.measures.map(pure.buildSkeleton), solved)
      const direct = pure.interaction.stageInteraction(interaction, job.measures.map(pure.buildSkeleton), typeof job.distance === 'number' ? job.distance : undefined)
      expect(made.distance).toBe(direct.distance)
      expect(made.participants.map((p) => p.placement)).toEqual(direct.participants.map((p) => p.placement))
      made.participants.forEach((p, i) => expect(firstDifference(p.opening, direct.participants[i]!.opening)).toBeNull())
      expect(firstDifference(made.animations.map((a) => a.keys), direct.animations.map((a) => a.keys))).toBeNull()
      made.compiled.forEach((c, i) => expect(firstDifference({ times: c.times, poses: c.poses, lids: c.lids, through: c.through }, { times: direct.compiled[i]!.times, poses: direct.compiled[i]!.poses, lids: direct.compiled[i]!.lids, through: direct.compiled[i]!.through })).toBeNull())
      // the gesture keys come with the answer: the main thread places the bodies without making them again (a role's keys are most of the time of `stagedInteractionOf`)
      const unsolvable = { ...interaction, roles: interaction.roles.map((role) => ({ ...role, keys: () => { throw new Error('the gesture was made again') } })) }
      const placed = pure.interaction.stagedInteractionOf(unsolvable, job.measures.map(pure.buildSkeleton), solved)
      expect(placed.participants.map((p) => p.placement)).toEqual(direct.participants.map((p) => p.placement))
      // an answer whose gestures do not match the roles is refused, as one whose keys do not
      expect(() => pure.interaction.stagedInteractionOf(interaction, job.measures.map(pure.buildSkeleton), { ...solved, gestures: solved.gestures!.slice(1) })).toThrow(/gestures/)
    }
  }, 60000)

  it('reads a mean distance as the mean of what each interaction declares for these bodies, summed in order', () => {
    const refs: pure.InteractionRef[] = [JAB, { ...JAB, attack: 'hook' }, { ...JAB, attack: 'uppercut' }]
    const skeletons = [MAN, OLD].map(pure.buildSkeleton)
    const asked = refs.map((ref) => pure.interaction.interactionDistance(pure.interactionOfRef(ref), skeletons))
    expect(pure.meanDistanceOf({ meanOf: refs, measures: [MAN, OLD] })).toBe(asked.reduce((sum, d) => sum + d, 0) / asked.length)
    expect(pure.solveStagedKeys({ interaction: { kind: 'catalogue', id: 'conversation' }, measures: [MAN, OLD], distance: { meanOf: refs, measures: [MAN, OLD] } }).distance).toBe(pure.meanDistanceOf({ meanOf: refs, measures: [MAN, OLD] }))
  }, 60000)

  it('reads the joint reach of a body in a worker_threads worker to the same bytes as on the main thread, and as the body reads it itself', async () => {
    const samples: pure.JointReachJob[] = [{ measures: MAN }, { measures: WOMAN }]
    const report = await checkTaskKind(pure.jointReachKind, samples, [nodeSpawn(WORKER)])
    expect(report.problems).toEqual([])
    expect(pure.solveJointReach(samples[1]!)).toBe(pure.jointReachOf(pure.buildSkeleton(WOMAN)))
    // a body at rest holds no more than the animations ever take it to
    const reach = pure.solveJointReach(samples[0]!)
    const rest = pure.restReachOf(pure.buildSkeleton(MAN))
    expect(rest).toBeGreaterThan(0.1)
    expect(rest).toBeLessThanOrEqual(reach)
    // the provisional reach (what the row is spaced by until the answer comes) covers it, without much to spare, from a small child to past the tallest adult
    for (const [stature, age] of [[0.9, 3], [1.1, 6], [1.76, 30], [2.1, 30]] as const) {
      const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex: 'male', age, build: 1, muscularity: 'medium' }))
      const over = pure.provisionalReachOf(skeleton) / pure.jointReachOf(skeleton)
      expect(over).toBeGreaterThanOrEqual(1)
      expect(over).toBeLessThan(1.05)
    }
    expect(pure.jointReachKind).toMatchObject({ id: WORKER_KIND_ID.CHARACTER_JOINT_REACH, ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_JOINT_REACH], lane: 'build', late: 'keep-waiting' })
  }, 240000)

  it('are kinds of the build lane that keep waiting, with the schedule of the kit', () => {
    expect(pure.groundKeysKind).toMatchObject({ id: WORKER_KIND_ID.CHARACTER_GROUND_KEYS, ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_GROUND_KEYS], lane: 'build', late: 'keep-waiting' })
    expect(pure.stageInteractionKind).toMatchObject({ id: WORKER_KIND_ID.CHARACTER_STAGE_INTERACTION, ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_STAGE_INTERACTION], lane: 'build', late: 'keep-waiting' })
    expect(pure.kickKeysKind).toMatchObject({ id: WORKER_KIND_ID.CHARACTER_KICK_KEYS, ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_KICK_KEYS], lane: 'build', late: 'keep-waiting' })
  })
})
