import { TORSO_LEVEL_IDS } from '../measures'
import type { PosedSkeleton, Skeleton } from '../skeleton'

/**
 * The volume of a body another body's hands must stay out of, read from the measures' sections (the same sections the mannequin's skin is lofted through): the torso as a
 * stack of elliptic rings carried by the spine joints, the neck, the head as an ellipsoid, and the arms as capsules. `depthIn` says how deep a point is inside it (a lower bound
 * of the distance to the surface, as the interpenetration guards read it), `backPoint` where a hand rests on the back, `frontProfile` how far the body stands out in front of
 * its own axis at each height (two bodies face to face are set apart by the sum of their profiles). Pure; reads a posed skeleton, allocates nothing after `bodyShellOf`.
 */
export type BodyShell = {
  readonly skeleton: Skeleton
  /** Rings bottom to top, 6 numbers each: carrying joint, reference height, half breadth, half depth, centre z, centre x (0). */
  readonly rings: Float64Array
  /** The head: joint, centre (3, reference), half axes (3: breadth, height, length). */
  readonly head: Float64Array
  /** Capsules (upper arms, forearms, palms), 4 numbers each: from joint, to joint, radius at the first joint and at the second (tapering along the limb, between the two joints' posed positions). */
  readonly capsules: Float64Array
}

const RING = 6
/** Numbers a capsule of `BodyShell.capsules` takes. */
const CAPSULE = 4
const SPINE = ['pelvis', 'lumbar', 'thoracic', 'neck'] as const
const ARM_SEGMENTS = [
  ['shoulderL', 'elbowL', 'upperArm'],
  ['shoulderR', 'elbowR', 'upperArm'],
  ['elbowL', 'wristL', 'forearm'],
  ['elbowR', 'wristR', 'forearm'],
  ['wristL', 'middleMCPL', 'hand'],
  ['wristR', 'middleMCPR', 'hand'],
] as const

export function bodyShellOf(skeleton: Skeleton): BodyShell {
  const { measures: m, reference, index } = skeleton
  const spine = SPINE.map((id) => index.get(id)!)
  /** The spine joint that carries a height: the highest one at or below it. */
  const carrierOf = (y: number): number => {
    let carrier = spine[0]!
    for (const j of spine) if (reference[j * 3 + 1]! <= y + 1e-9) carrier = j
    return carrier
  }
  const rows: number[] = []
  const levels = [...TORSO_LEVEL_IDS].map((id) => m.sections.torso[id]).sort((a, b) => a.height - b.height)
  for (const level of levels) rows.push(carrierOf(level.height), level.height, level.breadth / 2, level.depth / 2, (level.front - level.back) / 2, 0)
  // the neck, from its base to the skull base, carried by the neck joint
  const neck = index.get('neck')!
  const headJoint = index.get('head')!
  const neckSection = m.sections.neck
  const neckZ = (neckSection.front - neckSection.back) / 2
  rows.push(neck, reference[neck * 3 + 1]! + 1e-4, neckSection.breadth / 2, neckSection.depth / 2, neckZ, 0)
  rows.push(neck, reference[headJoint * 3 + 1]!, neckSection.breadth / 2, neckSection.depth / 2, neckZ, 0)
  const h = m.sections.head
  const head = Float64Array.from([headJoint, 0, m.stature - h.height / 2, reference[headJoint * 3 + 2]! + h.length / 2 - h.behindJoint, h.breadth / 2, h.height / 2, h.length / 2])
  const capsules: number[] = []
  for (const [from, to, part] of ARM_SEGMENTS) {
    // the palm is as thick as the hand; a limb's capsule is as round as its narrower axis, and tapers as the skin does: the radius runs straight through the proximal and the distal
    // stations of the sections (the mannequin's skin is lofted through them), out to the joints (a forearm is as thick at the wrist as the wrist, not as at its middle)
    if (part === 'hand') {
      capsules.push(index.get(from)!, index.get(to)!, m.sections.hand.thickness / 2, m.sections.hand.thickness / 2)
      continue
    }
    const limb = m.sections[part]
    const round = (c: { readonly breadth: number; readonly depth: number }): number => Math.min(c.breadth, c.depth) / 2
    const slope = (round(limb.distal) - round(limb.proximal)) / (limb.distal.at - limb.proximal.at)
    const at = (u: number): number => Math.max(round(limb.distal) / 2, round(limb.proximal) + slope * (u - limb.proximal.at))
    capsules.push(index.get(from)!, index.get(to)!, at(0), at(1))
  }
  return { skeleton, rings: Float64Array.from(rows), head, capsules: Float64Array.from(capsules) }
}

const Q = new Float64Array(3)

/** The point (x, y, z), in the body's frame, in the reference frame of joint `j` (where the reference sections are): undoes the joint's posed rotation and position. */
const toReference = (skeleton: Skeleton, posed: PosedSkeleton, j: number, x: number, y: number, z: number): void => {
  const { orientation, position } = posed
  const qx = -orientation[j * 4]!, qy = -orientation[j * 4 + 1]!, qz = -orientation[j * 4 + 2]!, qw = orientation[j * 4 + 3]!
  const vx = x - position[j * 3]!, vy = y - position[j * 3 + 1]!, vz = z - position[j * 3 + 2]!
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  Q[0] = vx + qw * tx + qy * tz - qz * ty + skeleton.reference[j * 3]!
  Q[1] = vy + qw * ty + qz * tx - qx * tz + skeleton.reference[j * 3 + 1]!
  Q[2] = vz + qw * tz + qx * ty - qy * tx + skeleton.reference[j * 3 + 2]!
}

/** The point at reference (x, y, z) of joint `j`, posed, into `out` at `o`. */
const toPosed = (skeleton: Skeleton, posed: PosedSkeleton, j: number, x: number, y: number, z: number, out: Float64Array, o: number): void => {
  const { orientation, position } = posed
  const qx = orientation[j * 4]!, qy = orientation[j * 4 + 1]!, qz = orientation[j * 4 + 2]!, qw = orientation[j * 4 + 3]!
  const vx = x - skeleton.reference[j * 3]!, vy = y - skeleton.reference[j * 3 + 1]!, vz = z - skeleton.reference[j * 3 + 2]!
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  out[o] = position[j * 3]! + vx + qw * tx + qy * tz - qz * ty
  out[o + 1] = position[j * 3 + 1]! + vy + qw * ty + qz * tx - qx * tz
  out[o + 2] = position[j * 3 + 2]! + vz + qw * tz + qx * ty - qy * tx
}

export type ShellParts = { readonly torso?: boolean; readonly head?: boolean; readonly arms?: boolean }
const ALL: ShellParts = { torso: true, head: true, arms: true }

/**
 * How deep the point (x, y, z), in the body's own frame, lies inside the posed shell grown by `inflate` metres, metres (0 outside). `parts` picks the torso and neck, the head,
 * the arms. A limb's centre line read with `inflate` = its radius says whether its skin enters the shell.
 */
export function depthIn(shell: BodyShell, posed: PosedSkeleton, x: number, y: number, z: number, parts: ShellParts = ALL, inflate = 0): number {
  const { skeleton, rings, head, capsules } = shell
  let deepest = 0
  if (parts.torso) {
    // rings of one joint follow one another: the point is taken to the joint's reference frame once
    let framed = -1
    for (let r = 0; r + RING < rings.length; r += RING) {
      const j = rings[r]!
      if (j !== framed) {
        toReference(skeleton, posed, j, x, y, z)
        framed = j
      }
      const y0 = rings[r + 1]!
      const y1 = rings[r + RING + 1]!
      if (Q[1]! < y0 - (r === 0 ? inflate : 0) || Q[1]! > y1) continue
      const u = (Q[1]! - y0) / (y1 - y0)
      const a = rings[r + 2]! + (rings[r + RING + 2]! - rings[r + 2]!) * u + inflate
      const b = rings[r + 3]! + (rings[r + RING + 3]! - rings[r + 3]!) * u + inflate
      const cz = rings[r + 4]! + (rings[r + RING + 4]! - rings[r + 4]!) * u
      const square = (Q[0]! / a) ** 2 + ((Q[2]! - cz) / b) ** 2
      if (square < 1) deepest = Math.max(deepest, (1 - Math.sqrt(square)) * Math.min(a, b))
    }
  }
  if (parts.head) {
    toReference(skeleton, posed, head[0]!, x, y, z)
    const ha = head[4]! + inflate, hb = head[5]! + inflate, hc = head[6]! + inflate
    const square = ((Q[0]! - head[1]!) / ha) ** 2 + ((Q[1]! - head[2]!) / hb) ** 2 + ((Q[2]! - head[3]!) / hc) ** 2
    if (square < 1) deepest = Math.max(deepest, (1 - Math.sqrt(square)) * Math.min(ha, hb, hc))
  }
  if (parts.arms) {
    const { position } = posed
    for (let c = 0; c < capsules.length; c += CAPSULE) {
      const j = capsules[c]!
      const k = capsules[c + 1]!
      const ax = position[j * 3]!, ay = position[j * 3 + 1]!, az = position[j * 3 + 2]!
      const dx = position[k * 3]! - ax, dy = position[k * 3 + 1]! - ay, dz = position[k * 3 + 2]! - az
      const length2 = dx * dx + dy * dy + dz * dz
      const s = length2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / length2)) : 0
      const radius = capsules[c + 2]! + (capsules[c + 3]! - capsules[c + 2]!) * s + inflate
      const ox = x - ax - dx * s, oy = y - ay - dy * s, oz = z - az - dz * s
      // clearly outside (past the rounding of the squares): `Math.hypot` is most of what a far point costs
      if (ox * ox + oy * oy + oz * oz > radius * radius * 1.000001) continue
      const distance = Math.hypot(ox, oy, oz)
      if (distance < radius) deepest = Math.max(deepest, radius - distance)
    }
  }
  return deepest
}

/** Points along each arm capsule `armTrunkDepths` reads, evenly from its start (the joint, which the shoulder girdle carries: not read) to its far end (read). */
export const ARM_SAMPLES = 6
const TRUNK_ONLY = { torso: true } as const
/** How many numbers `armTrunkDepths` writes for this shell. */
export const armTrunkSamples = (shell: BodyShell): number => (shell.capsules.length / CAPSULE) * ARM_SAMPLES

/**
 * How deep the skin of the arms (the shell's capsules, each grown by its radius) lies inside the same body's torso and neck, metres, at `ARM_SAMPLES` points along each capsule
 * (`out[k]`, `armTrunkSamples(shell)` of them). The resting arm presses into the trunk by the declared soft tissue (`armRestPress`): read at the reference pose it is what each
 * point of the arm may press, posed.
 */
export function armTrunkDepths(shell: BodyShell, posed: PosedSkeleton, out: Float64Array): void {
  const { capsules } = shell
  const { position } = posed
  let n = 0
  for (let c = 0; c < capsules.length; c += CAPSULE) {
    const a = capsules[c]!
    const b = capsules[c + 1]!
    for (let k = 1; k <= ARM_SAMPLES; k++) {
      const u = k / ARM_SAMPLES
      const x = position[a * 3]! + (position[b * 3]! - position[a * 3]!) * u
      const y = position[a * 3 + 1]! + (position[b * 3 + 1]! - position[a * 3 + 1]!) * u
      const z = position[a * 3 + 2]! + (position[b * 3 + 2]! - position[a * 3 + 2]!) * u
      out[n++] = depthIn(shell, posed, x, y, z, TRUNK_ONLY, capsules[c + 2]! + (capsules[c + 3]! - capsules[c + 2]!) * u)
    }
  }
}

/**
 * A point on the back at `height` (the reference height of a torso level, metres) and `across` of the half breadth toward the body's left (+) or right (-), with the outward
 * normal there, both posed in the body's frame: `out[0..2]` the point, `out[3..5]` the unit normal.
 */
export function backPoint(shell: BodyShell, posed: PosedSkeleton, height: number, across: number, out: Float64Array): void {
  const { skeleton, rings } = shell
  let r = 0
  while (r + 2 * RING < rings.length && rings[r + RING + 1]! < height) r += RING
  const y0 = rings[r + 1]!
  const y1 = rings[r + RING + 1]!
  const u = Math.max(0, Math.min(1, (height - y0) / (y1 - y0)))
  const a = rings[r + 2]! + (rings[r + RING + 2]! - rings[r + 2]!) * u
  const b = rings[r + 3]! + (rings[r + RING + 3]! - rings[r + 3]!) * u
  const cz = rings[r + 4]! + (rings[r + RING + 4]! - rings[r + 4]!) * u
  const x = across * a
  const z = cz - b * Math.sqrt(Math.max(0, 1 - across * across))
  // the ellipse's outward normal at (x, z): (x / a^2, (z - cz) / b^2), normalised
  let nx = x / (a * a)
  let nz = (z - cz) / (b * b)
  const length = Math.hypot(nx, nz)
  nx /= length
  nz /= length
  const j = rings[r]!
  toPosed(skeleton, posed, j, x, height, z, out, 0)
  // the normal turns with the joint: pose the point one centimetre out and take the difference
  toPosed(skeleton, posed, j, x + nx * 0.01, height, z + nz * 0.01, out, 3)
  for (let c = 0; c < 3; c++) out[3 + c] = (out[3 + c]! - out[c]!) / 0.01
}

/** Visits points on the posed torso, neck and head surface (`around` per ring, four heights per frustum), in the body's frame. */
export function shellPoints(shell: BodyShell, posed: PosedSkeleton, visit: (x: number, y: number, z: number) => void, around = 16): void {
  const { skeleton, rings, head } = shell
  const P = SURFACE
  for (let r = 0; r + RING < rings.length; r += RING) {
    for (let step = 0; step < 4; step++) {
      const u = step / 4
      const y = rings[r + 1]! + (rings[r + RING + 1]! - rings[r + 1]!) * u
      const a = rings[r + 2]! + (rings[r + RING + 2]! - rings[r + 2]!) * u
      const b = rings[r + 3]! + (rings[r + RING + 3]! - rings[r + 3]!) * u
      const cz = rings[r + 4]! + (rings[r + RING + 4]! - rings[r + 4]!) * u
      for (let k = 0; k < around; k++) {
        const angle = (k / around) * 2 * Math.PI
        toPosed(skeleton, posed, rings[r]!, a * Math.sin(angle), y, cz + b * Math.cos(angle), P, 0)
        visit(P[0]!, P[1]!, P[2]!)
      }
    }
  }
  for (let level = -4; level <= 4; level++) {
    const v = level / 4.5
    const scale = Math.sqrt(1 - v * v)
    for (let k = 0; k < around; k++) {
      const angle = (k / around) * 2 * Math.PI
      toPosed(skeleton, posed, head[0]!, head[1]! + head[4]! * scale * Math.sin(angle), head[2]! + head[5]! * v, head[3]! + head[6]! * scale * Math.cos(angle), P, 0)
      visit(P[0]!, P[1]!, P[2]!)
    }
  }
}
const SURFACE = new Float64Array(3)

/** Size of a bin of `frontProfile`, metres of height. */
export const PROFILE_BIN = 0.02
/** Bins of `frontProfile`: up to this many times `PROFILE_BIN` above the floor (2.6 m). */
export const PROFILE_BINS = 130

/**
 * How far in front of the body's own axis (z, its own frame) the posed torso, neck and head (and the arms, with `arms`) reach at each height, one number per `PROFILE_BIN` of height into `out`
 * (`-Infinity` where the body has nothing): two bodies face to face touch when their profiles at some height add up to the distance between their axes.
 */
export function frontProfile(shell: BodyShell, posed: PosedSkeleton, out: Float64Array, arms = false): void {
  out.fill(-Infinity)
  shellPoints(
    shell,
    posed,
    (_x, y, z) => {
      const bin = Math.floor(y / PROFILE_BIN)
      if (bin >= 0 && bin < out.length && z > out[bin]!) out[bin] = z
    },
    24,
  )
  if (!arms) return
  // the arms' capsules, their front skin along each segment (a bin's worth of steps)
  const { capsules } = shell
  const { position } = posed
  for (let c = 0; c < capsules.length; c += CAPSULE) {
    const j = capsules[c]!
    const k = capsules[c + 1]!
    const radius = capsules[c + 2]!
    for (let step = 0; step <= 8; step++) {
      const u = step / 8
      const y = position[j * 3 + 1]! + u * (position[k * 3 + 1]! - position[j * 3 + 1]!)
      const z = position[j * 3 + 2]! + u * (position[k * 3 + 2]! - position[j * 3 + 2]!) + radius
      for (let bin = Math.floor((y - radius) / PROFILE_BIN); bin <= Math.floor((y + radius) / PROFILE_BIN); bin++) if (bin >= 0 && bin < out.length && z > out[bin]!) out[bin] = z
    }
  }
}

/** The distance between the axes of two bodies face to face at which their front profiles just touch at the height where they stand out most, plus `gap`. */
export function touchingDistance(a: Float64Array, b: Float64Array, gap: number): number {
  let widest = 0
  for (let bin = 0; bin < a.length; bin++) if (a[bin]! > -Infinity && b[bin]! > -Infinity) widest = Math.max(widest, a[bin]! + b[bin]!)
  return widest + gap
}

/**
 * A point on the front of the torso at `height` (a reference height, metres) and `across` of the half breadth toward the body's left (+) or right (-), with the outward normal,
 * posed in the body's frame: `out[0..2]` the point, `out[3..5]` the unit normal (as `backPoint`, on the front of the ring).
 */
export function frontPoint(shell: BodyShell, posed: PosedSkeleton, height: number, across: number, out: Float64Array): void {
  const { skeleton, rings } = shell
  let r = 0
  while (r + 2 * RING < rings.length && rings[r + RING + 1]! < height) r += RING
  const y0 = rings[r + 1]!
  const y1 = rings[r + RING + 1]!
  const u = Math.max(0, Math.min(1, (height - y0) / (y1 - y0)))
  const a = rings[r + 2]! + (rings[r + RING + 2]! - rings[r + 2]!) * u
  const b = rings[r + 3]! + (rings[r + RING + 3]! - rings[r + 3]!) * u
  const cz = rings[r + 4]! + (rings[r + RING + 4]! - rings[r + 4]!) * u
  const x = across * a
  const z = cz + b * Math.sqrt(Math.max(0, 1 - across * across))
  let nx = x / (a * a)
  let nz = (z - cz) / (b * b)
  const length = Math.hypot(nx, nz)
  nx /= length
  nz /= length
  const j = rings[r]!
  toPosed(skeleton, posed, j, x, height, z, out, 0)
  toPosed(skeleton, posed, j, x + nx * 0.01, height, z + nz * 0.01, out, 3)
  for (let c = 0; c < 3; c++) out[3 + c] = (out[3 + c]! - out[c]!) / 0.01
}

/**
 * A point on the front half of the head's ellipsoid, with the outward normal, posed in the body's frame: `up` is the share of the half height above (+) or below (-) the
 * ellipsoid's centre (the face's mouth about -0.3, the chin's underside near -0.85), `across` the share of the half breadth toward the body's left (+) or right (-) at that
 * height. `out[0..2]` the point, `out[3..5]` the unit normal.
 */
export function headPoint(shell: BodyShell, posed: PosedSkeleton, up: number, across: number, out: Float64Array): void {
  const { skeleton, head } = shell
  const y = Math.max(-1, Math.min(1, up))
  const ring = Math.sqrt(Math.max(0, 1 - y * y))
  const x = Math.max(-1, Math.min(1, across)) * ring
  const z = Math.sqrt(Math.max(0, 1 - y * y - x * x))
  const ha = head[4]!, hb = head[5]!, hc = head[6]!
  const px = head[1]! + ha * x, py = head[2]! + hb * y, pz = head[3]! + hc * z
  let nx = x / ha, ny = y / hb, nz = z / hc
  const length = Math.hypot(nx, ny, nz)
  nx /= length
  ny /= length
  nz /= length
  const j = head[0]!
  toPosed(skeleton, posed, j, px, py, pz, out, 0)
  toPosed(skeleton, posed, j, px + nx * 0.01, py + ny * 0.01, pz + nz * 0.01, out, 3)
  for (let c = 0; c < 3; c++) out[3 + c] = (out[3 + c]! - out[c]!) / 0.01
}
