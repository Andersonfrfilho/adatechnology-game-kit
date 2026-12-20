import { createReachSolver } from './interaction/reach'
import type { ReachSolver } from './interaction/reach'
import { frontPoint } from './interaction/shell'
import type { BodyShell } from './interaction/shell'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Blows to the body (owner, 2026-12-19: "golpes por baixo"): the stomach and the ribs as targets of a fist, the guard that covers them (the elbows dropped, the forearms in front of the trunk),
 * what decides that a blow goes there (the look of who throws it, the guard of who takes it), and how a body takes one: folded over the stomach, bent over the side of the ribs. Plain numbers
 * and the skeleton's own data, any body: the angles are degrees, the heights read off the body's own torso levels.
 */

export type BodyBlowTarget = 'stomach' | 'ribs'
/** Where a body blow landed: the stomach, or the ribs of the body's own left (`ribsL`, +x) or right (`ribsR`, -x). */
export type BodyBlowPlace = 'stomach' | 'ribsL' | 'ribsR'
/** The guard held up in front of the face (`high`) or dropped to cover the trunk (`low`). */
export type GuardLevel = 'high' | 'low'
/** Where a blow goes: the head (the face, the jaw, the chin) or the body (`BodyBlowTarget`). */
export type BlowHeight = 'head' | 'body'

/**
 * The look that takes the guard and the fists down (degrees below the level): a player who looks lower than this drops its guard to the trunk and throws its punches at the body (declared:
 * from a fighting distance of 0.7 to 1 m, the stomach of someone of the same height is 27 to 35 degrees below the eyes and its chest 15 to 25, so looking at the chest from close in keeps the
 * guard high).
 */
export const LOW_LOOK = 25
/** The guard of a body that looks `pitch` degrees up (positive) or down (negative): low past `LOW_LOOK`. */
export const guardLevelOf = (pitch: number): GuardLevel => (pitch <= -LOW_LOOK ? 'low' : 'high')
/** Where the punches of a body that looks `pitch` degrees up (positive) or down go. */
export const blowHeightOf = (pitch: number): BlowHeight => (pitch <= -LOW_LOOK ? 'body' : 'head')
/** Whether a guard held at `level` covers a blow to `height`: the high guard the head, the low guard the trunk, never both (a guard dropped to the body leaves the face open, and the other way). */
export const guardCoversBlow = (level: GuardLevel, height: BlowHeight): boolean => (level === 'high') === (height === 'head')

/**
 * The body target of each fist strike when it is thrown low: the straight blows of the lead hand and the uppercut dig into the stomach, the rear hand's cross and the hook go round to the
 * ribs on the side that faces the fist (the open side under a high guard). The shove has none (it is on the chest already).
 */
const BODY_TARGET_OF: Readonly<Record<string, BodyBlowTarget>> = { jab: 'stomach', punch_right: 'ribs', hook: 'ribs', uppercut: 'stomach' }
export const bodyTargetOf = (strike: string): BodyBlowTarget | null => BODY_TARGET_OF[strike] ?? null

/**
 * Where on the trunk each target is: `below` is the share of the way from the lower ribs (`underbust`) down to the waist, `across` the share of the trunk's half breadth toward the side facing
 * the fist (declared from the surface anatomy: the stomach is the pit under the breastbone, the epigastrium, a little below the lower ribs; a hook to the body lands on the lowest ribs, at the
 * side, the liver's on the right and the spleen's on the left).
 */
export const BODY_BLOW_AT: Readonly<Record<BodyBlowTarget, { readonly below: number; readonly across: number }>> = {
  stomach: { below: 0.4, across: 0 },
  ribs: { below: 0.15, across: 0.8 },
}
/** The height of `target` on the body of `skeleton`, reference metres. */
export const bodyBlowHeightOf = (skeleton: Skeleton, target: BodyBlowTarget): number => {
  const torso = skeleton.measures.sections.torso
  return torso.underbust.height + BODY_BLOW_AT[target].below * (torso.waist.height - torso.underbust.height)
}
/**
 * Where the knuckles of a body blow land on `on` (its shell, as it stands: `onPosed`), in its frame: the trunk's front at the target's height, `side` (+1 the body's left, -1 its right) the side
 * of the ribs facing the fist, out along the surface by `skin`. `out[0..2]` the point, `out[3..5]` the outward normal.
 */
export function bodyBlowPointOf(on: BodyShell, onPosed: PosedSkeleton, target: BodyBlowTarget, side: number, skin: number, out: Float64Array): void {
  frontPoint(on, onPosed, bodyBlowHeightOf(on.skeleton, target), side * BODY_BLOW_AT[target].across, out)
  for (let c = 0; c < 3; c++) out[c] = out[c]! + out[3 + c]! * skin
}
/** The place a body blow to `target` landed: the stomach, or the ribs of the side `side` (+1 the body's left). */
export const bodyBlowPlaceOf = (target: BodyBlowTarget, side: number): BodyBlowPlace => (target === 'stomach' ? 'stomach' : side >= 0 ? 'ribsL' : 'ribsR')
/** The target and the side (+1 the body's left) of a place named by `bodyBlowPlaceOf`, or null for a place that is not on the body (the face, the jaw...). */
export const bodyBlowOf = (place: string | undefined): { readonly target: BodyBlowTarget; readonly side: number } | null =>
  place === 'stomach' ? { target: 'stomach', side: 0 } : place === 'ribsL' ? { target: 'ribs', side: 1 } : place === 'ribsR' ? { target: 'ribs', side: -1 } : null

/**
 * Where a body blow is stopped on a low guard (`on`, as it stands: `onPosed`), in its frame: on the forearm of `hand` (the hand on the fist's side as the guard faces it), at `height` (the posed
 * height the blow was aimed at, the same frame; between the elbow and the wrist, never past the forearm's ends), out of it toward the fist's shoulder (`fromX`, `fromY`, `fromZ`, the same frame)
 * by the forearm's radius and `skin`: the fist stops on the forearm or the elbow, never on the trunk behind them. `out[0..2]` the point, `out[3..5]` the way out.
 */
export function lowBlockPointOf(on: Skeleton, onPosed: PosedSkeleton, hand: 'L' | 'R', height: number, fromX: number, fromY: number, fromZ: number, skin: number, out: Float64Array): void {
  const elbow = on.index.get(`elbow${hand}`)! * 3
  const wrist = on.index.get(`wrist${hand}`)! * 3
  const p = onPosed.position
  // the blow's height on the forearm, as the share of the way from the elbow to the wrist
  const dy = p[wrist + 1]! - p[elbow + 1]!
  const share = Math.abs(dy) > 1e-6 ? Math.max(0, Math.min(0.85, (height - p[elbow + 1]!) / dy)) : 0.5
  for (let c = 0; c < 3; c++) out[c] = p[elbow + c]! + share * (p[wrist + c]! - p[elbow + c]!)
  let dx = fromX - out[0]!, ey = fromY - out[1]!, dz = fromZ - out[2]!
  const l = Math.hypot(dx, ey, dz) || 1
  dx /= l; ey /= l; dz /= l
  const forearm = on.measures.sections.forearm.mid
  const radius = Math.min(forearm.breadth, forearm.depth) / 2 + skin
  out[0] = out[0]! + dx * radius
  out[1] = out[1]! + ey * radius
  out[2] = out[2]! + dz * radius
  out[3] = dx
  out[4] = ey
  out[5] = dz
}

// ---- the guard that covers the body ---------------------------------------------------------------------------------------------------------------------------------

/** The pose slots of the arm of `side` the low guard moves: the clavicle, the shoulder, the elbow, the forearm and the wrist. */
const ARM_SLOTS = (side: 'L' | 'R'): string[] => [`clavicle${side}.elevation`, `clavicle${side}.protraction`, `shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`, `forearm${side}.pronation`, `wrist${side}.flexion`, `wrist${side}.radialDeviation`]
/**
 * The low guard (declared from boxing's body defence: the elbows dropped onto the flanks and the forearms brought in front of the stomach, the fists at the chest): the elbow `elbowAcross` of
 * the half breadth out on the trunk's front, `elbowBelow` of the way from the waist down to the iliac crest, `elbowOut` metres off it; the wrist `wristAcross` of the half breadth out at the lower ribs, `wristOut` off it and `wristUp` above. The forearms then
 * cross the stomach and the lower ribs a hand's breadth in front of them. The distances off the trunk are an adult's of `LOW_GUARD_STATURE`, scaled by the body's stature (a child's arms are short).
 */
export const LOW_GUARD = { elbowAcross: 0.7, elbowBelow: 0.5, elbowOut: 0.14, wristAcross: 0.18, wristOut: 0.14, wristUp: 0.08 } as const
/** The stature the distances of `LOW_GUARD` are given for (metres). */
export const LOW_GUARD_STATURE = 1.75
/** The trunk bends a little over the guard dropped to it (degrees, declared: the abdominals braced). */
export const LOW_GUARD_TRUNK: Readonly<Record<string, number>> = { 'lumbar.flexion': 6, 'thoracic.flexion': 4 }
/** The share of the guard's turn of the trunk (the rear shoulder back) the low guard keeps (declared: the trunk squares a little so the rear forearm covers the stomach too). */
export const LOW_GUARD_TWIST = 0.5

/**
 * The low guard of `skeleton` from its high guard pose `guard` (`fightGuardOf`): the trunk braced (`LOW_GUARD_TRUNK`), then each arm solved by inverse kinematics so its elbow and its wrist go
 * where `LOW_GUARD` puts them on the body as it then stands, the trunk's turn eased (`LOW_GUARD_TWIST`). Written into `out` (the legs and the rest of the pose are the guard's). Answers the worst miss of an elbow or a wrist (metres).
 * Solved once per body: a few milliseconds.
 */
export const lowGuardPoseOf = (skeleton: Skeleton, shell: BodyShell, guard: Float64Array, out: Float64Array): number => {
  out.set(guard)
  for (const joint of ['lumbar', 'thoracic']) {
    const slot = poseSlot(skeleton, joint, 'twist')
    if (slot >= 0) out[slot] = out[slot]! * LOW_GUARD_TWIST
  }
  for (const [name, value] of Object.entries(LOW_GUARD_TRUNK)) {
    const [joint, axis] = name.split('.') as [string, string]
    const slot = poseSlot(skeleton, joint, axis)
    if (slot >= 0) out[slot] = out[slot]! + value
  }
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, out, posed)
  const torso = skeleton.measures.sections.torso
  const scale = skeleton.measures.stature / LOW_GUARD_STATURE
  const point = new Float64Array(6)
  const targets = new Float64Array(6)
  const weights = Float64Array.of(1, 1)
  const rest = new Float64Array(out)
  let worst = 0
  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? 1 : -1
    const ref = (id: string): [number, number, number] => {
      const j = skeleton.index.get(id)!
      return [skeleton.reference[j * 3]!, skeleton.reference[j * 3 + 1]!, skeleton.reference[j * 3 + 2]!]
    }
    const solver: ReachSolver = createReachSolver(skeleton, ARM_SLOTS(side), [{ joint: `elbow${side}`, at: ref(`elbow${side}`) }, { joint: `wrist${side}`, at: ref(`wrist${side}`) }])
    frontPoint(shell, posed, torso.waist.height + LOW_GUARD.elbowBelow * (torso.iliacCrest.height - torso.waist.height), sign * LOW_GUARD.elbowAcross, point)
    for (let c = 0; c < 3; c++) targets[c] = point[c]! + point[3 + c]! * LOW_GUARD.elbowOut * scale
    frontPoint(shell, posed, torso.underbust.height, sign * LOW_GUARD.wristAcross, point)
    for (let c = 0; c < 3; c++) targets[3 + c] = point[c]! + point[3 + c]! * LOW_GUARD.wristOut * scale
    targets[4] = targets[4]! + LOW_GUARD.wristUp * scale
    // the bones do not stretch: the elbow goes toward its place at the upper arm's length from the shoulder, the wrist toward its own at the forearm's from the elbow
    const reachToward = (from: ArrayLike<number>, o: number, length: number): void => {
      const dx = targets[o]! - from[0]!, dy = targets[o + 1]! - from[1]!, dz = targets[o + 2]! - from[2]!
      const l = Math.hypot(dx, dy, dz) || 1
      targets[o] = from[0]! + (dx * length) / l
      targets[o + 1] = from[1]! + (dy * length) / l
      targets[o + 2] = from[2]! + (dz * length) / l
    }
    const s = skeleton.index.get(`shoulder${side}`)! * 3
    const e = skeleton.index.get(`elbow${side}`)! * 3
    const w = skeleton.index.get(`wrist${side}`)! * 3
    const r = skeleton.reference
    reachToward(posed.position.subarray(s, s + 3), 0, Math.hypot(r[e]! - r[s]!, r[e + 1]! - r[s + 1]!, r[e + 2]! - r[s + 2]!))
    reachToward(targets.subarray(0, 3), 3, Math.hypot(r[w]! - r[e]!, r[w + 1]! - r[e + 1]!, r[w + 2]! - r[e + 2]!))
    worst = Math.max(worst, solver.solve(out, targets, weights, rest, undefined, 30))
  }
  return worst
}

// ---- reading the guard: where the next blow goes ---------------------------------------------------------------------------------------------------------------------

/** What a body reads of the guard in front of it: the level it is held at (null: not held) and how many of its last blows to the face in a row that guard stopped. */
export type GuardRead = { readonly guard: GuardLevel | null; readonly faceBlocked: number }
/** A body that had this many of its blows to the face stopped in a row goes to the body (declared: twice is a pattern, once is chance). */
export const FACE_BLOCKS_TO_GO_LOW = 2
/** A guard held high is tested with this many blows to the face first: once it has stopped them, the body goes under it (declared: a boxer jabs at the guard to see it hold, then digs to the body). */
export const HIGH_GUARD_TESTS = 1
/**
 * Where a body throws its next blow from what it reads of the other's guard (owner, 2026-12-19: "o NPC lê a guarda do jogador"): at the body when the guard is held high and has stopped
 * `HIGH_GUARD_TESTS` of its blows to the face (it tests the guard first), or when it stopped its last `FACE_BLOCKS_TO_GO_LOW`; at the head when the guard is dropped to the body, or when
 * nothing says otherwise.
 */
export const blowHeightFor = (read: GuardRead): BlowHeight => {
  if (read.guard === 'low') return 'head'
  const enough = read.guard === 'high' ? HIGH_GUARD_TESTS : FACE_BLOCKS_TO_GO_LOW
  return read.faceBlocked >= enough ? 'body' : 'head'
}
/**
 * The combination a fighter throws when it goes to the body: the body blow, then the other hand to the face (the guard comes down to the body and the head is open): after the jab to the
 * stomach the cross to the face, after the cross to the ribs the jab. Null for a strike that is not thrown low.
 */
export const bodyComboOf = (strike: string): { readonly first: string; readonly target: BodyBlowTarget; readonly then: string } | null => {
  const target = bodyTargetOf(strike)
  if (!target) return null
  return { first: strike, target, then: strike === 'jab' || strike === 'uppercut' ? 'punch_right' : 'jab' }
}

/**
 * The lead a fighter that goes to the body throws, among the strikes that reach (`reaching`, in its order of preference): the one at the other target than its last body blow (`last`), so
 * the stomach and the ribs take turns (a fighter that only ever jabbed the stomach would never open the side, and the player's low guard would read it at once); else the first. Null when
 * nothing reaches.
 */
export const bodyLeadOf = (reaching: readonly string[], last: BodyBlowTarget | null): string | null => {
  const turn = last === null ? undefined : reaching.find((id) => {
    const target = bodyTargetOf(id)
    return target !== null && target !== last
  })
  return turn ?? reaching[0] ?? null
}

// ---- taking a blow to the body ----------------------------------------------------------------------------------------------------------------------------------------

/**
 * How a body takes a blow to the body, degrees at the whole of it (declared estimates from the way a boxer folds: a blow to the stomach drives the air out, the trunk flexes over it, the hips go
 * back and the knees give; one to the ribs bends the trunk sideways over the side hit and the head goes with it):
 * - `stomach`: the lumbar and thoracic spine and the neck flex, the hips and the knees bend (the feet stay where they are: the pelvis goes back over them);
 * - `ribs`: the spine bends to the side hit (`toward`: signed per body so that it moves the head toward that side) and folds a little forward.
 */
export const BODY_BLOW_REACTION: Readonly<Record<BodyBlowTarget, { readonly angles: Readonly<Record<string, number>>; readonly toward: readonly string[] }>> = {
  stomach: { angles: { 'lumbar.flexion': 18, 'thoracic.flexion': 14, 'neck.flexion': 10, 'hipL.flexion': 16, 'hipR.flexion': 16, 'kneeL.flexion': 14, 'kneeR.flexion': 14, 'ankleL.dorsiflexion': 6, 'ankleR.dorsiflexion': 6 }, toward: [] },
  ribs: { angles: { 'lumbar.lateralFlexion': 10, 'thoracic.lateralFlexion': 12, 'neck.lateralFlexion': 6, 'lumbar.flexion': 6, 'thoracic.flexion': 4, 'hipL.flexion': 5, 'hipR.flexion': 5, 'kneeL.flexion': 6, 'kneeR.flexion': 6 }, toward: ['lumbar.lateralFlexion', 'thoracic.lateralFlexion', 'neck.lateralFlexion'] },
}

/** The hand of a body hurt in the body goes to the place: on the stomach the right hand on the pit under the breastbone; on the ribs the hand of the side hit, its elbow closed over them. */
export const bodyHurtPlaceOf = (skeleton: Skeleton, place: BodyBlowPlace): { readonly joint: string; readonly at: readonly [number, number, number]; readonly side: 'L' | 'R' } => {
  const blow = bodyBlowOf(place)!
  const torso = skeleton.measures.sections.torso
  const height = bodyBlowHeightOf(skeleton, blow.target)
  // the trunk level at that height: between the lower ribs and the waist
  const u = BODY_BLOW_AT[blow.target].below
  const half = (torso.underbust.breadth + u * (torso.waist.breadth - torso.underbust.breadth)) / 2
  const front = torso.underbust.front + u * (torso.waist.front - torso.underbust.front)
  const across = blow.target === 'ribs' ? 0.7 : 0
  // the palm lies on the skin, half a hand's thickness out
  const skin = skeleton.measures.sections.hand.thickness / 2
  const surfaceX = blow.side * across * half
  const surfaceZ = front * Math.sqrt(Math.max(0, 1 - across * across))
  // out along the normal of the trunk's ellipse there (not straight ahead: over the ribs the skin turns away), so the palm lies on the skin and not in it
  const normalX = surfaceX / (half * half)
  const normalZ = surfaceZ / (front * front)
  const normal = Math.hypot(normalX, normalZ) || 1
  const x = surfaceX + (normalX / normal) * skin
  const z = surfaceZ + (normalZ / normal) * skin
  const j = skeleton.index.get('lumbar')! * 3
  const at: [number, number, number] = [x - skeleton.reference[j]!, height - skeleton.reference[j + 1]!, z - skeleton.reference[j + 2]!]
  return { joint: 'lumbar', at, side: blow.target === 'stomach' ? 'R' : blow.side > 0 ? 'L' : 'R' }
}

/** Lays the reaction to a blow to the body over a pose, `weight` of it, the feet kept where they stand. Made once per body. */
export type BodyBlowLayer = {
  lay(pose: Float64Array, place: BodyBlowPlace, weight: number): void
}
export const createBodyBlowLayer = (skeleton: Skeleton): BodyBlowLayer => {
  const posed = createPosedSkeleton(skeleton)
  const probe = createPose(skeleton)
  const ankles = [skeleton.index.get('ankleL')! * 3, skeleton.index.get('ankleR')! * 3] as const
  const head = skeleton.index.get('head')! * 3
  const slots = new Map<string, number>()
  const slotOf = (name: string): number => {
    let slot = slots.get(name)
    if (slot === undefined) {
      const [joint, axis] = name.split('.') as [string, string]
      slots.set(name, (slot = poseSlot(skeleton, joint, axis)))
    }
    return slot
  }
  /** The sign that moves the head toward the body's left (+x) by the angle `name`, read off this skeleton once (the conventions are the joints'). */
  const leftward = new Map<string, number>()
  const leftwardOf = (name: string): number => {
    let sign = leftward.get(name)
    if (sign !== undefined) return sign
    probe.fill(0)
    poseSkeleton(skeleton, probe, posed)
    const before = posed.position[head]!
    probe[slotOf(name)] = 10
    poseSkeleton(skeleton, probe, posed)
    sign = posed.position[head]! >= before ? 1 : -1
    leftward.set(name, sign)
    return sign
  }
  const feet = (pose: Float64Array): [number, number] => {
    poseSkeleton(skeleton, pose, posed)
    const p = posed.position
    return [(p[ankles[0]]! + p[ankles[1]]!) / 2, (p[ankles[0] + 2]! + p[ankles[1] + 2]!) / 2]
  }
  return {
    lay(pose, place, weight) {
      if (weight <= 0) return
      const blow = bodyBlowOf(place)
      if (!blow) return
      const reaction = BODY_BLOW_REACTION[blow.target]
      const [x0, z0] = feet(pose)
      for (const [name, value] of Object.entries(reaction.angles)) {
        const slot = slotOf(name)
        if (slot < 0) continue
        const sign = reaction.toward.includes(name) ? blow.side * leftwardOf(name) : 1
        pose[slot] = pose[slot]! + value * sign * weight
      }
      // the feet stay where they stood: the root goes back (and aside) by what the bent legs moved them
      const [x1, z1] = feet(pose)
      pose[0] = pose[0]! - (x1 - x0)
      pose[2] = pose[2]! - (z1 - z0)
    },
  }
}
