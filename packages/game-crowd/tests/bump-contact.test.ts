import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { STREET_KINDS, WALKERS } from '../src'
import type { Pedestrian } from '../src'
import { place, walk } from './street-walk'
import type { Walked } from './street-walk'

/**
 * Two walkers passing shoulder to shoulder (owner, 2026-12-20: "ombro com ombro com deslocamento lateral, os corpos nunca se interpenetram"): the trajectories go side by side 0.3 to 0.45 m between
 * the centres, the contact is at the surface of the shoulder, and the reaction (the chest's turn, the arms, the steps) separates them. Measured on capsules of the trunk, shoulders and arms of each
 * kind's own body (below): a gap under 0 between a capsule of one and one of the other is an interpenetration.
 */
/** The body of each kind of the street (the drawing's by id): the capsules' shoulder line is sized from its own breadth. */
const BODIES: Readonly<Record<string, pure.Skeleton>> = Object.fromEntries(
  (
    [
      ['average_m', { stature: 1.76, sex: 'male', age: 30, build: 1 }],
      ['average_f', { stature: 1.64, sex: 'female', age: 30, build: 1 }],
      ['full_m', { stature: 1.8, sex: 'male', age: 40, build: 1.35 }],
      ['thin_f', { stature: 1.68, sex: 'female', age: 25, build: 0.8 }],
    ] as const
  ).map(([id, input]) => [id, pure.buildSkeleton(pure.bodyMeasuresOf({ ...input, muscularity: 'medium' }))]),
)
/**
 * The arms of a broad body hang away from the trunk in the rest pose (the full man's elbow is 12 cm further out than his shoulder); walking, they hang as the average man's do, about 6 degrees off the
 * vertical. `hung` is the `shoulder.abduction` that puts each body's arms there, found once by posing it (the layers of the reactions are added over it, as the street adds them over the walk).
 */
const hungOf = (skeleton: pure.Skeleton): number => {
  let best = 0
  let least = Infinity
  for (let a = -40; a <= 40; a += 0.5) {
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pure.ground.declaredPose(skeleton, { 'shoulderL.abduction': a }), posed)
    const p = (id: string, k: number): number => posed.position[skeleton.index.get(id)! * 3 + k]!
    const out = (Math.atan2(p('elbowL', 0) - p('shoulderL', 0), p('shoulderL', 1) - p('elbowL', 1)) * 180) / Math.PI
    if (Math.abs(out - 6) < least) {
      least = Math.abs(out - 6)
      best = a
    }
  }
  return best
}

const HUNG = new Map(Object.entries(BODIES).map(([id, skeleton]) => [id, hungOf(skeleton)] as const))

type V3 = readonly [number, number, number]
/** A capsule: the segment from `a` to `b` swollen by `r` metres. */
type Capsule = { readonly name: string; readonly a: V3; readonly b: V3; readonly r: number }

/**
 * The capsules of the trunk, the shoulders and the arms (radii CHOSEN, a little over the bone and the muscle: the chest 12 cm (half its depth), the shoulder line 4 cm past the joints (the tip of the shoulder at the flow's body radius of its kind: 0.22 to 0.27 m, `STREET_KINDS`), the upper arm
 * 5 cm, the forearm 4 cm, the hand 4 cm): the body surface the contact is read on. `torso` runs from the lumbar to the neck, `shoulders` joins the two shoulder joints.
 */
const CAPSULES: readonly (readonly [string, string, string, number])[] = [
  ['torso', 'lumbar', 'neck', 0.12],
  ['shoulders', 'shoulderL', 'shoulderR', -1],
  ['upperArmL', 'shoulderL', 'elbowL', 0.05],
  ['upperArmR', 'shoulderR', 'elbowR', 0.05],
  ['forearmL', 'elbowL', 'wristL', 0.04],
  ['forearmR', 'elbowR', 'wristR', 0.04],
  ['handL', 'wristL', 'middleMCPL', 0.04],
  ['handR', 'wristR', 'middleMCPR', 0.04],
]

/** The capsules of the body posed with `angles` over the rest pose, standing at (x, z) facing `yaw`. */
const capsulesOf = (kind: Pedestrian['kind'], angles: Readonly<Record<string, number>>, x: number, z: number, yaw: number): Capsule[] => {
  const MAN = BODIES[kind.id]!
  const posed = pure.createPosedSkeleton(MAN)
  const hung = HUNG.get(kind.id)!
  const both = angles['shoulder.abduction'] ?? 0
  const on = { ...angles, 'shoulderL.abduction': (angles['shoulderL.abduction'] ?? both) + hung, 'shoulderR.abduction': (angles['shoulderR.abduction'] ?? both) + hung }
  pure.poseSkeleton(MAN, pure.ground.declaredPose(MAN, on), posed)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const at = (id: string): V3 => {
    const i = MAN.index.get(id)!
    const p = posed.position
    return [p[i * 3]! * c + p[i * 3 + 2]! * s + x, p[i * 3 + 1]!, -p[i * 3]! * s + p[i * 3 + 2]! * c + z]
  }
  // the shoulder line is swollen to the kind's radius from the half span of its joints (the flow's body radius is the tip of the shoulder)
  const half = Math.hypot(...sub(at('shoulderL'), at('shoulderR'))) / 2
  return CAPSULES.map(([name, a, b, r]) => ({ name, a: at(a), b: at(b), r: r < 0 ? Math.max(0.02, kind.radius - half) : r }))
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
  if (agent.after?.gesture) Object.assign(angles, pure.afterGestureAt(agent.after.gesture, agent.after.side, agent.after.t, agent.after.seconds, undefined, Math.hypot(other.x - agent.x, other.z - agent.z) - agent.kind.radius - other.kind.radius))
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

/** A street of two bodies of the kinds `ka` (id 0, walks to +x) and `kb` (id 1, to -x): the first seed that draws them so. */
const stage = async (ka: string, kb: string, speed: number, offset: number): Promise<Walked> => {
  const kinds = [ka, kb].filter((id, i, all) => all.indexOf(id) === i).map((id) => ({ ...STREET_KINDS.find((k) => k.id === id)!, share: 1 }))
  let walked: Walked | null = null
  for (let seed = 1; seed < 200 && !walked; seed++) {
    const tried = await walk({ seed, count: 2, street: { length: 14, width: 6 }, kinds, behaviour: { ...WALKERS, anticipates: false } })
    if (tried.flow.agents[0]!.kind.id === ka && tried.flow.agents[1]!.kind.id === kb) walked = tried
    else tried.release()
  }
  if (!walked) throw new Error(`no seed draws ${ka} and ${kb}`)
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
  const pairs = [['average_m', 'average_m'], ['full_m', 'average_m'], ['thin_f', 'average_m'], ['full_m', 'full_m']] as const
  it.each(
    pairs.flatMap(([ka, kb]) =>
      [['light', 1.4, 0.36], ['light, closer', 1.4, 0.3], ['medium', 2.8, 0.36], ['medium, closer', 2.8, 0.3]].flatMap(([name, speed, offset]) =>
        gestures.map((gesture) => [`${ka} x ${kb}, ${name}${gesture ? `, ${gesture}` : ''}`, ka, kb, speed as number, offset as number, gesture] as const),
      ),
    ),
  )('never put a body inside the other (%s)', { timeout: 60000 }, async (_, ka, kb, speed, offset, gesture) => {
    const walked = await stage(ka, kb, speed, offset)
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
      // a body that falls plays the fall's own clips (lying, not these capsules: `falls.ts` and its tests answer for it)
      if (pa.state === 'fall' || pb.state === 'fall') continue
      const a = showOf(pa, pb)
      const b = showOf(pb, pa)
      const g = gapOf(capsulesOf(pa.kind, a.angles, ...a.place), capsulesOf(pb.kind, b.angles, ...b.place))
      if (g.gap < least.gap) least = g
    }
    expect(bumped).toBe(true)
    // the trunk, shoulders and arms of the two never go inside each other: the gap between the capsules stays over 0 (`least.pair` names the pair that did)
    expect(least.gap, least.pair).toBeGreaterThanOrEqual(-0.005)
  })
})
