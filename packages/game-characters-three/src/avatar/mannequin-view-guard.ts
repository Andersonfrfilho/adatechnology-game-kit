import { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'

/**
 * The guard in the first person (owner, 2026-12-25): the arms that strike nothing are held wide, at the lower and side corners of the view, so the forearms and hands do not stand between the eye and who
 * is hit, looking level or down. Each arm is solved each frame against the view (`createReachSolver`): the hands go with the look. The third person and a striking arm on its way are not touched.
 *
 * It is only the view's: a held guard is read by the rules where the guard really is (`ruled`), and the arms come back to it as a blow it stops comes (`brace`).
 */

/**
 * Where a hand waits, metres in the view's own frame from the eyes (`side`: out to that hand's side; `down`: under the line of sight; `ahead`: along it), and where its elbow goes, metres from the
 * shoulder (body's frame). `knuckle` keeps the fingers out too: without it the hand turns in toward the middle.
 */
export const VIEW_GUARD = {
  wrist: { side: 0.3, down: 0.2, ahead: 0.27 },
  knuckle: { side: 0.32, down: 0.16, ahead: 0.34 },
  elbow: { side: 0.12, down: 0.24, ahead: 0.04 },
  /** The elbow's pull against the hand's (1): it only shapes the arm. */
  elbowWeight: 0.3,
  /**
   * Looking down, the places before the eyes are by the shoulders and the arm cannot fold into them: the hands go this much further out (share), whole from `by` radians under the level. Every length
   * grows alike, so they stay where they were in the picture.
   */
  lookingDown: { further: 0.5, by: Math.PI / 3 },
} as const
/** A striking arm leaves the wide guard evenly over its way to the contact, is the clip's and the aim's until this long after it, seconds, and then eases back over this long. */
export const VIEW_GUARD_STRIKE = { hold: 0.1, back: 0.25 } as const
/** Seconds an arm takes, about, to go to the wide guard and back. */
const FOLLOW = 0.12
/** How long before the contact of a blow the held guard stops the arms are back in it, seconds. */
const BRACED = 0.03
const ITERATIONS = 10
/**
 * Where a solve with no answer of its own yet starts, degrees, by the arm's slots (shoulder flexion, abduction, internal rotation, elbow flexion): the upper arm by the flank, the forearm turned out. From the
 * chin's guard the descent stopped with the elbow drawn back and high, the hand 11 cm short.
 */
const SEED: Readonly<Record<number, number>> = { 1: 0, 2: 20, 3: -70, 4: 110 }
const LEAST = 1e-3

const SIDES = ['L', 'R'] as const
const smoothstep = (x: number): number => x * x * (3 - 2 * x)

/** The blow playing as the guard reads it: its hand (`both` for a shove), seconds to its contact (negative after it). */
export type ViewGuardBlow = { readonly hand: 'L' | 'R' | 'both'; readonly contactIn: number }

export type ViewGuard = {
  /** Lays the arms of `pose` wide of the view of `camera`, `weight` of the way (0: lets them go at once), `blow` the punch or shove playing (null: none, or a kick), `bodyYaw` the yaw of the body's root. */
  lay(pose: Float64Array, camera: THREE_NS.Object3D, bodyYaw: number, weight: number, blow: ViewGuardBlow | null, dt: number): void
  /** A blow the held guard stops reaches it in `contactIn` seconds (negative: it just did): told every frame, taken by the next `lay`. */
  brace(contactIn: number): void
  /** The body with its guard not laid wide (`hold`, before the last `lay`), or null with no guard held there. */
  readonly ruled: pure.PosedSkeleton | null
  /** Keeps `pose` as the guard the rules read, before `lay` changes it (`stand` as `poseSkeleton` takes it). */
  hold(pose: Float64Array, stand: Parameters<typeof pure.poseSkeleton>[3]): void
  reset(): void
}

export const createViewGuard = (THREE: Three, skeleton: pure.Skeleton): ViewGuard => {
  const reference = (joint: string): [number, number, number] => {
    const j = skeleton.index.get(joint)! * 3
    return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
  }
  const armOf = (side: 'L' | 'R') => {
    const names = [`clavicle${side}.protraction`, `shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`, `forearm${side}.pronation`, `wrist${side}.flexion`, `wrist${side}.radialDeviation`]
    const joints = [`elbow${side}`, `wrist${side}`, `middleMCP${side}`, `shoulder${side}`, 'eyeL', 'eyeR']
    const solver = pure.interaction.createReachSolver(skeleton, names, joints.map((joint) => ({ joint, at: reference(joint) })))
    /** The angles solved last, the solve's next start (`warm`: it has them): from the pose each frame, the elbow flipped between two answers. */
    return { solver, sign: side === 'L' ? 1 : -1, weight: 0, since: Infinity, last: new Float64Array(solver.slots.length), warm: false }
  }
  const arms = { L: armOf('L'), R: armOf('R') }
  const work = new Float64Array(skeleton.poseSize)
  /** What the solve is held to: its own start, so the arm moves only as far as the places it goes to do (held to the clip's angles it slid to another answer as a punch began). */
  const held = new Float64Array(skeleton.poseSize)
  const at = new Float64Array(18)
  const targets = new Float64Array(18)
  const weights = Float64Array.of(VIEW_GUARD.elbowWeight, 1, 1, 0, 0, 0)
  const forward = new THREE.Vector3()
  /** The frame's view, filled by `lay`: the eyes, and the sine and cosine of the look's yaw and pitch in the body's frame. */
  const frame = new Float64Array(7)
  /** The target at `o`, a place of `VIEW_GUARD` before the eyes: `x` to the body's left of the look, `y` over it, `z` along it. */
  const place = (o: number, { side, down, ahead }: { readonly side: number; readonly down: number; readonly ahead: number }, across: number, far: number): void => {
    const x = side * across, y = -down * far, z = ahead * far
    const sy = frame[3]!, cy = frame[4]!, sp = frame[5]!, cp = frame[6]!
    targets[o] = frame[0]! + x * cy - y * sy * sp + z * sy * cp
    targets[o + 1] = frame[1]! + y * cp + z * sp
    targets[o + 2] = frame[2]! - x * sy - y * cy * sp + z * cy * cp
  }
  const scale = skeleton.measures.stature / pure.LOW_GUARD_STATURE
  const guarded = pure.createPosedSkeleton(skeleton)
  let ruled: pure.PosedSkeleton | null = null
  let holding = false
  /** The soonest blow braced for since the last `lay` (Infinity: none). */
  let coming = Infinity
  const braced: { hand: 'both'; contactIn: number } = { hand: 'both', contactIn: 0 }

  const reset = (): void => {
    holding = false
    ruled = null
    coming = Infinity
    for (const side of SIDES) {
      arms[side].weight = 0
      arms[side].since = Infinity
      arms[side].warm = false
    }
  }

  return {
    reset,
    brace(contactIn) {
      coming = Math.min(coming, contactIn)
    },
    get ruled() {
      return ruled
    },
    hold(pose, stand) {
      pure.poseSkeleton(skeleton, pose, guarded, stand)
      ruled = guarded
      holding = true
    },
    lay(pose, camera, bodyYaw, weight, own, dt) {
      if (weight <= LEAST) return reset()
      if (!holding) ruled = null
      holding = false
      braced.contactIn = coming - BRACED
      const blow = own ?? (coming === Infinity ? null : braced)
      coming = Infinity
      camera.getWorldDirection(forward)
      // the view in the body's frame (front +z, left +x)
      const yaw = Math.atan2(forward.x, forward.z) - bodyYaw
      const pitch = Math.asin(Math.max(-1, Math.min(1, forward.y)))
      frame[3] = Math.sin(yaw)
      frame[4] = Math.cos(yaw)
      frame[5] = Math.sin(pitch)
      frame[6] = Math.cos(pitch)
      const { further, by } = VIEW_GUARD.lookingDown
      const far = scale * (1 + further * smoothstep(Math.min(1, Math.max(0, -pitch / by))))
      for (const side of SIDES) {
        const arm = arms[side]
        const strikes = blow !== null && (blow.hand === side || blow.hand === 'both')
        if (strikes && blow.contactIn > 0) {
          // on its way the arm leaves the wide guard evenly, gone at the contact: a jab's is a few frames, and a share of the way dropped it at once
          arm.since = -1
          arm.weight *= blow.contactIn / (blow.contactIn + Math.max(dt, 1e-4))
        } else {
          let wanted = 1
          if (strikes) {
            arm.since = -blow.contactIn
            wanted = smoothstep(Math.min(1, Math.max(0, (arm.since - VIEW_GUARD_STRIKE.hold) / VIEW_GUARD_STRIKE.back)))
          }
          if (strikes && arm.since < VIEW_GUARD_STRIKE.hold) arm.weight = 0
          else arm.weight += (wanted - arm.weight) * (dt > 0 ? 1 - Math.exp(-dt / FOLLOW) : 1)
        }
        const w = arm.weight * weight
        if (w <= LEAST) continue
        const { solver, sign, last } = arm
        const { slots } = solver
        work.set(pose)
        for (let i = 0; i < slots.length; i++) work[slots[i]!] = arm.warm ? last[i]! : (SEED[i] ?? work[slots[i]!]!)
        solver.pointsOf(work, at)
        const ex = (at[12]! + at[15]!) / 2, ey = (at[13]! + at[16]!) / 2, ez = (at[14]! + at[17]!) / 2
        targets[0] = at[9]! + sign * VIEW_GUARD.elbow.side * scale
        targets[1] = at[10]! - VIEW_GUARD.elbow.down * scale
        targets[2] = at[11]! + VIEW_GUARD.elbow.ahead * scale
        frame[0] = ex
        frame[1] = ey
        frame[2] = ez
        place(3, VIEW_GUARD.wrist, sign * far, far)
        place(6, VIEW_GUARD.knuckle, sign * far, far)
        held.set(work)
        solver.solve(work, targets, weights, held, undefined, ITERATIONS)
        arm.warm = true
        for (let i = 0; i < slots.length; i++) {
          const k = slots[i]!
          last[i] = work[k]!
          pose[k] = pose[k]! + (work[k]! - pose[k]!) * w
        }
      }
    },
  }
}
