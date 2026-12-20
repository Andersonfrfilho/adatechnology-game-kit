import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { STREET_KINDS, WALKERS } from '../src'
import type { Pedestrian } from '../src'
import { place, walk } from './street-walk'
import type { Walked } from './street-walk'

/**
 * Two walkers passing shoulder to shoulder (owner, 2026-12-20: "ombro com ombro com deslocamento lateral, os corpos nunca se interpenetram"): the trajectories go side by side 0.3 to 0.45 m between
 * the centres, the contact is at the surface of the shoulder, and the reaction (the chest's turn, the arms, the steps) separates them. Measured on the bodies' own volume (`ground.groundOf`: the
 * ellipsoids of the trunk, neck, head and arms): a point of the surface of one inside an ellipsoid of the other is an interpenetration.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))

type V3 = readonly [number, number, number]
/** A capsule: the segment from `a` to `b` swollen by `r` metres. */
type Capsule = { readonly name: string; readonly a: V3; readonly b: V3; readonly r: number }

/**
 * The capsules of the trunk, the shoulders and the arms (radii CHOSEN, a little over the bone and the muscle: the chest 12 cm (half its depth), the shoulder line 4 cm past the joints (the tip of the shoulder at 22 cm from the middle, the flow's body radius), the upper arm
 * 5 cm, the forearm 4 cm, the hand 4 cm): the body surface the contact is read on. `torso` runs from the lumbar to the neck, `shoulders` joins the two shoulder joints.
 */
const CAPSULES: readonly (readonly [string, string, string, number])[] = [
  ['torso', 'lumbar', 'neck', 0.12],
  ['shoulders', 'shoulderL', 'shoulderR', 0.04],
  ['upperArmL', 'shoulderL', 'elbowL', 0.05],
  ['upperArmR', 'shoulderR', 'elbowR', 0.05],
  ['forearmL', 'elbowL', 'wristL', 0.04],
  ['forearmR', 'elbowR', 'wristR', 0.04],
  ['handL', 'wristL', 'middleMCPL', 0.04],
  ['handR', 'wristR', 'middleMCPR', 0.04],
]

/** The capsules of the body posed with `angles` over the rest pose, standing at (x, z) facing `yaw`. */
const capsulesOf = (angles: Readonly<Record<string, number>>, x: number, z: number, yaw: number): Capsule[] => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.ground.declaredPose(MAN, angles), posed)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const at = (id: string): V3 => {
    const i = MAN.index.get(id)!
    const p = posed.position
    return [p[i * 3]! * c + p[i * 3 + 2]! * s + x, p[i * 3 + 1]!, -p[i * 3]! * s + p[i * 3 + 2]! * c + z]
  }
  return CAPSULES.map(([name, a, b, r]) => ({ name, a: at(a), b: at(b), r }))
}

const sub = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const dot = (p: V3, q: V3): number => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]

/** The distance between the segments p1-q1 and p2-q2 (Ericson, Real-Time Collision Detection 5.1.9). */
const segmentDistance = (p1: V3, q1: V3, p2: V3, q2: V3): number => {
  const d1 = sub(q1, p1)
  const d2 = sub(q2, p2)
  const r = sub(p1, p2)
  const a = dot(d1, d1)
  const e = dot(d2, d2)
  const f = dot(d2, r)
  let s = 0
  let t = 0
  const clamp = (v: number): number => Math.max(0, Math.min(1, v))
  if (a <= 1e-12 && e <= 1e-12) return Math.hypot(...r)
  if (a <= 1e-12) t = clamp(f / e)
  else {
    const c = dot(d1, r)
    if (e <= 1e-12) s = clamp(-c / a)
    else {
      const b = dot(d1, d2)
      const denom = a * e - b * b
      s = denom > 1e-12 ? clamp((b * f - c * e) / denom) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = clamp(-c / a)
      } else if (t > 1) {
        t = 1
        s = clamp((b - c) / a)
      }
    }
  }
  const c1: V3 = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s]
  const c2: V3 = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t]
  return Math.hypot(...sub(c1, c2))
}

/** The least gap (metres, under 0 is an interpenetration) between a capsule of `a` and one of `b`, and the pair. */
const gapOf = (a: Capsule[], b: Capsule[]): { gap: number; pair: string } => {
  let gap = Infinity
  let pair = ''
  for (const ca of a) {
    for (const cb of b) {
      const g = segmentDistance(ca.a, ca.b, cb.a, cb.b) - ca.r - cb.r
      if (g < gap) {
        gap = g
        pair = `${ca.name}/${cb.name}`
      }
    }
  }
  return { gap, pair }
}

/** The angles an agent's body shows now: the jolt's layer (`twist`) or the stumble's (`stagger`), the place its steps carry it to. */
const showOf = (agent: Pedestrian, other: Pedestrian): { angles: Record<string, number>; place: [number, number, number] } => {
  const place: [number, number, number] = [agent.x, agent.z, agent.yaw]
  const angles: Record<string, number> = {}
  // what it does after the bump, over the reaction (the gesture folds its arm in when the other is near)
  if (agent.after?.gesture) Object.assign(angles, pure.afterGestureAt(agent.after.gesture, agent.after.side, agent.after.t, agent.after.seconds, undefined, Math.hypot(other.x - agent.x, other.z - agent.z)))
  const reaction = agent.reaction
  if (!reaction?.stagger) return { angles, place }
  const plan = reaction.stagger
  if (plan.twist) {
    const w = pure.bumpTwistWeightAt(plan.twist, agent.held)
    const late = pure.bumpLateWeightAt(plan.twist, agent.held)
    for (const [name, value] of Object.entries(plan.twist.angles)) angles[name] = (angles[name] ?? 0) + value * w
    for (const [name, value] of Object.entries(plan.twist.late)) angles[name] = (angles[name] ?? 0) + value * late
  } else if (plan.recovery) {
    const recovery = pure.bumpRecoveryOf(plan.recovery, reaction.request.direction, reaction.outcome)
    const w = pure.shoveLayerWeightAt(recovery, agent.held)
    for (const [name, value] of Object.entries({ ...recovery.arms, ...recovery.trunk })) angles[name] = (angles[name] ?? 0) + value * w
    const frame = pure.steppingFrameAt(pure.shoveSectorPlanOf(pure.shoveSectorOf(reaction.request.direction), recovery.count), Math.min(agent.held, recovery.end))
    const c = Math.cos(agent.yaw)
    const s = Math.sin(agent.yaw)
    place[0] += frame.x * c + frame.z * s
    place[1] += -frame.x * s + frame.z * c
    place[2] += frame.yaw
  }
  return { angles, place }
}

const stage = async (speed: number, offset: number): Promise<Walked> => {
  const walked = await walk({ seed: 1, count: 2, street: { length: 14, width: 6 }, kinds: [STREET_KINDS[0]!], behaviour: { ...WALKERS, anticipates: false } })
  place(walked, [[0, -3, offset / 2], [1, 3, -offset / 2]])
  const [a, b] = walked.flow.agents
  const set = (one: Pedestrian, gx: number, v: number): void => {
    const yaw = gx > one.x ? Math.PI / 2 : -Math.PI / 2
    Object.assign(one, { goal: [gx, one.z], yaw, cruise: v, vx: Math.sin(yaw) * v, vz: 0 })
  }
  set(a!, 6, speed)
  set(b!, -6, 1.3)
  return walked
}

describe('two walkers passing shoulder to shoulder', () => {
  // the passes, alone and with a gesture of what comes after played from the contact on (the worst time: the bodies are at their nearest)
  const gestures = [null, 'glance', 'apologise', 'complain'] as const
  it.each(
    [['light', 1.4, 0.36], ['light, closer', 1.4, 0.3], ['medium', 2.8, 0.36], ['medium, closer', 2.8, 0.3]].flatMap(([name, speed, offset]) =>
      gestures.map((gesture) => [`${name}${gesture ? `, ${gesture}` : ''}`, speed as number, offset as number, gesture] as const),
    ),
  )('never put a body inside the other (%s)', { timeout: 60000 }, async (_, speed, offset, gesture) => {
    const walked = await stage(speed, offset)
    const { flow } = walked
    let bumped = false
    let least = { gap: Infinity, pair: '' }
    for (let t = 0; t < 7; t += 1 / 60) {
      if (walked.frame(1 / 60).length > 0 && !bumped) {
        bumped = true
        if (gesture) {
          for (const agent of flow.agents) {
            const other = flow.agents.find((x) => x !== agent)!
            const side = (other.x - agent.x) * Math.cos(agent.yaw) - (other.z - agent.z) * Math.sin(agent.yaw) >= 0 ? 1 : -1
            agent.after = { kind: gesture === 'apologise' ? 'apologise' : 'complain-walk', gesture, seconds: 2.2, side, t: 0 }
          }
        }
      }
      const [pa, pb] = flow.agents as [Pedestrian, Pedestrian]
      const a = showOf(pa, pb)
      const b = showOf(pb, pa)
      const g = gapOf(capsulesOf(a.angles, ...a.place), capsulesOf(b.angles, ...b.place))
      if (g.gap < least.gap) least = g
    }
    expect(bumped).toBe(true)
    // the trunk, shoulders and arms of the two never go inside each other: the gap between the capsules stays over 0 (`least.pair` names the pair that did)
    expect(least.gap, least.pair).toBeGreaterThanOrEqual(-0.005)
  })
})
