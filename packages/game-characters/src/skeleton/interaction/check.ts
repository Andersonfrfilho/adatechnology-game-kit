import { samplePose } from '../demo-sequences'
import { SUPPORT_STRIDE, createPose, createPosedSkeleton, poseSkeleton } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'
import type { BodyInteraction, FootStep } from './contract'
import { ARM_SAMPLES, armTrunkDepths, armTrunkSamples, depthIn, shellPoints } from './shell'
import { HAND_POINTS, contactTargets, handPoint, placeToWorld, stageInteraction, strikeLeadOf, weightOf, worldToPlace } from './stage'
import type { StagedInteraction } from './stage'
import { createReachSolver } from './reach'

/**
 * The check of an interaction between bodies (owner, 2026-12-15: the interaction tests are among the most important things, and they run on the whole grid of bodies): ONE
 * entry point, `checkInteraction`, takes any declared interaction and any set of bodies, stages it for every ordered pair (so every body plays every role against every
 * body, itself included) and reads every sampled frame:
 * - contact: each contact's hand is on its target, recomputed from the partner's posed body of that frame, from `hold` to `release`; and off it before `reach` and after `end`;
 * - penetration: no joint of one body (hands and fingers included), with the skin's radius around it, and no point of its torso, neck or head surface, inside the other body
 *   (torso, neck, head, arms);
 * - self: no point of an arm (upper arm, forearm, hand, with its skin's radius) deeper into its OWN trunk than the same point rests in the standing reference pose (the declared soft tissue
 *   the resting arm presses into, `armRestPress`), by more than the penetration tolerance, at any frame;
 * - feet: both feet on the floor and not sliding (each ankle stays where it stood at the start), and the centre of mass over the support polygon (`balance: 'standing'`);
 * - range: no joint angle had to be clamped to its cited range;
 * - motion: both bodies move (the interaction is animated on both sides, CLAUDE.md §18);
 * - timing: the declared phases and contact windows lie in order inside the duration, and the staged animations last the declared duration.
 * Each failure names the interaction, the pair, the roles, the frame and the joint. Nothing here is written per interaction: a new one is checked by declaring it.
 */
export type CheckBody = {
  readonly id: string
  readonly skeleton: Skeleton
  /** What kind of character the body is; the interactions it accepts are `INTERACTIONS_ACCEPTED[kind]`. */
  readonly kind?: BodyKind
}

/**
 * The kinds of character and the interactions each accepts (a zombie does not shake hands): `'social'` accepts every social interaction, a list only those, `[]` none.
 * The check stages the accepted pairs and verifies that a refused pair is refused by `refusalOf` before any staging.
 */
export type BodyKind = 'person' | 'mannequin' | 'undead'
export const INTERACTIONS_ACCEPTED: Readonly<Record<BodyKind, 'social' | 'any' | readonly string[]>> = { person: 'any', mannequin: 'any', undead: [] }

/** Why these bodies cannot play this interaction (a kind that does not accept it), or null. */
export const refusalOf = (interaction: BodyInteraction, kinds: readonly BodyKind[]): string | null => {
  for (const kind of kinds) {
    const accepted = INTERACTIONS_ACCEPTED[kind]
    const ok = accepted === 'any' || (accepted === 'social' ? interaction.kind === 'social' : accepted.includes(interaction.id))
    if (!ok) return `${kind} does not take part in ${interaction.id}`
  }
  return null
}

export type CheckName = 'contact' | 'apart' | 'guard' | 'miss' | 'penetration' | 'self' | 'foot' | 'slide' | 'step' | 'balance' | 'range' | 'motion' | 'timing'
export type InteractionFailure = {
  readonly interaction: string
  readonly pair: string
  readonly check: CheckName
  /** Seconds into the interaction (NaN for a check of the whole interaction). */
  readonly t: number
  /** The body that failed (its id and role) and the joint or point. */
  readonly body: string
  readonly joint: string
  /** What was measured and the limit, metres (or degrees, or counts). */
  readonly value: number
  readonly limit: number
}
export type InteractionReport = {
  readonly interaction: string
  readonly pairs: number
  readonly frames: number
  readonly refused: number
  readonly failures: readonly InteractionFailure[]
}

/**
 * The tolerances, metres (the range in degrees: the key values are rounded to 1e-4 degrees, an angle at its limit may read past it by that): a contact's palm (a strike's
 * knuckles) within 2 cm of its target; a skin 1 cm inside the partner; a sole 1 cm off the floor; an ankle 3 cm from where it stood (or from where its declared step puts it);
 * the centre of mass 1 cm outside the support; a blocked fist's skin never on the partner's head.
 */
export const CHECK_TOLERANCE = { range: 0.01, contact: 0.02, apart: 0.05, penetration: 0.01, foot: 0.01, slide: 0.03, balance: 0.01, motion: 0.05, guard: 0 } as const
/** Frames a second the check reads: not a multiple of the staging's rate, so most frames fall between two solved samples, where the keys interpolate. */
export const CHECK_RATE = 24

const R = new Float64Array(6)
/** The joints of a fist (its wrist and every finger joint, the thumb's too) by side: a dodged strike keeps all of them off the head, a blocked one too. */
const FIST_JOINTS = ['wrist', 'thumbCMC', 'thumbMCP', 'thumbIP', ...['index', 'middle', 'ring', 'little'].flatMap((f) => [`${f}MCP`, `${f}PIP`, `${f}DIP`])]
const HEAD_ONLY = { head: true } as const
const TARGET = new Float64Array(HAND_POINTS * 3)

/** The skin radius at each joint for the penetration check: the limbs' sections; the spine joints are inside the torso surface the check samples on its own (0). */
const jointRadii = (skeleton: Skeleton): Float64Array => {
  const s = skeleton.measures.sections
  const out = new Float64Array(skeleton.count)
  const half = (c: { readonly breadth: number; readonly depth: number }): number => Math.min(c.breadth, c.depth) / 2
  skeleton.defs.forEach((def, i) => {
    const base = def.base
    out[i] =
      base === 'shoulder' ? 0
      : base === 'elbow' ? half(s.upperArm.distal)
      : base === 'forearm' ? half(s.forearm.mid)
      : base === 'wrist' ? s.hand.thickness / 2
      : /MCP|PIP|DIP|CMC|IP$/.test(base) ? s.hand.fingerBreadth / 2
      : 0
  })
  return out
}

/** The centre of mass of a posed body into `out` (x, y, z): the segment masses of the measures at their cited fractions along the segments. */
export function centreOfMass(skeleton: Skeleton, posed: PosedSkeleton, out: Float64Array): void {
  const m = skeleton.measures.segments
  const { position, end } = posed
  let x = 0, y = 0, z = 0, total = 0
  const ix = (id: string): number => skeleton.index.get(id)!
  const add = (mass: number, fraction: number, from: Float64Array, a: number, to: Float64Array, b: number): void => {
    x += mass * (from[a * 3]! + fraction * (to[b * 3]! - from[a * 3]!))
    y += mass * (from[a * 3 + 1]! + fraction * (to[b * 3 + 1]! - from[a * 3 + 1]!))
    z += mass * (from[a * 3 + 2]! + fraction * (to[b * 3 + 2]! - from[a * 3 + 2]!))
    total += mass
  }
  add(m.head.mass, m.head.comFraction, end, ix('head'), position, ix('neck'))
  add(m.trunk.mass, m.trunk.comFraction, position, ix('neck'), position, ix('pelvis'))
  for (const s of ['L', 'R'] as const) {
    add(m.upperArm.mass, m.upperArm.comFraction, position, ix(`shoulder${s}`), position, ix(`elbow${s}`))
    add(m.forearm.mass, m.forearm.comFraction, position, ix(`elbow${s}`), position, ix(`wrist${s}`))
    add(m.hand.mass, m.hand.comFraction, position, ix(`wrist${s}`), end, ix(`middleDIP${s}`))
    add(m.thigh.mass, m.thigh.comFraction, position, ix(`hip${s}`), position, ix(`knee${s}`))
    add(m.shank.mass, m.shank.comFraction, position, ix(`knee${s}`), position, ix(`ankle${s}`))
    add(m.foot.mass, m.foot.comFraction, position, ix(`ankle${s}`), end, ix(`toes${s}`))
  }
  out[0] = x / total
  out[1] = y / total
  out[2] = z / total
}

/** The posed sole: per ring 8 points on its ellipse, with the side of the foot; `visit(x, y, z, left)`. */
const solePoints = (skeleton: Skeleton, posed: PosedSkeleton, visit: (x: number, y: number, z: number, left: boolean) => void): void => {
  const { support } = skeleton
  const { orientation, position } = posed
  for (let r = 0; r < support.length; r += SUPPORT_STRIDE) {
    const j = support[r]!
    const left = skeleton.defs[j]!.side === 'L'
    const qx = orientation[j * 4]!, qy = orientation[j * 4 + 1]!, qz = orientation[j * 4 + 2]!, qw = orientation[j * 4 + 3]!
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 2 * Math.PI
      const c = Math.cos(a), s = Math.sin(a)
      const lx = support[r + 1]! + c * support[r + 4]! + s * support[r + 7]!
      const ly = support[r + 2]! + c * support[r + 5]! + s * support[r + 8]!
      const lz = support[r + 3]! + c * support[r + 6]! + s * support[r + 9]!
      const tx = 2 * (qy * lz - qz * ly), ty = 2 * (qz * lx - qx * lz), tz = 2 * (qx * ly - qy * lx)
      visit(position[j * 3]! + lx + qw * tx + qy * tz - qz * ty, position[j * 3 + 1]! + ly + qw * ty + qz * tx - qx * tz, position[j * 3 + 2]! + lz + qw * tz + qx * ty - qy * tx, left)
    }
  }
}

/** The points of the posed soles on the floor (within the foot tolerance), x and z: the support the centre of mass stands over. */
export const solePointsOf = (skeleton: Skeleton, posed: PosedSkeleton, foot?: 'left' | 'right'): [number, number][] => {
  const out: [number, number][] = []
  solePoints(skeleton, posed, (x, y, z, left) => {
    if (y <= CHECK_TOLERANCE.foot && (foot === undefined || left === (foot === 'left'))) out.push([x, z])
  })
  return out
}

/** How far the point (x, z) is outside the convex hull of `points` (x, z pairs), metres; negative inside (the distance to the nearest edge). */
export const outsideHull = (points: readonly (readonly [number, number])[], x: number, z: number): number => outsideOf(hullOf(points), x, z)

/** The convex hull of points on the floor, counter-clockwise; null for fewer than three points. Allocates. */
export const hullOf = (points: readonly (readonly [number, number])[]): readonly (readonly [number, number])[] | null => {
  if (points.length < 3) return null
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: (readonly [number, number])[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: (readonly [number, number])[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop()
    upper.push(p)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/** How far (x, z) lies outside a hull of `hullOf`, metres, negative inside; `Infinity` for no hull. */
export const outsideOf = (hull: readonly (readonly [number, number])[] | null, x: number, z: number): number => {
  if (!hull) return Infinity
  // counter-clockwise: inside is left of every edge; the signed distance is the largest of the edges' outward distances
  let worst = -Infinity
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i]!
    const b = hull[(i + 1) % hull.length]!
    const ex = b[0] - a[0], ez = b[1] - a[1]
    const length = Math.hypot(ex, ez)
    if (length === 0) continue
    worst = Math.max(worst, -((x - a[0]) * ez * -1 + (z - a[1]) * ex) / length)
  }
  return worst
}

/** Checks one staged interaction frame by frame; appends the failures (the worst of each check, body and joint over the frames) to `failures`, returns the frames read. */
export function checkStaged(staged: StagedInteraction, ids: readonly string[], failures: InteractionFailure[]): number {
  const { interaction, participants, compiled } = staged
  const count = participants.length
  const pair = ids.join(' x ')
  const roleOf = (i: number): string => `${ids[i]} (${interaction.roles[i]!.id})`
  const worst = new Map<string, InteractionFailure>()
  const fail = (check: CheckName, t: number, i: number, joint: string, value: number, limit: number): void => {
    const keyOf = `${check}|${i}|${joint}`
    const was = worst.get(keyOf)
    if (!was || value > was.value) worst.set(keyOf, { interaction: interaction.id, pair, check, t: Math.round(t * 1000) / 1000, body: roleOf(i), joint, value: Math.round(value * 10000) / 10000, limit })
  }
  // timing, once
  const ordered = (w: { reach: number; hold: number; release: number; end: number }): boolean => 0 <= w.reach && w.reach <= w.hold && w.hold <= w.release && w.release <= w.end && w.end <= interaction.duration
  interaction.contacts.forEach((contact, c) => {
    if (!ordered(contact.window)) fail('timing', NaN, 0, `contact ${c}`, 1, 0)
  })
  for (const phase of interaction.phases) if (!(0 <= phase.from && phase.from < phase.to && phase.to <= interaction.duration)) fail('timing', NaN, 0, `phase ${phase.id}`, 1, 0)
  staged.animations.forEach((animation, i) => {
    if (Math.abs(animation.duration - interaction.duration) > 1e-9) fail('timing', NaN, i, 'duration', animation.duration, interaction.duration)
  })

  // each role's declared steps and off-balance spans against its partner, and their timing
  const feet = participants.map((p, i) => interaction.roles[i]!.feet?.(p.skeleton, participants[(i + 1) % count]!.skeleton) ?? { steps: [], offBalance: [] })
  feet.forEach(({ steps, offBalance }, i) => {
    steps.forEach((step, k) => {
      if (!(0 <= step.from && step.from < step.to && step.to <= interaction.duration)) fail('timing', NaN, i, `step ${k}`, 1, 0)
    })
    offBalance.forEach(([from, to], k) => {
      if (!(0 <= from && from <= to && to <= interaction.duration)) fail('timing', NaN, i, `off balance ${k}`, 1, 0)
    })
  })
  const poses = participants.map((p) => createPose(p.skeleton))
  const posed = participants.map((p) => createPosedSkeleton(p.skeleton))
  const radii = participants.map((p) => jointRadii(p.skeleton))
  // what each arm may press into its own trunk: as deep as it rests in the standing reference pose (the soft tissue the resting arm presses into), by the same reading
  const restDepth = participants.map((p) => p.restTrunk)
  const trunkDepth = participants.map((p) => new Float64Array(armTrunkSamples(p.shell)))
  const solvers = participants.map((p) => createReachSolver(p.skeleton, [], p.points))
  const points = participants.map((p) => new Float64Array(p.points.length * 3))
  const ankles = participants.map((p) => [p.skeleton.index.get('ankleL')!, p.skeleton.index.get('ankleR')!] as const)
  const startAnkles = participants.map(() => new Float64Array(4))
  const firstPositions = participants.map((p) => new Float64Array(p.skeleton.count * 3))
  const moved = new Float64Array(count)
  const com = new Float64Array(3)
  const frames = Math.round(interaction.duration * CHECK_RATE)
  for (let f = 0; f <= frames; f++) {
    const t = (f / frames) * interaction.duration
    for (let i = 0; i < count; i++) {
      samplePose(compiled[i]!, t, poses[i]!)
      const clamped = poseSkeleton(participants[i]!.skeleton, poses[i]!, posed[i]!)
      if (clamped > 0) {
        const skeleton = participants[i]!.skeleton
        skeleton.defs.forEach((def, j) =>
          def.axes.forEach((axis, k) => {
            const slot = skeleton.slot[j]! + k
            const over = Math.abs(poses[i]![slot]! - posed[i]!.angles[slot]!)
            if (posed[i]!.clamped[slot] && over > CHECK_TOLERANCE.range) fail('range', t, i, `${def.id}.${axis.name}`, over, CHECK_TOLERANCE.range)
          }),
        )
      }
      solvers[i]!.pointsOf(poses[i]!, points[i]!)
    }
    // motion: how far any joint went from where it was at the start
    for (let i = 0; i < count; i++) {
      const position = posed[i]!.position
      if (f === 0) firstPositions[i]!.set(position)
      else for (let k = 0; k < position.length; k += 3) moved[i] = Math.max(moved[i]!, Math.hypot(position[k]! - firstPositions[i]![k]!, position[k + 1]! - firstPositions[i]![k + 1]!, position[k + 2]! - firstPositions[i]![k + 2]!))
    }
    // contacts
    for (const contact of interaction.contacts) {
      const w = weightOf(contact.window, t)
      const holding = t >= contact.window.hold && t <= contact.window.release
      if (contact.kind === 'strike') {
        const i = contact.who
        const j = contact.on
        const side = contactTargets(contact, i, t, participants, posed, TARGET, 0)!
        const k = (handPoint(side) + strikeLeadOf(contact)) * 3
        const error = Math.hypot(points[i]![k]! - TARGET[0]!, points[i]![k + 1]! - TARGET[1]!, points[i]![k + 2]! - TARGET[2]!)
        // landed or blocked: the knuckles on their point through the contact, and off it before the throw and after the way back
        if (contact.outcome !== 'miss' && holding && error > CHECK_TOLERANCE.contact) fail('contact', t, i, `${contact.with === 'palm' ? 'palm' : 'knuckles'} ${side}`, error, CHECK_TOLERANCE.contact)
        if (contact.outcome !== 'miss' && w === 0 && error < CHECK_TOLERANCE.apart) fail('apart', t, i, `${contact.with === 'palm' ? 'palm' : 'knuckles'} ${side}`, CHECK_TOLERANCE.apart - error, 0)
        // dodged: the whole fist `margin` off the head through the window; blocked: never on it
        if (contact.outcome !== 'land' && w > 0) {
          const margin = contact.outcome === 'miss' ? (contact.margin ?? 0) : CHECK_TOLERANCE.guard
          const a = participants[i]!
          const b = participants[j]!
          const s = side === 'left' ? 'L' : 'R'
          for (const id of FIST_JOINTS) {
            const joint = a.skeleton.index.get(`${id}${s}`)!
            const position = posed[i]!.position
            placeToWorld(a.placement, position[joint * 3]!, position[joint * 3 + 1]!, position[joint * 3 + 2]!, R, 0)
            worldToPlace(b.placement, R[0]!, R[1]!, R[2]!, R, 3)
            const depth = depthIn(b.shell, posed[j]!, R[3]!, R[4]!, R[5]!, HEAD_ONLY, radii[i]![joint]! + margin)
            if (depth > 0) fail(contact.outcome === 'miss' ? 'miss' : 'guard', t, i, `${id}${s} near the head of ${ids[j]}`, depth, 0)
          }
        }
        continue
      }
      for (let i = 0; i < count; i++) {
        const side = contactTargets(contact, i, t, participants, posed, TARGET, 0)
        if (!side) continue
        const p = handPoint(side) * 3
        const error = Math.hypot(points[i]![p]! - TARGET[0]!, points[i]![p + 1]! - TARGET[1]!, points[i]![p + 2]! - TARGET[2]!)
        if (holding && error > CHECK_TOLERANCE.contact) fail('contact', t, i, `palm ${side}`, error, CHECK_TOLERANCE.contact)
        // off the target outside the window (a contact with a partner: an aim has none to be apart from)
        if (w === 0 && contact.kind !== 'aim' && error < CHECK_TOLERANCE.apart) fail('apart', t, i, `palm ${side}`, CHECK_TOLERANCE.apart - error, 0)
      }
    }
    // penetration both ways: joints with their skin radius, and the torso, neck and head surface
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        if (i === j) continue
        const a = participants[i]!
        const b = participants[j]!
        const inside = (x: number, y: number, z: number, inflate: number): number => {
          placeToWorld(a.placement, x, y, z, R, 0)
          worldToPlace(b.placement, R[0]!, R[1]!, R[2]!, R, 3)
          return depthIn(b.shell, posed[j]!, R[3]!, R[4]!, R[5]!, undefined, inflate)
        }
        const position = posed[i]!.position
        for (let k = 0; k < a.skeleton.count; k++) {
          const depth = inside(position[k * 3]!, position[k * 3 + 1]!, position[k * 3 + 2]!, radii[i]![k]!)
          if (depth > CHECK_TOLERANCE.penetration) fail('penetration', t, i, `${a.skeleton.defs[k]!.id} in ${ids[j]}`, depth, CHECK_TOLERANCE.penetration)
        }
        let surface = 0
        shellPoints(a.shell, posed[i]!, (x, y, z) => {
          surface = Math.max(surface, inside(x, y, z, 0))
        })
        if (surface > CHECK_TOLERANCE.penetration) fail('penetration', t, i, `trunk surface in ${ids[j]}`, surface, CHECK_TOLERANCE.penetration)
      }
    }
    // self: an arm never deeper into its own trunk than it rests (a wide body's arm comes round the belly, not through it)
    for (let i = 0; i < count; i++) {
      armTrunkDepths(participants[i]!.shell, posed[i]!, trunkDepth[i]!)
      const depths = trunkDepth[i]!
      for (let k = 0; k < depths.length; k++) {
        const over = depths[k]! - restDepth[i]![k]!
        if (over > CHECK_TOLERANCE.penetration) fail('self', t, i, `${participants[i]!.skeleton.defs[participants[i]!.shell.capsules[Math.floor(k / ARM_SAMPLES) * 4 + 1]!]!.id} in own trunk`, over, CHECK_TOLERANCE.penetration)
      }
    }
    // feet and balance: every body that stands or staggers keeps its feet where they stood, or where its declared steps put them
    for (let i = 0; i < count; i++) {
      const role = interaction.roles[i]!
      const balance = role.balance ?? interaction.balance
      if (balance === 'standing' || balance === 'staggering') {
        const skeleton = participants[i]!.skeleton
        const { steps, offBalance } = feet[i]!
        const stepping = (left: boolean): FootStep | undefined => steps.find((step) => (step.foot === 'left') === left && t > step.from && t < step.to)
        let lowL = Infinity
        let lowR = Infinity
        const support: [number, number][] = []
        solePoints(skeleton, posed[i]!, (x, y, z, left) => {
          if (left) lowL = Math.min(lowL, y)
          else lowR = Math.min(lowR, y)
          if (y <= CHECK_TOLERANCE.foot) support.push([x, z])
        })
        if (lowL > CHECK_TOLERANCE.foot && !stepping(true)) fail('foot', t, i, 'sole L', lowL, CHECK_TOLERANCE.foot)
        if (lowR > CHECK_TOLERANCE.foot && !stepping(false)) fail('foot', t, i, 'sole R', lowR, CHECK_TOLERANCE.foot)
        const position = posed[i]!.position
        ankles[i]!.forEach((a, k) => {
          if (f === 0) {
            startAnkles[i]![k * 2] = position[a * 3]!
            startAnkles[i]![k * 2 + 1] = position[a * 3 + 2]!
          }
          if (stepping(k === 0)) return
          // where the foot should stand now: where it stood, moved by every declared step it has finished
          let x = startAnkles[i]![k * 2]!
          let z = startAnkles[i]![k * 2 + 1]!
          for (const step of steps) {
            if ((step.foot === 'left') !== (k === 0) || t < step.to) continue
            x += step.by[0]
            z += step.by[1]
          }
          const slide = Math.hypot(position[a * 3]! - x, position[a * 3 + 2]! - z)
          const stepped = steps.some((step) => (step.foot === 'left') === (k === 0) && t >= step.to)
          if (slide > CHECK_TOLERANCE.slide) fail(stepped ? 'step' : 'slide', t, i, k === 0 ? 'ankleL' : 'ankleR', slide, CHECK_TOLERANCE.slide)
        })
        if (!offBalance.some(([from, to]) => t >= from && t <= to)) {
          centreOfMass(skeleton, posed[i]!, com)
          const outside = outsideHull(support, com[0]!, com[2]!)
          if (outside > CHECK_TOLERANCE.balance) fail('balance', t, i, 'centre of mass', outside, CHECK_TOLERANCE.balance)
        }
      }
    }
  }
  for (let i = 0; i < count; i++) if (moved[i]! < CHECK_TOLERANCE.motion) fail('motion', NaN, i, 'every joint', moved[i]!, CHECK_TOLERANCE.motion)
  failures.push(...worst.values())
  return frames + 1
}

/**
 * Checks `interaction` on every ordered pair of `bodies` (each body in each role against each body, itself included): stages it, reads every frame, and lists what broke.
 * A pair whose kinds do not accept the interaction is refused by `refusalOf` and counted in `refused`, never staged; every other pair is staged and checked.
 * `onPair` is told after each pair (the room's button shows the progress with it).
 */
export function checkInteraction(interaction: BodyInteraction, bodies: readonly CheckBody[], onPair?: (done: number, total: number) => void): InteractionReport {
  if (interaction.roles.length !== 2) throw new Error(`checkInteraction: ${interaction.id} has ${interaction.roles.length} roles; the grid of pairs takes two (a group check comes with the group interactions)`)
  const failures: InteractionFailure[] = []
  let frames = 0
  let pairs = 0
  let refused = 0
  const total = bodies.length * bodies.length
  for (const a of bodies) {
    for (const b of bodies) {
      pairs++
      const read = checkPair(interaction, a, b, failures)
      if (read === null) refused++
      else frames += read
      onPair?.(pairs, total)
    }
  }
  return { interaction: interaction.id, pairs, frames, refused, failures }
}

/**
 * Checks `interaction` on one ordered pair (`a` in the first role, `b` in the second), the step `checkInteraction` takes for each pair: appends its failures to `failures` and
 * returns the frames read, or null when the pair's kinds do not take part (refused by `refusalOf`, never staged). A caller that cannot run every pair at once (a test that must
 * give the event loop back between pairs) checks them one by one through this, with the same result.
 */
export function checkPair(interaction: BodyInteraction, a: CheckBody, b: CheckBody, failures: InteractionFailure[]): number | null {
  // a pair whose kinds do not take part is refused before any staging (a zombie does not shake hands)
  if (refusalOf(interaction, [a.kind ?? 'mannequin', b.kind ?? 'mannequin']) !== null) return null
  const staged = stageInteraction(interaction, [a.skeleton, b.skeleton])
  return checkStaged(staged, [a.id, b.id], failures)
}

/** One line per failure: interaction, pair, check, frame, body, joint, value and limit. */
export const failureLine = (f: InteractionFailure): string =>
  `${f.interaction} | ${f.pair} | ${f.check} | t=${Number.isNaN(f.t) ? '-' : f.t.toFixed(2)} s | ${f.body} | ${f.joint} | ${f.value} > ${f.limit}`

/**
 * A representative set of bodies for a check that cannot run every pair (CI): for each axis of the body (stature, mass, age, and volume: the chest's breadth times its depth
 * times the stature), the body at each end of it, then the one nearest the middle of the stature, without repeats. The rule picks by the extremes, never by hand.
 */
export function representativeBodies<B extends CheckBody>(bodies: readonly B[]): B[] {
  const axes: ((body: B) => number)[] = [
    (body) => body.skeleton.measures.stature,
    (body) => body.skeleton.measures.mass,
    (body) => body.skeleton.measures.age,
    (body) => body.skeleton.measures.sections.torso.chest.breadth * body.skeleton.measures.sections.torso.chest.depth * body.skeleton.measures.stature,
  ]
  const chosen: B[] = []
  const take = (body: B | undefined): void => {
    if (body && !chosen.includes(body)) chosen.push(body)
  }
  for (const value of axes) {
    const sorted = [...bodies].sort((a, b) => value(a) - value(b))
    take(sorted[0])
    take(sorted[sorted.length - 1])
  }
  const statures = bodies.map((body) => body.skeleton.measures.stature)
  const middle = (Math.min(...statures) + Math.max(...statures)) / 2
  take([...bodies].sort((a, b) => Math.abs(a.skeleton.measures.stature - middle) - Math.abs(b.skeleton.measures.stature - middle))[0])
  return chosen
}
