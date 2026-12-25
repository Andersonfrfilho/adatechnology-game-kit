import { skeleton as pure } from '@adatechnology/game-characters'

import type { StepClip, StepClips, StepPlanId } from '../avatar/mannequin-npc'
import { yawDelta } from '../avatar/mannequin-play-logic'
import type { FloorPlace } from '../avatar/mannequin-play-logic'

/**
 * The pair of the play mode between two stagings of its script, as plain numbers (no drawing): where each body stands for the next staging, the steps that take it there, and the
 * steps into the stance the staging's track begins in (`mannequin-play.ts` plays them with the step clips of the bodies about, `mannequin-npc.ts`).
 */

const DEG = Math.PI / 180

/** A step clip a body of the pair takes: forward, or `backward` (a stance's steps played back, the feet to the rest stance again), from where it stood when it began, and its clock. */
export type PairRun = { readonly id: StepPlanId; readonly clip: StepClip; readonly start: FloorPlace; readonly backward: boolean; t: number }
/**
 * A body of the pair between two stagings: its step clips, the steps it has still to take (to its place, and into the stance of the staging), the one it takes now, the stance it
 * stands in (the id of its clip, null at rest) and the pose it stands in (`base`: the rest, its legs those of the stance).
 */
export type PairWalker = {
  readonly clips: StepClips
  readonly legs: Uint8Array
  readonly scratch: Float64Array
  readonly base: Float64Array
  queue: { readonly id: StepPlanId; readonly backward: boolean }[]
  run: PairRun | null
  stance: StepPlanId | null
}

/**
 * Between two stagings a body of the pair moving more than this to its place steps there (metres; a staging's distance differs from the last's), and turning more than this turns by
 * steps (radians). Under them the move goes as the staging settles in, split between the two: a foot slides under 2 cm (4 cm halved; 8 degrees about the pelvis moves a foot under
 * 1.5 cm).
 */
export const STEP_OVER = 0.04
export const TURN_OVER = 8 * (Math.PI / 180)
/** The swing of a foot stepping into a stance or out of it, seconds (a step back's, `stepBackOf`). */
export const STANCE_SWING = 0.4
/**
 * Where each body of the pair stands for `staged`, the roles by `order` (body indices): the staging's frame turned so its roles lie along the line between the two bodies as they
 * stand, each role on the body already on its side (nobody crosses to the other side), one body where it is and the other at the staging's distance from it: the one that keeps the
 * pair nearest `home` (where it was laid; else, one body always closing in and the other backing off, the pair would walk away over the rounds). A move under `STEP_OVER` is split
 * between the two (each slides half, under 2 cm) instead of a step.
 */
export const pairPlacesOf = (places: readonly FloorPlace[], staged: pure.interaction.StagedInteraction, order: readonly [number, number], home: { readonly x: number; readonly z: number }): FloorPlace[] => {
  const [p0, p1] = [staged.participants[0]!.placement, staged.participants[1]!.placement]
  const [a, b] = [places[order[0]]!, places[order[1]]!]
  const yaw = Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(p1.x - p0.x, p1.z - p0.z)
  const c = Math.cos(yaw)
  const sn = Math.sin(yaw)
  const placed = (p: FloorPlace): FloorPlace => ({ x: b.x + (p.x - p1.x) * c + (p.z - p1.z) * sn, z: b.z - (p.x - p1.x) * sn + (p.z - p1.z) * c, yaw: yaw + p.yaw })
  const to = [placed(p0), placed(p1)]
  const shift = { x: to[0]!.x - a.x, z: to[0]!.z - a.z }
  // the share of the move the body of the first role takes (the rest is the other's): all of it, none, or half when it is too short to step
  const away = (share: number): number => Math.hypot((to[0]!.x + to[1]!.x) / 2 - shift.x * (1 - share) - home.x, (to[0]!.z + to[1]!.z) / 2 - shift.z * (1 - share) - home.z)
  const share = Math.hypot(shift.x, shift.z) <= STEP_OVER ? 0.5 : away(1) <= away(0) ? 1 : 0
  for (const k of [0, 1]) to[k] = { ...to[k]!, x: to[k]!.x - shift.x * (1 - share), z: to[k]!.z - shift.z * (1 - share) }
  const out: FloorPlace[] = []
  order.forEach((body, role) => (out[body] = to[role]!))
  return out
}
/** The steps that take a body from `from` to `to`: a turn to face the way (ahead or back, the nearer), the steps straight along it, a turn to the yaw of the place. */
export const pairStepsOf = (from: FloorPlace, to: FloorPlace): StepPlanId[] => {
  const ids: StepPlanId[] = []
  let yaw = from.yaw
  const turn = (by: number): void => {
    const degrees = Math.round(by / DEG)
    if (Math.abs(degrees) * DEG <= TURN_OVER) return
    // a turn past 90 degrees is two
    const parts = Math.ceil(Math.abs(degrees) / 90)
    for (let k = 0; k < parts; k++) ids.push(`turn:${Math.round(degrees / parts)}`)
    yaw += parts * Math.round(degrees / parts) * DEG
  }
  const dx = to.x - from.x
  const dz = to.z - from.z
  const d = Math.hypot(dx, dz)
  if (d > STEP_OVER) {
    const heading = Math.atan2(dx, dz)
    const ahead = Math.abs(yawDelta(yaw, heading)) <= Math.PI / 2
    turn(yawDelta(yaw, ahead ? heading : heading + Math.PI))
    ids.push(`step:${Math.round((ahead ? d : -d) * 100)}`)
  }
  turn(yawDelta(yaw, to.yaw))
  return ids
}
/**
 * The steps from the rest stance into the stance a staging's track begins in (a fighter's guard: a foot ahead, the other back), or null when its feet are within 2 cm and 8 degrees of
 * the rest's: each foot that moves steps to its place in turn, the left first, and the pelvis goes where the track has it, down on the bent knees with it (so the track comes in
 * over the legs with the feet where they stand).
 */
export const stanceStepsOf = (skeleton: pure.Skeleton, restPose: Float64Array, track: pure.CompiledSequence): pure.Stepping | null => {
  const sample = pure.createPose(skeleton)
  pure.samplePose(track, 0, sample)
  const posed = pure.createPosedSkeleton(skeleton)
  const feetOf = (pose: Float64Array): { x: number; y: number; z: number; yaw: number }[] => {
    pure.poseSkeleton(skeleton, pose, posed)
    return ['L', 'R'].map((side) => {
      const ankle = skeleton.index.get(`ankle${side}`)!
      const toes = skeleton.index.get(`toes${side}`)!
      const [x, z] = [posed.position[ankle * 3]!, posed.position[ankle * 3 + 2]!]
      return { x, y: posed.position[ankle * 3 + 1]!, z, yaw: Math.atan2(posed.position[toes * 3]! - x, posed.position[toes * 3 + 2]! - z) }
    })
  }
  // the pelvis's height as the body stands on its sole (`poseSkeleton`), in each pose
  const rest = feetOf(restPose)
  const restY = posed.position[1]!
  const stance = feetOf(sample)
  const stanceY = posed.position[1]!
  const moves: pure.FootMove[] = []
  ;(['L', 'R'] as const).forEach((foot, k) => {
    const by: [number, number] = [stance[k]!.x - rest[k]!.x, stance[k]!.z - rest[k]!.z]
    const turn = yawDelta(rest[k]!.yaw, stance[k]!.yaw)
    if (Math.hypot(by[0], by[1]) <= 0.02 && Math.abs(turn) <= TURN_OVER) return
    const from = moves.length * STANCE_SWING
    // a foot that stands on its ball in the stance (its ankle up) lands so
    const heel = stance[k]!.y - rest[k]!.y
    moves.push({ foot, from, to: from + STANCE_SWING, by, turn, lift: pure.STEP_LIFT, ...(heel > 0.01 ? { heel } : {}) })
  })
  if (moves.length === 0) return null
  const duration = moves.length * STANCE_SWING
  // the pelvis goes down and over with the first step, so the next foot reaches its place lifted
  return { duration, pelvis: { from: 0, to: STANCE_SWING, shift: [sample[0]! - restPose[0]!, sample[2]! - restPose[2]!], turn: 0, rise: stanceY - restY }, moves }
}
