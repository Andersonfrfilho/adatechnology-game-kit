import { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'

/**
 * The guard in the first person (owner, 2026-12-25): the arms that strike nothing are held wide, at the lower and side corners of the view, so the forearms and hands do not stand between the eye and who
 * is hit, looking level or down. Each arm is solved each frame against the view (`createReachSolver`): the hands go with the look. The third person and a striking arm on its way are not touched.
 *
 * Out of the guard, in a fall, its rise or a hurt, an arm that the true pose brings to the eye (the hand of a hurt on the face, a fall begun again while getting up) is drawn in the same wide places (`keepOff`): cut by the near plane it
 * showed hollow in the middle of the view.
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
/**
 * How near the eye (metres, from the joints of the forearm and hand) an arm of the true pose out of the guard starts to be drawn wide, and is wholly there; a hand lower than `floor[1]` (metres over the
 * floor) stays where it is the more the lower it is, wholly from `floor[0]`: it holds the body up. Seconds it takes, about, to go (`in`: a hurt brings the hand to the face in a few frames) and back.
 */
export const VIEW_CLEAR = { far: 0.52, near: 0.38, floor: [0.1, 0.22], in: 0.06, out: 0.12 } as const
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
  /** Lays the arms of `pose` wide of the view of `camera`, `weight` of the way (0: lets them go at once), `blow` the punch or shove playing (null: none, or a kick), `bodyYaw` the yaw of the body's root, `viewOff` how far the view is from the eyes of the head (the body's frame, metres): held still in a blow, it is not where the head goes. */
  lay(pose: Float64Array, camera: THREE_NS.Object3D, bodyYaw: number, weight: number, blow: ViewGuardBlow | null, dt: number, viewOff: THREE_NS.Vector3): void
  /** A blow the held guard stops reaches it in `contactIn` seconds (negative: it just did): told every frame, taken by the next `lay`. */
  brace(contactIn: number): void
  /** The body with its guard not laid wide (`hold`, before the last `lay`), or null with no guard held there. */
  readonly ruled: pure.PosedSkeleton | null
  /** Keeps `pose` as the guard the rules read, before `lay` changes it (`stand` as `poseSkeleton` takes it). */
  hold(pose: Float64Array, stand: Parameters<typeof pure.poseSkeleton>[3]): void
  reset(): void
  /**
   * The body as the first person draws it, `drawn` (the true pose `pose` as it stands posed and placed, never written) with the arms that come to the eye laid wide of the view of `camera`; null: none
   * does, `drawn` is what is seen. `struck`: down or hurt now; else no arm is taken off, and one already off eases back.
   */
  keepOff(pose: Float64Array, drawn: pure.PosedSkeleton, camera: THREE_NS.Object3D, bodyYaw: number, dt: number, struck: boolean): pure.PosedSkeleton | null
  /** Lets `keepOff` go at once (the third person). */
  release(): void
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
    const index = (joint: string): number => skeleton.index.get(`${joint}${side}`)!
    /** The joints of the arm from its clavicle down (the definitions come parents first), and those `keepOff` reads the nearness of. */
    const own = new Set([`clavicle${side}`])
    for (const { id, parent } of skeleton.defs) if (parent !== null && own.has(parent)) own.add(id)
    const chain = [...own].map((id) => skeleton.index.get(id)!)
    const probes = ['elbow', 'wrist', 'middleMCP', 'middleDIP'].map(index)
    return { solver, sign: side === 'L' ? 1 : -1, weight: 0, since: Infinity, last: new Float64Array(solver.slots.length), warm: false, off: 0, chain, probes, wrist: index('wrist') }
  }
  const arms = { L: armOf('L'), R: armOf('R') }
  /** The same arms as `keepOff` solves them: its own starts, which the guard's `reset` does not drop. */
  const clears = { L: armOf('L'), R: armOf('R') }
  const work = new Float64Array(skeleton.poseSize)
  /** What the solve is held to: its own start, so the arm moves only as far as the places it goes to do (held to the clip's angles it slid to another answer as a punch began). */
  const held = new Float64Array(skeleton.poseSize)
  const at = new Float64Array(18)
  const targets = new Float64Array(18)
  const weights = Float64Array.of(VIEW_GUARD.elbowWeight, 1, 1, 0, 0, 0)
  const forward = new THREE.Vector3()
  /** The frame's view in the solver's frame: the eyes, then the look's left, up and ahead. */
  const frame = new Float64Array(12)
  /** The target at `o`, a place of `VIEW_GUARD` before the eyes: `x` to the body's left of the look, `y` over it, `z` along it. */
  const place = (o: number, { side, down, ahead }: { readonly side: number; readonly down: number; readonly ahead: number }, across: number, far: number): void => {
    const x = side * across, y = -down * far, z = ahead * far
    for (let k = 0; k < 3; k++) targets[o + k] = frame[k]! + x * frame[3 + k]! + y * frame[6 + k]! + z * frame[9 + k]!
  }
  const setBasis = (ahead: THREE_NS.Vector3, upward: THREE_NS.Vector3): void => {
    frame[3] = upward.y * ahead.z - upward.z * ahead.y
    frame[4] = upward.z * ahead.x - upward.x * ahead.z
    frame[5] = upward.x * ahead.y - upward.y * ahead.x
    frame[6] = upward.x
    frame[7] = upward.y
    frame[8] = upward.z
    frame[9] = ahead.x
    frame[10] = ahead.y
    frame[11] = ahead.z
  }
  const scale = skeleton.measures.stature / pure.LOW_GUARD_STATURE
  const guarded = pure.createPosedSkeleton(skeleton)
  let ruled: pure.PosedSkeleton | null = null
  let holding = false
  /** The soonest blow braced for since the last `lay` (Infinity: none). */
  let coming = Infinity
  const braced: { hand: 'both'; contactIn: number } = { hand: 'both', contactIn: 0 }

  /** Takes the arm of `pose` `w` of the way to its wide places before the eyes (`frame`: the sines and cosines of the look in the solver's frame, set by the caller; the eyes are filled here). */
  const solve = (arm: ReturnType<typeof armOf>, pose: Float64Array, far: number, w: number, look?: () => void, viewOff?: THREE_NS.Vector3): void => {
    const { solver, sign, last } = arm
    const { slots } = solver
    work.set(pose)
    for (let i = 0; i < slots.length; i++) work[slots[i]!] = arm.warm ? last[i]! : (SEED[i] ?? work[slots[i]!]!)
    solver.pointsOf(work, at)
    look?.()
    const ex = (at[12]! + at[15]!) / 2, ey = (at[13]! + at[16]!) / 2, ez = (at[14]! + at[17]!) / 2
    targets[0] = at[9]! + sign * VIEW_GUARD.elbow.side * scale
    targets[1] = at[10]! - VIEW_GUARD.elbow.down * scale
    targets[2] = at[11]! + VIEW_GUARD.elbow.ahead * scale
    frame[0] = ex + (viewOff?.x ?? 0)
    frame[1] = ey + (viewOff?.y ?? 0)
    frame[2] = ez + (viewOff?.z ?? 0)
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
  /** The distance over which the reach of the view's places grows looking down (`VIEW_GUARD.lookingDown`). */
  const farOf = (pitch: number): number => scale * (1 + VIEW_GUARD.lookingDown.further * smoothstep(Math.min(1, Math.max(0, -pitch / VIEW_GUARD.lookingDown.by))))

  const eyes = [skeleton.index.get('eyeL')!, skeleton.index.get('eyeR')!] as const
  const chest = skeleton.index.get('thoracic')!
  const seen = pure.createPosedSkeleton(skeleton)
  /** The turn from the drawn frame into the solver's (the chest's: a body down is placed on the floor after its pose), and back. */
  const toSolver = new THREE.Quaternion()
  const toDrawn = new THREE.Quaternion()
  const turn = new THREE.Quaternion()
  const point = new THREE.Vector3()
  const up = new THREE.Vector3()
  const nearnessOf = (arm: ReturnType<typeof armOf>, drawn: pure.PosedSkeleton): number => {
    const [a, b] = eyes
    const p = drawn.position
    let least = Infinity
    for (let k = 0; k < arm.probes.length; k++) {
      const o = arm.probes[k]! * 3
      least = Math.min(least, Math.hypot(p[o]! - (p[a * 3]! + p[b * 3]!) / 2, p[o + 1]! - (p[a * 3 + 1]! + p[b * 3 + 1]!) / 2, p[o + 2]! - (p[a * 3 + 2]! + p[b * 3 + 2]!) / 2))
    }
    const [low, high] = VIEW_CLEAR.floor
    const raised = smoothstep(Math.min(1, Math.max(0, (p[arm.wrist * 3 + 1]! - low) / (high - low))))
    return raised * smoothstep(Math.min(1, Math.max(0, (VIEW_CLEAR.far - least) / (VIEW_CLEAR.far - VIEW_CLEAR.near))))
  }
  /** Writes into `seen` joint `j` of `from` (the solver's) carried into the drawn frame by the chest. */
  const carry = (from: pure.PosedSkeleton, drawn: pure.PosedSkeleton, j: number): void => {
    const c = chest * 3
    for (const [out, read] of [[seen.position, from.position], [seen.end, from.end]] as const) {
      point.set(read[j * 3]! - from.position[c]!, read[j * 3 + 1]! - from.position[c + 1]!, read[j * 3 + 2]! - from.position[c + 2]!).applyQuaternion(toDrawn)
      out[j * 3] = point.x + drawn.position[c]!
      out[j * 3 + 1] = point.y + drawn.position[c + 1]!
      out[j * 3 + 2] = point.z + drawn.position[c + 2]!
    }
    turn.fromArray(from.orientation, j * 4).premultiply(toDrawn).toArray(seen.orientation, j * 4)
  }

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

  const release = (): void => {
    for (const side of SIDES) clears[side].off = 0
  }
  const clearWork = new Float64Array(skeleton.poseSize)

  return {
    reset,
    release,
    keepOff(pose, drawn, camera, bodyYaw, dt, struck) {
      let any = false
      for (const side of SIDES) {
        const arm = clears[side]
        const wanted = struck ? nearnessOf(arm, drawn) : 0
        const was = arm.off
        arm.off += (wanted - arm.off) * (dt > 0 ? 1 - Math.exp(-dt / (wanted > arm.off ? VIEW_CLEAR.in : VIEW_CLEAR.out)) : 1)
        if (arm.off <= LEAST) arm.off = 0
        else {
          // a solve from where this arm was last time only while it has been drawn wide
          if (was === 0) arm.warm = false
          any = true
        }
      }
      if (!any) return null
      camera.getWorldDirection(forward)
      const yaw = Math.atan2(forward.x, forward.z) - bodyYaw
      const pitch = Math.asin(Math.max(-1, Math.min(1, forward.y)))
      seen.position.set(drawn.position)
      seen.orientation.set(drawn.orientation)
      seen.end.set(drawn.end)
      seen.angles.set(drawn.angles)
      seen.clamped.set(drawn.clamped)
      for (const side of SIDES) {
        const arm = clears[side]
        if (arm.off === 0) continue
        const { solver } = arm
        clearWork.set(pose)
        solve(arm, clearWork, farOf(pitch), arm.off, () => {
          turn.fromArray(solver.posed.orientation, chest * 4)
          toDrawn.fromArray(drawn.orientation, chest * 4).multiply(turn.invert())
          toSolver.copy(toDrawn).invert()
          // the look and the world's up as the solver sees them
          point.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(toSolver)
          up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)).applyQuaternion(toSolver)
          setBasis(point, up)
        })
        pure.poseSkeleton(skeleton, clearWork, guarded, false)
        for (let k = 0; k < arm.chain.length; k++) carry(guarded, drawn, arm.chain[k]!)
        for (let i = 0; i < solver.slots.length; i++) seen.angles[solver.slots[i]!] = clearWork[solver.slots[i]!]!
      }
      return seen
    },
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
    lay(pose, camera, bodyYaw, weight, own, dt, viewOff) {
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
      const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
      // left, up and ahead of the look, in the body's frame
      frame.set([cy, 0, -sy, -sy * sp, cp, -cy * sp, sy * cp, sp, cy * cp], 3)
      const far = farOf(pitch)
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
        solve(arm, pose, far, w, undefined, viewOff)
      }
    },
  }
}
