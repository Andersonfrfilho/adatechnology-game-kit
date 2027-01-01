import { skeleton as pure } from '@adatechnology/game-characters'
import type { BodyCapabilities } from '@adatechnology/game-characters'

import { legSlotsOf } from '../avatar/mannequin-fight'
import type { FloorPlace } from '../avatar/mannequin-play-logic'
import { BODY_WAY } from './mannequin-back-hop'
import type { RoomLets } from './mannequin-back-hop'

/**
 * The grab of the play mode (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): a standing clinch of two bodies. When to grab, how it is held
 * and how it ends are the SDK's (`closeActionOf`, `createClinchMove`); this solves the posture of a pair ahead of it, a part a frame, says whether the room lets the two stand where they go, and carries the
 * pose each had into it.
 */

/** Nobody younger grabs or is grabbed. */
const GROWN = 18
/** How long the pose a body had takes to go into the clinch's, seconds. */
const CARRIED = 0.18
/** Its legs take what it stands in with this time, seconds. */
const STANDS = 0.1

/** A body of a pair: whose arms it is now, and where it stands. */
export type ClinchBody = { readonly skeleton: pure.Skeleton; readonly place: FloorPlace }

export type FighterClinch = {
  /** The clinch playing, or null. */
  readonly move: pure.ClinchMove | null
  /** Which of the two bodies it was begun with is the holder (0 or 1). */
  readonly holder: number
  /** Whether the two may grab each other now: grown, and the posture of `holder` on the other solved (`solve`). */
  ready(bodies: readonly [ClinchBody, ClinchBody], holder: number): boolean
  /** Solves the next part of that posture: called once a frame while they are against each other. */
  solve(bodies: readonly [ClinchBody, ClinchBody], holder: number): void
  /** Begins: `shown` the pose each is drawn in (its legs and hips those it stands in), `rolls` the caller's luck (four numbers from 0 to 1), `by` who grabbed (default the holder) and ends it, unless the other breaks out first (`breaks` false: only when told to). */
  begin(params: { readonly bodies: readonly [ClinchBody, ClinchBody]; readonly holder: number; readonly by?: number; readonly breaks?: boolean; readonly shown: readonly [Float64Array, Float64Array]; readonly tiredness: readonly [number, number]; readonly rolls: readonly [number, number, number, number] }): pure.ClinchMove
  /** Where body `i` (as it was begun) stands now. */
  placeOf(i: number): FloorPlace
  /** `dt` seconds on. `others`: the bodies about it but the two. */
  step(dt: number, others: readonly FloorPlace[], lets: RoomLets): readonly pure.ClinchEvent[]
  /** Lays the clinch over what each of the two would be drawn in (`poses`, in the order it was begun with). */
  lay(poses: readonly [Float64Array, Float64Array]): void
  /** Body `i` was taken by something else: the other lets go by itself. */
  lose(i: number): void
  /** Over at once: the bodies are drawn by something else from here. */
  cancel(): void
}

/** A clinch as the bench and the tests read it. */
export type ClinchRead = { readonly phase: pure.Clinch['phase']; readonly ending: pure.ClinchEnding }
export const readClinch = (move: pure.ClinchMove | null): ClinchRead | null => move && { phase: move.clinch.phase, ending: move.clinch.ending }

/** Whether its wounds leave a body both its hands to hold with. */
export const hasHands = (body: BodyCapabilities | null): boolean => body === null || (['L', 'R'] as const).every((side) => body.hands[side].canHold && body.arms[side].canRaise)

/** A body this much taller than the other holds it over its arms, whoever grabbed, metres. */
const TALLER = 0.05
/** Which of the two (0 or 1) holds the other over its arms: the taller, or the one that grabbed (`by`). */
export const overOf = (bodies: readonly [ClinchBody, ClinchBody], by: number): number => {
  const taller = bodies[0].skeleton.measures.stature - bodies[1].skeleton.measures.stature
  return Math.abs(taller) < TALLER ? by : taller > 0 ? 0 : 1
}

/** The postures solved, by the holder and the one held: a pair of the area grabs more than once. */
const solved = new WeakMap<pure.Skeleton, WeakMap<pure.Skeleton, pure.ClinchPose>>()
const poseFor = (holder: pure.Skeleton, held: pure.Skeleton): pure.ClinchPose => {
  let by = solved.get(holder)
  if (!by) solved.set(holder, (by = new WeakMap()))
  let pose = by.get(held)
  if (!pose) by.set(held, (pose = pure.createClinchPose([{ skeleton: holder, stand: pure.createPose(holder) }, { skeleton: held, stand: pure.createPose(held) }])))
  return pose
}

/** The posture of `holder` on the other, or null: one of them is not grown. */
const postureOf = (bodies: readonly [ClinchBody, ClinchBody], holder: number): pure.ClinchPose | null => {
  const [a, b] = [bodies[holder]!.skeleton, bodies[1 - holder]!.skeleton]
  return a.measures.age < GROWN || b.measures.age < GROWN ? null : poseFor(a, b)
}

export const createFighterClinch = (): FighterClinch => {
  let move: pure.ClinchMove | null = null
  let holder = 0
  let out: [Float64Array, Float64Array] | null = null
  /** The pose each had as it began, and then what it had over the clinch's own first pose (but for the legs: their feet stay where they are); how long ago it began. */
  let from: [Float64Array, Float64Array] | null = null
  let read = false
  /** The legs each stands on, as they follow what it would stand on without the clinch: a guard that comes up with it changes them in a frame or two. */
  let stands: [Float64Array, Float64Array] | null = null
  let legs: readonly [Uint8Array, Uint8Array] | null = null
  let laidAt = 0
  let since = 0
  const roleOf = (i: number): pure.ClinchRole => (i === holder ? 0 : 1)
  return {
    get move() {
      return move
    },
    get holder() {
      return holder
    },
    ready: (bodies, by) => postureOf(bodies, by)?.ready ?? false,
    solve: (bodies, by) => void postureOf(bodies, by)?.work(),
    begin({ bodies, holder: by, by: grabs = by, breaks = true, shown, tiredness, rolls }) {
      holder = by
      const [a, b] = [bodies[by]!, bodies[1 - by]!]
      const fighter = (i: number): pure.ClinchFighter => ({ tiredness: tiredness[i]!, strength: pure.clinchStrengthOf(bodies[i]!.skeleton.measures) })
      const { seconds, ending } = pure.clinchPlanOf({ holder: fighter(grabs), held: fighter(1 - grabs), rolls: [rolls[0], rolls[1]] })
      const isBroken = ending === 'broken' && breaks
      move = pure.createClinchMove({
        bodies: [{ skeleton: a.skeleton, stand: shown[by]!, place: a.place }, { skeleton: b.skeleton, stand: shown[1 - by]!, place: b.place }],
        plan: { seconds, ending: ending === 'broken' && !breaks ? 'shove' : ending, by: roleOf(isBroken ? 1 - grabs : grabs) },
        pose: poseFor(a.skeleton, b.skeleton),
        // one gives ground and the pair turns, always enough to be seen
        drift: [rolls[2], rolls[3]].map((roll) => (roll < 0.5 ? -1 : 1) * (0.6 + 0.4 * ((roll * 2) % 1))) as [number, number],
      })
      out = [pure.createPose(a.skeleton), pure.createPose(b.skeleton)]
      from = [Float64Array.from(shown[by]!), Float64Array.from(shown[1 - by]!)]
      stands = [Float64Array.from(from[0]), Float64Array.from(from[1])]
      legs = [legSlotsOf(a.skeleton), legSlotsOf(b.skeleton)]
      read = false
      laidAt = 0
      since = 0
      return move
    },
    placeOf: (i) => ({ ...move!.places[roleOf(i)] }),
    step(dt, others, lets) {
      if (!move) return []
      since += dt
      const stood = move.places.map(({ x, z }) => [x, z] as const)
      const free = (places: readonly pure.ClinchPlace[]): boolean =>
        places.every((place, role) => {
          const at = stood[role]!
          return lets(at, [place.x, place.z]) && others.every((body) => {
            const near = Math.hypot(body.x - place.x, body.z - place.z)
            return near >= BODY_WAY || near >= Math.hypot(body.x - at[0], body.z - at[1])
          })
        })
      return move.step(dt, free)
    },
    lay(poses) {
      if (!move || !out || !from || !stands) return
      const both = [poses[holder]!, poses[1 - holder]!] as const
      const follow = 1 - Math.exp(-(since - laidAt) / STANDS)
      laidAt = since
      both.forEach((pose, role) => {
        const stand = stands![role]!
        for (let k = 0; k < pose.length; k++) stand[k] = legs![role]![k] || k < 3 ? stand[k]! + (pose[k]! - stand[k]!) * follow : pose[k]!
      })
      move.lay(stands, out)
      if (!read) {
        read = true
        from.forEach((pose, role) => pose.forEach((value, k) => (pose[k] = legs![role]![k] || k < 3 ? 0 : value - out![role]![k]!)))
      }
      const u = Math.min(1, since / CARRIED)
      const left = 1 - u * u * (3 - 2 * u)
      for (const [role, pose] of both.entries()) for (let k = 0; k < pose.length; k++) pose[k] = out[role]![k]! + from[role]![k]! * left
    },
    lose: (i) => move?.lose(roleOf(i)),
    cancel() {
      move = null
    },
  }
}
