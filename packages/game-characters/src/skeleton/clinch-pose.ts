import { AIM_REGIONS, ROW, surfacesOf } from './aim-region'
import type { AimRegion } from './aim-region'
import { createBodySkin } from './body-skin'
import type { BodySkin } from './body-skin'
import { EMPTY_HAND_ULNAR, steadyWrist } from './empty-hand'
import { palmOfWrist } from './hand-grip'
import { createReachSolver } from './interaction/reach'
import type { ReachPoint, ReachSolver } from './interaction/reach'
import type { Side } from './joints'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The posture of a standing clinch (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): two bodies facing each other, the chests near, the
 * heads side by side, the hips away, one (`holder`, the taller of the two) with its arms over the other's and its palms on the back of its shoulders, the other (`held`) with its forearms inside and
 * its palms on the holder's upper arms. Made by hand and solved by the inverse kinematics on the two skeletons, so the hands are on the skin for any pair of bodies; no captured movement. Pure, no drawing.
 *
 * `work` solves it a part at a time (some milliseconds each), off the moment it is played; `hold` keeps the palms on the skin each frame, whatever the trunks do. Every number of `CLINCH_POSE` is CHOSEN.
 */
export const CLINCH_POSE = Object.freeze({
  /** Place to place, metres: over the least two bodies are held apart by. */
  apart: 0.64,
  /** How far to its own left each head is of the line between the two, and how far short of the middle of it, metres. */
  aside: 0.1,
  short: 0.05,
  /** How much each trunk bends to start from, degrees. */
  lean: Object.freeze({ 'lumbar.lateralFlexion': 9, 'thoracic.lateralFlexion': 4, 'lumbar.flexion': 16, 'thoracic.flexion': 12, 'neck.flexion': -6, 'head.flexion': -6 }) as Readonly<Record<string, number>>,
  /** Where the holder's palms are: how far under the joint of the shoulder (metres) and how far round to its back (degrees from straight out). */
  under: 0.03,
  round: 50,
  /** How much the fingers point up on it (down, under 0). */
  down: -0.8,
  /** Where the held one's palms are: of the way from the shoulder to the elbow, and how far round to the front of the arm (degrees from straight out). */
  arm: 0.55,
  front: 85,
  /** The holder's palms as they push the other off: on the front of its shoulders (degrees, as `round`), gone round it this far from the skin (metres). */
  pushRound: -20,
  clears: 0.12,
  /** What is left between the skins, metres: the flesh drawn is fuller than the skin read. */
  flesh: 0.012,
  /** How the fingers bend over what they hold, degrees. */
  fingers: Object.freeze({ holder: [16, 18, 10], held: [10, 14, 8] }) as Readonly<Record<'holder' | 'held', readonly [number, number, number]>>,
})
export type ClinchPoseRules = typeof CLINCH_POSE

/** 0 the one that grabs, 1 the one held. */
export type ClinchRole = 0 | 1
export type ClinchBody = { readonly skeleton: Skeleton; /** The whole pose it stands in: its legs and its root are kept, its hips come straight. */ readonly stand: Float64Array }

const SIDES = ['L', 'R'] as const
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const DEG = Math.PI / 180
const BEHIND = 0.1
const TRUNK = /^(head|neck|chest|ribs|stomach|pelvis)/

/** Points on the skin of the regions of a body (the rings and the ellipsoids its skin is lofted through), each carried by its joint. */
export const skinPointsOf = (skeleton: Skeleton, of: (region: AimRegion) => boolean): readonly ReachPoint[] => {
  const { rows, pieces } = surfacesOf(skeleton)
  const names = [...skeleton.index.keys()]
  const wanted = new Set(pieces.filter((piece) => of(AIM_REGIONS[piece.region]!)).flatMap((piece) => [piece.from, piece.to]))
  const out: ReachPoint[] = []
  for (const row of wanted) {
    const r = row * (ROW + 1)
    const j = rows[r]!
    const joint = names.find((name) => skeleton.index.get(name) === j)!
    const at = (a: number, b: number, c: number): ReachPoint => ({ joint, at: [0, 1, 2].map((k) => skeleton.reference[j * 3 + k]! + rows[r + 1 + k]! + a * rows[r + 4 + k]! + b * rows[r + 7 + k]! + c * rows[r + 10 + k]!) as [number, number, number] })
    const d = Math.SQRT1_2
    out.push(at(1, 0, 0), at(-1, 0, 0), at(0, 1, 0), at(0, -1, 0), at(d, d, 0), at(d, -d, 0), at(-d, d, 0), at(-d, -d, 0))
    if (Math.hypot(rows[r + 10]!, rows[r + 11]!, rows[r + 12]!) > 0) out.push(at(0, 0, 1), at(0, 0, -1), at(d, 0, d), at(-d, 0, d), at(0, d, d), at(0, -d, d), at(d, 0, -d), at(-d, 0, -d), at(0, d, -d), at(0, -d, -d))
  }
  return out
}

type Kit = {
  readonly skeleton: Skeleton
  readonly trunk: ReachSolver
  readonly trunkPoints: number
  /** One a side. */
  readonly arms: readonly [ReachSolver, ReachSolver]
  readonly armPoints: number
  /** How many of an arm's points are the upper arm's: the only ones let to its own trunk. */
  readonly upperPoints: number
  /** The arms alone, for `hold`: no avoiding. */
  readonly follow: readonly [ReachSolver, ReachSolver]
  readonly skin: BodySkin
  readonly trunkSkin: BodySkin
  readonly posed: PosedSkeleton
  /** Where the fingers and the thumbs are in a pose. */
  readonly digits: readonly number[]
}
const HAND_POINTS = 3
/** What the palm's place, its turn and the way of its fingers count for. */
const HOLD = Float64Array.of(1, 0.2, 0.08)
/** The same as the hand follows, and the elbow kept where the posture has it off its own trunk: else it goes round from one frame to the next. */
const FOLLOW = Float64Array.of(1, 0.2, 0.08, 0.12)
export const clinchArmOf = (side: Side): string[] => [`clavicle${side}.protraction`, `clavicle${side}.elevation`, `shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`, `forearm${side}.pronation`, `wrist${side}.flexion`, `wrist${side}.radialDeviation`]
export const CLINCH_TRUNK = ['lumbar', 'thoracic', 'neck', 'head'].flatMap((joint) => ['flexion', 'lateralFlexion'].map((axis) => `${joint}.${axis}`))
/** The arms are looked for from each of these: open to the sides and out ahead (the holder), folded at the flanks (the one held). Degrees. */
type Seed = readonly [flexion: number, abduction: number, internalRotation: number, elbow: number]
const SEEDS: readonly (readonly Seed[])[] = [
  [[55, 35, 20, 50], [35, 50, 30, 80], [75, 30, 0, 40]],
  [[30, 12, 0, 90], [15, 20, 10, 110], [50, 10, -10, 70]],
]

const kits = new WeakMap<Skeleton, Kit>()
const kitOf = (skeleton: Skeleton): Kit => {
  const known = kits.get(skeleton)
  if (known) return known
  const reference = (id: string): readonly [number, number, number] => {
    const j = skeleton.index.get(id)! * 3
    return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
  }
  const half = skeleton.measures.sections.hand.thickness / 2
  // in the reference pose the arms hang with the palms to the thighs
  const handOf = (side: Side): ReachPoint[] => {
    const wrist = reference(`wrist${side}`)
    const inward = side === 'L' ? -1 : 1
    const palm = palmOfWrist(skeleton, side)
    const at = (x: number, y: number): ReachPoint => ({ joint: `wrist${side}`, at: [wrist[0] + inward * x, wrist[1] - y, wrist[2]] })
    return [at(half, palm), at(half - BEHIND, palm), at(half, 2 * palm)]
  }
  const trunkSkin = skinPointsOf(skeleton, (region) => TRUNK.test(region) || region.startsWith('upperArm'))
  const upperOf = (side: Side): readonly ReachPoint[] => skinPointsOf(skeleton, (region) => region === `upperArm${side}`)
  const lowerOf = (side: Side): readonly ReachPoint[] => skinPointsOf(skeleton, (region) => region === `forearm${side}` || region === `hand${side}`)
  const armOf = (side: Side): readonly ReachPoint[] => [...handOf(side), ...upperOf(side), ...lowerOf(side)]
  const armPoints = armOf('L').length
  const head: ReachPoint = { joint: 'head', at: middleOfHead(skeleton) }
  const trunkPoints = [head, { joint: 'head', at: [head.at[0], head.at[1] + 0.3, head.at[2]] as const }, ...trunkSkin]
  const steady = steadyWrist(skeleton, EMPTY_HAND_ULNAR)
  const kit: Kit = {
    skeleton,
    trunk: createReachSolver(skeleton, CLINCH_TRUNK, trunkPoints, trunkSkin.map((_, k) => k + 2)),
    trunkPoints: trunkPoints.length,
    arms: SIDES.map((side) => createReachSolver(steady, clinchArmOf(side), armOf(side), Array.from({ length: armPoints - HAND_POINTS }, (_, k) => k + HAND_POINTS))) as unknown as [ReachSolver, ReachSolver],
    armPoints,
    upperPoints: upperOf('L').length,
    follow: SIDES.map((side) => createReachSolver(steady, clinchArmOf(side), [...handOf(side), { joint: `elbow${side}`, at: reference(`elbow${side}`) }])) as unknown as [ReachSolver, ReachSolver],
    skin: createBodySkin(),
    trunkSkin: createBodySkin((region) => TRUNK.test(region)),
    posed: createPosedSkeleton(skeleton),
    digits: skeleton.defs.flatMap(({ id }, j) => (/^(thumb|index|middle|ring|little)/.test(id) ? Array.from({ length: skeleton.slotCount[j]! }, (_, n) => skeleton.slot[j]! + n) : [])),
  }
  kits.set(skeleton, kit)
  return kit
}
const middleOfHead = (skeleton: Skeleton): readonly [number, number, number] => {
  const { rows, pieces } = surfacesOf(skeleton)
  const r = pieces.find((piece) => AIM_REGIONS[piece.region] === 'head')!.from * (ROW + 1)
  return [0, 1, 2].map((k) => skeleton.reference[rows[r]! * 3 + k]! + rows[r + 1 + k]!) as [number, number, number]
}

export type ClinchPose = {
  /** Place to place, metres. */
  readonly apart: number
  readonly ready: boolean
  /** Solves the next part; false when there is none left. */
  work(): boolean
  /** Forgets how the arms were left: another clinch of the two begins. */
  reset(): void
  /** The whole pose of a body in the clinch (its legs those it stands in). */
  poseOf(role: ClinchRole): Float64Array
  /**
   * The arms of `role` with the palms on the other, into `arms` (a whole pose: only its arms are written): from its own trunk as `self` has it to the other as `other` has it, `apart` metres from each
   * other. `push`: how far the palms have come round to the front of what they hold, to push it off (0 to 1). `off`: how far each is from the skin yet, or again, straight out of it (metres). They go on from the arms of the last call, no joint by more than `most` degrees (out of the reach of what it held, an arm would swing round to look for it).
   */
  hold(role: ClinchRole, self: Float64Array, other: Float64Array, apart: number, push: number, off: readonly [number, number], arms: Float64Array, most: number): void
}

/** (`x`, `y`, `z`) turned by a unit quaternion, into `out` from `o` on. */
const turnBy = (qx: number, qy: number, qz: number, qw: number, x: number, y: number, z: number, out: Float64Array, o: number): void => {
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  out[o] = x + qw * tx + qy * tz - qz * ty
  out[o + 1] = y + qw * ty + qz * tx - qx * tz
  out[o + 2] = z + qw * tz + qx * ty - qy * tx
}
/** The other body in the frame of this one: `apart` ahead, turned to it. */
const AHEAD = (apart: number): { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number } => ({ x: 0, y: 0, z: apart, yaw: Math.PI })

export const createClinchPose = (bodies: readonly [ClinchBody, ClinchBody], rules: ClinchPoseRules = CLINCH_POSE): ClinchPose => {
  const kit = bodies.map(({ skeleton }) => kitOf(skeleton)) as [Kit, Kit]
  const poses = bodies.map(({ stand }) => Float64Array.from(stand)) as [Float64Array, Float64Array]
  // two of the same body share a kit: the skins are the pair's own
  const posed = bodies.map(({ skeleton }) => createPosedSkeleton(skeleton)) as [PosedSkeleton, PosedSkeleton]
  const skin = [createBodySkin(), createBodySkin()] as const
  const trunkSkin = [0, 1].map(() => createBodySkin((region) => TRUNK.test(region))) as [BodySkin, BodySkin]
  const slotOf = (role: number, name: string): number => {
    const [joint, axis] = name.split('.') as [string, string]
    return poseSlot(bodies[role]!.skeleton, joint, axis)
  }
  const hips = bodies.map(({ skeleton }) => {
    const j = skeleton.index.get('pelvis')!
    return [skeleton.slot[j]!, skeleton.slot[j]! + skeleton.slotCount[j]!] as const
  })
  const targets = new Float64Array(3 * 1024)
  const read = (role: number, apart: number, pose: Float64Array = poses[role]!): void => {
    poseSkeleton(bodies[role]!.skeleton, pose, posed[role]!)
    const body = { skeleton: bodies[role]!.skeleton, posed: posed[role]!, frame: AHEAD(apart) }
    skin[role]!.read(body)
    trunkSkin[role]!.read(body)
  }
  const joint = (role: number, id: string): readonly [number, number, number] => {
    const j = bodies[role]!.skeleton.index.get(id)! * 3, p = posed[role]!.position
    return [p[j]!, p[j + 1]!, p[j + 2]!]
  }
  /**
   * Where the palm of `side` of body `role` goes on the other (read last), in the frame of `role`: three points into `targets` from `o` on. The point is on the skin out of `from` (a point inside, the
   * other's own frame) by the way `out`, the fingers toward `along`.
   */
  const palmOn = (role: ClinchRole, side: number, of: BodySkin, from: readonly number[], out: readonly number[], along: readonly number[], apart: number, flesh: number): void => {
    // the frame of the other seen from this one: turned half round, `apart` ahead
    const x = -from[0]!, y = from[1]!, z = apart - from[2]!
    const nx = -out[0]!, ny = out[1]!, nz = -out[2]!
    let far = 0
    for (let turn = 0; turn < 24; turn++) {
      const d = of.distance(x + nx * far, y + ny * far, z + nz * far)
      if (Math.abs(d) < 1e-4) break
      far += Math.abs(d) * (d < 0 ? 1 : -1) * 0.7
    }
    const o = side * HAND_POINTS * 3
    const at = [x + nx * (far + flesh), y + ny * (far + flesh), z + nz * (far + flesh)]
    let ux = -along[0]!, uy = along[1]!, uz = -along[2]!
    const n = ux * nx + uy * ny + uz * nz
    ux -= n * nx
    uy -= n * ny
    uz -= n * nz
    const size = palmOfWrist(bodies[role]!.skeleton, SIDES[side]!) / Math.hypot(ux, uy, uz)
    targets.set([...at, at[0]! + nx * BEHIND, at[1]! + ny * BEHIND, at[2]! + nz * BEHIND, at[0]! + ux * size, at[1]! + uy * size, at[2]! + uz * size], o)
  }
  /** The two palms of `role` where they hold the other, posed and read last. */
  const holdOn = (role: ClinchRole, apart: number, push = 0): void => {
    const other = 1 - role
    for (let k = 0; k < 2; k++) {
      // the hand on this side faces the other's side across
      const across = SIDES[1 - k]!
      const outward = across === 'L' ? 1 : -1
      const a = joint(other, `shoulder${across}`), b = joint(other, `elbow${across}`)
      if (role === 0) {
        const round = (rules.round + (rules.pushRound - rules.round) * push) * DEG
        // as the back is, bent as it is
        const q = posed[other]!.orientation, j = bodies[other]!.skeleton.index.get('thoracic')! * 4
        const turned = (x: number, y: number, z: number): number[] => {
          const out = new Float64Array(3)
          turnBy(q[j]!, q[j + 1]!, q[j + 2]!, q[j + 3]!, x, y, z, out, 0)
          return [...out]
        }
        const under = turned(0, -rules.under, 0)
        palmOn(role, k, skin[other]!, a.map((v, n) => v + under[n]!), turned(outward * Math.cos(round), 0, -Math.sin(round)), turned(-outward * (1 - push), rules.down * (1 - push) + push * 1.2, -1 + push), apart, rules.flesh)
      } else {
        const on = a.map((v, n) => v + (b[n]! - v) * rules.arm)
        const bone = a.map((v, n) => b[n]! - v)
        const long = Math.hypot(...bone)
        const way = [outward * Math.cos(rules.front * DEG), 0, Math.sin(rules.front * DEG)]
        const n = way.reduce((sum, v, i) => sum + (v * bone[i]!) / long, 0)
        const out = way.map((v, i) => v - (n * bone[i]!) / long)
        const size = Math.hypot(...out)
        palmOn(role, k, skin[other]!, on, out.map((v) => v / size), [outward, 0.8, 0], apart, rules.flesh)
      }
    }
  }
  const seed = (role: ClinchRole, side: Side, [flexion, abduction, internalRotation, elbow]: Seed): void => {
    const pose = poses[role]
    for (const name of clinchArmOf(side)) pose[slotOf(role, name)] = 0
    pose[slotOf(role, `shoulder${side}.flexion`)] = flexion
    pose[slotOf(role, `shoulder${side}.abduction`)] = abduction
    pose[slotOf(role, `shoulder${side}.internalRotation`)] = internalRotation
    pose[slotOf(role, `elbow${side}.flexion`)] = elbow
  }
  const start = (): void => {
    for (const role of [0, 1] as const) {
      const pose = poses[role]
      // the hips straight to the other, whatever guard it stood in: bladed, they take the heads into each other
      pose.fill(0, hips[role]![0], hips[role]![1])
      for (const [name, degrees] of Object.entries(rules.lean)) pose[slotOf(role, name)] = degrees
      for (const name of CLINCH_TRUNK) if (!(name in rules.lean)) pose[slotOf(role, name)] = 0
      // (the thumb of a fist would be in what the open hand is on)
      for (const slot of kit[role].digits) pose[slot] = 0
      for (const side of SIDES) {
        seed(role, side, SEEDS[role]![0]!)
        const [mcp, pip, dip] = rules.fingers[role === 0 ? 'holder' : 'held']
        for (const finger of FINGERS) {
          pose[slotOf(role, `${finger}MCP${side}.flexion`)] = mcp
          pose[slotOf(role, `${finger}PIP${side}.flexion`)] = pip
          pose[slotOf(role, `${finger}DIP${side}.flexion`)] = dip
        }
      }
    }
  }
  /** The trunk of `role` over to the other: the head beside its head, upright, no skin in the other's. */
  const bend = (role: ClinchRole): void => {
    const other = (1 - role) as ClinchRole
    const { trunk, trunkPoints } = kit[role]
    read(other, rules.apart)
    const weights = new Float64Array(trunkPoints)
    const placed = new Float64Array(trunkPoints * 3)
    trunk.pointsOf(poses[role], placed)
    weights[0] = 0.4
    weights[1] = 0.12
    targets[0] = rules.aside
    targets[1] = placed[1]!
    targets[2] = rules.apart / 2 - rules.short
    targets[3] = rules.aside
    targets[4] = placed[1]! + 0.3
    targets[5] = rules.apart / 2 - rules.short + 0.04
    const of = skin[other]!
    trunk.solve(poses[role], targets, weights, Float64Array.from(poses[role]), (x, y, z) => Math.max(0, rules.flesh - of.distance(x, y, z, rules.flesh)), 12)
  }
  /** The arm of side `k` of `role` from seed `n` to where its palm holds the other: kept when it is better than the ones before (`least`). */
  const least = [Infinity, Infinity]
  const best = bodies.map(({ skeleton }) => createPose(skeleton)) as [Float64Array, Float64Array]
  const own = createBodySkin((region) => TRUNK.test(region))
  const reach = (role: ClinchRole, k: number, n: number): void => {
    const other = (1 - role) as ClinchRole
    const { armPoints, upperPoints, skeleton } = kit[role]
    const arm = kit[role].arms[k]!
    const pose = poses[role]
    read(other, rules.apart)
    holdOn(role, rules.apart)
    poseSkeleton(skeleton, pose, posed[role])
    own.read({ skeleton, posed: posed[role], frame: { x: 0, y: 0, z: 0, yaw: 0 } })
    if (n === 0) {
      least[role] = Infinity
      best[role].set(pose)
    }
    seed(role, SIDES[k]!, SEEDS[role]![n]!)
    const weights = new Float64Array(armPoints)
    weights.set(HOLD)
    const goal = targets.slice(k * HAND_POINTS * 3, (k + 1) * HAND_POINTS * 3)
    // the holder goes first, over the arms of the other: those are laid inside its own
    const of = role === 0 ? trunkSkin[other]! : skin[other]!
    const keep = rules.flesh / 2
    const depthOf = (x: number, y: number, z: number, point: number): number => {
      const deep = keep - of.distance(x, y, z, keep)
      return Math.max(0, point < HAND_POINTS + upperPoints ? deep : Math.max(deep, keep - own.distance(x, y, z, keep)))
    }
    arm.solve(pose, Float64Array.from({ length: armPoints * 3 }, (_, i) => goal[i] ?? 0), weights, Float64Array.from(pose), depthOf, 24)
    const placed = new Float64Array(armPoints * 3)
    arm.pointsOf(pose, placed)
    let cost = Math.hypot(placed[0]! - goal[0]!, placed[1]! - goal[1]!, placed[2]! - goal[2]!)
    let deep = 0
    for (let point = HAND_POINTS; point < armPoints; point++) deep = Math.max(deep, depthOf(placed[point * 3]!, placed[point * 3 + 1]!, placed[point * 3 + 2]!, point))
    cost += 2 * deep
    if (cost < least[role]!) {
      least[role] = cost
      for (const slot of arm.slots) best[role][slot] = pose[slot]!
    }
    if (n === SEEDS[role]!.length - 1) pose.set(best[role])
  }
  /**
   * Where the palms are on the other in the end, carried by the bone under them (the arm held, the shoulder-blade): the three points of each palm as `holdOn` has them, with `push` 0 and then 1, in that bone's frame.
   * A hand that holds goes with what it holds; looked for on the skin each frame, it slipped about.
   */
  const anchors = [new Float64Array(2 * 2 * HAND_POINTS * 3), new Float64Array(2 * 2 * HAND_POINTS * 3)] as const
  const boneOf = (role: number, k: number): number => bodies[1 - role]!.skeleton.index.get(role === 1 ? `shoulder${SIDES[1 - k]!}` : 'thoracic')!
  const anchor = (): void => {
    for (const role of [0, 1] as const) {
      read(1 - role, rules.apart)
      for (const push of [0, 1]) {
        holdOn(role, rules.apart, push)
        for (let i = 0; i < 2 * HAND_POINTS; i++) {
          const j = boneOf(role, i < HAND_POINTS ? 0 : 1)
          const { position: p, orientation: q } = posed[1 - role]!
          // the other's own frame, then the bone's: turned back by its own turn
          const x = -targets[i * 3]! - p[j * 3]!, y = targets[i * 3 + 1]! - p[j * 3 + 1]!, z = rules.apart - targets[i * 3 + 2]! - p[j * 3 + 2]!
          turnBy(-q[j * 4]!, -q[j * 4 + 1]!, -q[j * 4 + 2]!, q[j * 4 + 3]!, x, y, z, anchors[role], (push * 2 * HAND_POINTS + i) * 3)
        }
      }
    }
  }
  const spot = new Float64Array(3)
  const goals = new Float64Array((HAND_POINTS + 1) * 3)
  /** The palms of `role` where their bones have them now (the other posed last), in the frame of `role`, into `targets`. */
  const carry = (role: ClinchRole, apart: number, push: number): void => {
    const of = anchors[role]
    const { position: p, orientation: q } = posed[1 - role]!
    for (let i = 0; i < 2 * HAND_POINTS; i++) {
      const j = boneOf(role, i < HAND_POINTS ? 0 : 1)
      const a = i * 3, b = (2 * HAND_POINTS + i) * 3
      turnBy(q[j * 4]!, q[j * 4 + 1]!, q[j * 4 + 2]!, q[j * 4 + 3]!, of[a]! + (of[b]! - of[a]!) * push, of[a + 1]! + (of[b + 1]! - of[a + 1]!) * push, of[a + 2]! + (of[b + 2]! - of[a + 2]!) * push, spot, 0)
      targets[a] = -(spot[0]! + p[j * 3]!)
      targets[a + 1] = spot[1]! + p[j * 3 + 1]!
      targets[a + 2] = apart - spot[2]! - p[j * 3 + 2]!
    }
  }
  /** The palm of side `k` in `targets` taken `off` metres straight out of the skin it is on. */
  const lift = (k: number, off: number): void => {
    const o = k * HAND_POINTS * 3
    const way = [0, 1, 2].map((n) => ((targets[o + 3 + n]! - targets[o + n]!) / BEHIND) * off)
    for (let i = 0; i < HAND_POINTS * 3; i++) targets[o + i] = targets[o + i]! + way[i % 3]!
  }
  const parts: (() => void)[] = [start, () => bend(0), () => bend(1), () => bend(0), () => bend(1), ...([0, 1] as const).flatMap((role) => [0, 1].flatMap((k) => SEEDS[role]!.map((_, n) => () => reach(role, k, n)))), anchor]
  let done = 0
  /** The arms as they were left on the other: gone on from, so an elbow never goes over to another posture. */
  const last = [null, null] as [Float64Array | null, Float64Array | null]
  return {
    apart: rules.apart,
    get ready() {
      return done >= parts.length
    },
    work() {
      if (done < parts.length) parts[done++]!()
      return done < parts.length
    },
    reset: () => void last.fill(null),
    poseOf: (role) => poses[role],
    hold(role, self, other, apart, push, off, arms, most) {
      const from = (last[role] ??= Float64Array.from(poses[role]))
      poseSkeleton(bodies[1 - role]!.skeleton, other, posed[1 - role]!)
      carry(role, apart, push)
      const round = role === 0 ? rules.clears * Math.sin(Math.PI * push) : 0
      for (let k = 0; k < 2; k++) if (off[k]! + round > 0) lift(k, off[k]! + round)
      const { follow, digits } = kit[role]
      arms.set(self)
      for (const slot of digits) arms[slot] = poses[role][slot]!
      for (let k = 0; k < 2; k++) {
        const { slots } = follow[k]!
        for (const slot of slots) arms[slot] = poses[role][slot]!
        follow[k]!.pointsOf(arms, goals)
        goals.set(targets.subarray(k * HAND_POINTS * 3, (k + 1) * HAND_POINTS * 3))
        for (const slot of slots) arms[slot] = from[slot]!
        follow[k]!.solve(arms, goals, FOLLOW, poses[role], undefined, 8)
      }
      for (const { slots } of follow) for (const slot of slots) from[slot] = arms[slot] = Math.max(from[slot]! - most, Math.min(from[slot]! + most, arms[slot]!))
    },
  }
}
