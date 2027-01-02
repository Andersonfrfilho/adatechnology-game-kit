import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskKind } from '@adatechnology/game-contracts'

import type { SkillLevel } from './animation-catalogue'
import { groundAnimationsOf } from './ground/clips'
import { jointReachOf } from './joint-reach'
import { solveKickKeys } from './kicks'
import type { SequenceKey } from './demo-sequences'
import type { GroundSequenceKey } from './ground/clips'
import { BODY_INTERACTIONS } from './interaction/catalogue'
import type { BodyInteraction } from './interaction/contract'
import { duelInteraction } from './interaction/duel'
import type { DuelDefenceChoice, DuelLeads, DuelStance } from './interaction/duel'
import { interactionDistance, stageInteraction, stagedKeysOf } from './interaction/stage'
import type { StagedKeys } from './interaction/stage'
import type { BodyMeasures } from './measures'
import { buildSkeleton } from './skeleton'
import { steppingKeysOf } from './stepping'
import type { Stepping } from './stepping'

/*
 * The heavy solves of the skeleton as task kinds of the worker coordinator (CLAUDE.md §14): plain data in, plain data out, the skeleton rebuilt inside the kernel from the body's
 * measures (`buildSkeleton` is a pure function of them, so the keys are the same bytes the main thread solves for a skeleton of the same measures).
 */

/** One ground clip of one body: the body's measures (`skeleton.measures`) and the clip's id (`GROUND_CLIPS`, `GROUND_CYCLES`). */
export type GroundKeysJob = { readonly measures: BodyMeasures; readonly clip: string }
export type GroundKeysResult = { readonly clip: string; readonly keys: readonly GroundSequenceKey[] }

/** The kernel of `characters.ground-keys`: the clip's keys solved for a body of these measures (what `groundAnimationsOf(skeleton)` solves on its first read). */
export const solveGroundKeys = (job: GroundKeysJob): GroundKeysResult => {
  const animation = groundAnimationsOf(buildSkeleton(job.measures)).find((entry) => entry.id === job.clip)
  if (!animation) throw new Error(`characters.ground-keys: ${job.clip} is not a ground clip`)
  return { clip: job.clip, keys: animation.keys }
}

/** A body's ground clip solved ahead of time (`characters.ground-keys`, lane `build`): the keys come back and `seedGroundKeys` hands them to the body's own skeleton. */
export const groundKeysKind: TaskKind<GroundKeysJob, GroundKeysResult> = Object.freeze({
  id: WORKER_KIND_ID.CHARACTER_GROUND_KEYS,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_GROUND_KEYS],
  run: solveGroundKeys,
})

/** One kick clip of one body: the body's measures and the clip's id (`KICK_CLIPS`). */
export type KickKeysJob = { readonly measures: BodyMeasures; readonly clip: string }
export type KickKeysResult = { readonly clip: string; readonly keys: readonly SequenceKey[] }

/** The kernel of `characters.kick-keys`: the kick clip's keys solved for a body of these measures (what `kickAnimationOf(skeleton, clip)` solves on its first read). */
export const solveKickKeysJob = (job: KickKeysJob): KickKeysResult => ({ clip: job.clip, keys: solveKickKeys(buildSkeleton(job.measures), job.clip) })

/** A body's kick clip solved ahead of time (`characters.kick-keys`, lane `build`): the keys come back and `seedKickKeys` hands them to the body's own skeleton. */
export const kickKeysKind: TaskKind<KickKeysJob, KickKeysResult> = Object.freeze({
  id: WORKER_KIND_ID.CHARACTER_KICK_KEYS,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_KICK_KEYS],
  run: solveKickKeysJob,
})

/** One stepping plan of one body (a stumble's steps: `shoveRecoveryOf`, a step aside, a turn): the body's measures and the plan (plain data). */
export type SteppingKeysJob = { readonly measures: BodyMeasures; readonly plan: Stepping }
export type SteppingKeysResult = { readonly keys: readonly SequenceKey[] }

/** The kernel of `characters.stepping-keys`: the plan's keys solved for a body of these measures (`steppingKeysOf`). */
export const solveSteppingKeys = (job: SteppingKeysJob): SteppingKeysResult => ({ keys: steppingKeysOf(buildSkeleton(job.measures), job.plan) })

/** A body's stepping clip solved off the frame (`characters.stepping-keys`, lane `build`): the keys come back and the caller compiles them (`compileSequence`) for the body's own skeleton. */
export const steppingKeysKind: TaskKind<SteppingKeysJob, SteppingKeysResult> = Object.freeze({
  id: WORKER_KIND_ID.CHARACTER_STEPPING_KEYS,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_STEPPING_KEYS],
  run: solveSteppingKeys,
})

/** An interaction named as plain data: one of the catalogue (`BODY_INTERACTIONS`, by id) or a duel (`duelInteraction` of these arguments). */
export type InteractionRef =
  | { readonly kind: 'catalogue'; readonly id: string }
  | { readonly kind: 'duel'; readonly attack: string; readonly defence: DuelDefenceChoice; readonly skill: SkillLevel; readonly stance: DuelStance; readonly leads?: DuelLeads }

/** The interaction a reference names. */
export const interactionOfRef = (ref: InteractionRef): BodyInteraction => {
  if (ref.kind === 'duel') return duelInteraction(ref.attack, ref.defence, ref.skill, ref.stance, ref.leads)
  const found = BODY_INTERACTIONS.find((entry) => entry.id === ref.id)
  if (!found) throw new Error(`characters.stage-interaction: ${ref.id} is not an interaction of the catalogue`)
  return found
}

/**
 * A distance read rather than given: the mean of the distances these interactions declare for bodies of these measures (`interactionDistance`, in this order), as a panel of
 * actions keeps one distance for every action of the same two bodies.
 */
export type MeanDistance = { readonly meanOf: readonly InteractionRef[]; readonly measures: readonly BodyMeasures[] }

/**
 * One staging: the interaction, the measures of each body in role order, and the distance they keep (`stageInteraction`'s `distanceOverride`: a number, or one read as a
 * `MeanDistance`), or none for the declared one.
 */
export type StageInteractionJob = { readonly interaction: InteractionRef; readonly measures: readonly BodyMeasures[]; readonly distance?: number | MeanDistance }

/** The mean distance of `MeanDistance`, summed in its order. */
export const meanDistanceOf = (mean: MeanDistance): number => {
  const skeletons = mean.measures.map(buildSkeleton)
  const asked = mean.meanOf.map((ref) => interactionDistance(interactionOfRef(ref), skeletons))
  return asked.reduce((sum, distance) => sum + distance, 0) / asked.length
}

/** The kernel of `characters.stage-interaction`: `stageInteraction` for bodies of these measures, as plain data (`stagedInteractionOf` makes the staging again from it). */
export const solveStagedKeys = (job: StageInteractionJob): StagedKeys => {
  const distance = typeof job.distance === 'object' ? meanDistanceOf(job.distance) : job.distance
  return stagedKeysOf(stageInteraction(interactionOfRef(job.interaction), job.measures.map(buildSkeleton), distance))
}

/** An interaction staged ahead of time (`characters.stage-interaction`, lane `build`): the keys come back and `stagedInteractionOf` places the bodies and compiles them. */
export const stageInteractionKind: TaskKind<StageInteractionJob, StagedKeys> = Object.freeze({
  id: WORKER_KIND_ID.CHARACTER_STAGE_INTERACTION,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_STAGE_INTERACTION],
  run: solveStagedKeys,
})

/** One body's joint reach: the body's measures (`skeleton.measures`). */
export type JointReachJob = { readonly measures: BodyMeasures }

/** The kernel of `characters.joint-reach`: `jointReachOf` for a body of these measures, metres (the same number the main thread reads for a skeleton of the same measures). */
export const solveJointReach = (job: JointReachJob): number => jointReachOf(buildSkeleton(job.measures))

/** How far a body's joints go from its axis over every animation (`characters.joint-reach`, lane `build`): the mannequin area spaces its row by it once it comes back. */
export const jointReachKind: TaskKind<JointReachJob, number> = Object.freeze({
  id: WORKER_KIND_ID.CHARACTER_JOINT_REACH,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_JOINT_REACH],
  run: solveJointReach,
})
