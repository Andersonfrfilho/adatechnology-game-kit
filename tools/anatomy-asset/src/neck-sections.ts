/**
 * Measures the neck of the BodyParts3D body (CC BY 4.0, "BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International"): the skin's
 * sections from below the neck's base up into the occiput, with the muscles that make them (the descending trapezius behind and at the sides, the sternocleidomastoids in
 * front). The record it prints last is what `anthropometry.json` (game-characters, `body.neckSections`, source BP3D) keeps.
 *
 * Run (Node 22, outside the repository's packages; the meshes are untrusted data, read by `obj.ts`), on the IS-A set (it holds the neck muscles):
 *   node tools/anatomy-asset/src/neck-sections.ts --source ~/bodyparts3d-isa/isa_BP3D_4.0_obj_99
 *
 * The neck's sections lean as its landmarks do: section `s` runs from the front at `s` of the way from the sternal notch up to the menton (the chin) round to the back at `s` of the
 * way from the cervicale (C7's spinous process) up to the skull-base joint (the occipital condyles' centre, as landmarks.ts measures it), so section 0 is the neck's base (the
 * loop ANSUR's neck base circumference follows) and the sections never cross. Along direction `d` (degrees from straight ahead, 90 to the side, 180 straight back) the section
 * lies at the height between its front's and its back's by (1 + cos d) / 2, and there the skin's distance from the line between the C7-T1 disc's centre and the skull-base joint
 * is read along `d`, the left and right sides averaged. Every distance is over the station's half breadth and half depth along `d`, sqrt((sin d x half breadth)^2 + (cos d x
 * half depth)^2), the station being the section through the laryngeal prominence (where ANSUR takes the neck circumference), its half breadth the farthest side point of the
 * section and its depth the front and the back together: a body scales the measured section by its own neck station's breadth and depth, and keeps the measured share in front
 * of the joints' line and behind it.
 */
import { join } from 'node:path'
import type { V3 } from './math.ts'
import { centroid, extreme, pointsOf, sub } from './math.ts'
import type { ObjMesh } from './obj.ts'
import { readObj } from './obj.ts'

const FILES = {
  skin: 'FJ2810',
  discC7: 'FJ3221',
  c7: 'FJ3172',
  occipital: 'FJ3309',
  manubrium: 'FJ3290',
  mandible: 'FJ3289',
  thyroid: 'FJ2808',
  trapeziusR: 'FJ1521',
  trapeziusL: 'FJ1521M',
  scmL: 'FJ1573',
  scmR: 'FJ1595',
} as const
/** Directions of the rays, every 15 degrees from straight ahead to straight back. */
const DIRECTIONS = Array.from({ length: 13 }, (_, k) => k * 15)
/** Sections, every 0.05 apart, from below the neck's base (the shoulders' top at the side, the upper back behind) up into the occiput. */
const LEVELS = Array.from({ length: 36 }, (_, k) => Number((-0.5 + k * 0.05).toFixed(2)))

type Segment = readonly [number, number, number, number]

/** The mesh cut by the horizontal plane at height `y`: segments in (x, z). */
const slice = (mesh: ObjMesh, y: number): Segment[] => {
  const out: Segment[] = []
  const p = mesh.positions
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const c = [0, 1, 2].map((k) => mesh.indices[t + k]! * 3)
    const hits: [number, number][] = []
    for (let k = 0; k < 3; k++) {
      const a = c[k]!
      const b = c[(k + 1) % 3]!
      if ((p[a + 1]! - y) * (p[b + 1]! - y) > 0 || p[a + 1] === p[b + 1]) continue
      const s = (y - p[a + 1]!) / (p[b + 1]! - p[a + 1]!)
      hits.push([p[a]! + s * (p[b]! - p[a]!), p[a + 2]! + s * (p[b + 2]! - p[a + 2]!)])
    }
    if (hits.length >= 2) out.push([hits[0]![0], hits[0]![1], hits[1]![0], hits[1]![1]])
  }
  return out
}

/** The nearest crossing of the ray from (ox, oz) along (dx, dz) with the outline. */
const ray = (segments: readonly Segment[], ox: number, oz: number, dx: number, dz: number): number => {
  let best = Number.POSITIVE_INFINITY
  for (const [ax, az, bx, bz] of segments) {
    const x1 = ax - ox
    const z1 = az - oz
    const ex = bx - ax
    const ez = bz - az
    const det = -dx * ez + dz * ex
    if (Math.abs(det) < 1e-15) continue
    const r = (-x1 * ez + z1 * ex) / det
    const s = (dx * z1 - dz * x1) / det
    if (r > 0 && s >= 0 && s <= 1 && r < best) best = r
  }
  return best
}

const sourceArg = (): string => {
  const at = process.argv.indexOf('--source')
  const value = at >= 0 ? process.argv[at + 1] : undefined
  if (!value) throw new Error('usage: neck-sections.ts --source <folder of the BodyParts3D IS-A OBJ files>')
  return value
}

const source = sourceArg()
const read = (id: string): ObjMesh => readObj(join(source, `${id}.obj`), id)
const skin = read(FILES.skin)
const UP: V3 = [0, 1, 0]
const BACK: V3 = [0, 0, -1]
const FORWARD: V3 = [0, 0, 1]

const neckJoint = centroid(pointsOf(read(FILES.discC7).positions))
const occipital = pointsOf(read(FILES.occipital).positions)
const occipitalLow = Math.min(...occipital.map((p) => p[1]))
const headJoint = centroid(occipital.filter((p) => Math.abs(p[0]) < 0.03 && p[1] < occipitalLow + 0.006))
const span = headJoint[1] - neckJoint[1]
const tOf = (y: number): number => (y - neckJoint[1]) / span
const axisAt = (t: number): readonly [number, number] => [neckJoint[0] + (headJoint[0] - neckJoint[0]) * t, neckJoint[2] + (headJoint[2] - neckJoint[2]) * t]

const c7Tip = extreme(pointsOf(read(FILES.c7).positions), BACK)
const notch = extreme(
  pointsOf(read(FILES.manubrium).positions).filter((p) => Math.abs(p[0]) < 0.006),
  [0, 1, 0.3],
)
const prominence = extreme(pointsOf(read(FILES.thyroid).positions), FORWARD)
const menton = extreme(
  pointsOf(read(FILES.mandible).positions).filter((p) => Math.abs(p[0]) < 0.01),
  [0, -1, 0],
)
const skinPoints = pointsOf(skin.positions)
const floor = Math.min(...skinPoints.map((p) => p[1]))
const stature = Math.max(...skinPoints.map((p) => p[1])) - floor

const slices = new Map<number, Segment[]>()
/** The skin cut at height `y`, kept by the tenth of a millimetre. */
const skinAt = (y: number): Segment[] => {
  const key = Math.round(y * 1e4)
  if (!slices.has(key)) slices.set(key, slice(skin, key / 1e4))
  return slices.get(key)!
}
/** The height of section `s` along `deg` (`s` of the way between the landmarks in front and behind, blended by (1 + cos d) / 2). */
const heightOf = (s: number, deg: number): number => {
  const front = notch[1] + s * (menton[1] - notch[1])
  const back = c7Tip[1] + s * (headJoint[1] - c7Tip[1])
  return back + (front - back) * ((1 + Math.cos((deg * Math.PI) / 180)) / 2)
}
/** The skin's distance from the joints' line along `deg` on section `s` (the left and right sides averaged). */
const distance = (s: number, deg: number): number => {
  const y = heightOf(s, deg)
  const [ox, oz] = axisAt(tOf(y))
  const segments = skinAt(y)
  const a = (deg * Math.PI) / 180
  return (ray(segments, ox, oz, Math.sin(a), Math.cos(a)) + ray(segments, ox, oz, -Math.sin(a), Math.cos(a))) / 2
}
/** The section's girth: the length round its points every 5 degrees (left and right alike), in three dimensions. */
const girthOf = (s: number): number => {
  const pts: V3[] = []
  for (let deg = 0; deg < 360; deg += 5) {
    const d = deg > 180 ? 360 - deg : deg
    const y = heightOf(s, d)
    const [ox, oz] = axisAt(tOf(y))
    const r = distance(s, d)
    const a = (deg * Math.PI) / 180
    pts.push([ox + Math.sin(a) * r, y, oz + Math.cos(a) * r])
  }
  return pts.reduce((sum, p, i) => sum + Math.hypot(...(sub(pts[(i + 1) % pts.length]!, p) as [number, number, number])), 0)
}
const station = (prominence[1] - notch[1]) / (menton[1] - notch[1])
/** The station's half breadth (the farthest side point of the section, rays every 2 degrees round the side, each at its own height) and half depth. */
const stationHalf = Math.max(...Array.from({ length: 51 }, (_, k) => 40 + 2 * k).map((d) => Math.sin((d * Math.PI) / 180) * distance(station, d)))
const stationHalfDepth = (distance(station, 0) + distance(station, 180)) / 2
const unit = (deg: number): number => Math.hypot(Math.sin((deg * Math.PI) / 180) * stationHalf, Math.cos((deg * Math.PI) / 180) * stationHalfDepth)

/** The farthest reach of a muscle pair from the joints' line at height `y`: to the side, ahead and behind (metres, `-` where the plane misses it). */
const reach = (meshes: readonly ObjMesh[], y: number): { side: number; front: number; back: number } => {
  const [ox, oz] = axisAt(tOf(y))
  let side = -Infinity
  let front = -Infinity
  let back = -Infinity
  for (const mesh of meshes)
    for (const [ax, az, bx, bz] of slice(mesh, y)) {
      side = Math.max(side, Math.abs(ax - ox), Math.abs(bx - ox))
      front = Math.max(front, az - oz, bz - oz)
      back = Math.max(back, oz - az, oz - bz)
    }
  return { side, front, back }
}
const r4 = (v: number): number => Number(v.toFixed(4))
const mm = (v: number): string => (Number.isFinite(v) ? (v * 1000).toFixed(1) : '-')

console.log(
  JSON.stringify({
    stature: r4(stature),
    jointsHeight: r4(span),
    station: r4(station),
    stationMm: { front: r4(distance(station, 0)), side: r4(distance(station, 90)), back: r4(distance(station, 180)), halfBreadth: r4(stationHalf), girth: r4(girthOf(station)) },
    heightsOverC7T1: { notch: r4(notch[1] - neckJoint[1]), cervicale: r4(c7Tip[1] - neckJoint[1]), prominence: r4(prominence[1] - neckJoint[1]), menton: r4(menton[1] - neckJoint[1]), headJoint: r4(span) },
  }),
)
const trapezius = [read(FILES.trapeziusL), read(FILES.trapeziusR)]
const scm = [read(FILES.scmL), read(FILES.scmR)]
console.log('s\tskin mm at ' + DIRECTIONS.join(',') + ' deg\t| at the side height: trapezius side/back mm, SCM side/front mm')
for (const s of LEVELS) {
  const y = heightOf(s, 90)
  const tr = reach(trapezius, y)
  const sc = reach(scm, y)
  console.log(`${s.toFixed(2)}\t${DIRECTIONS.map((d) => mm(distance(s, d))).join(' ')}\t| ${mm(tr.side)} ${mm(tr.back)}\t| ${mm(sc.side)} ${mm(sc.front)}`)
}

// The record `anthropometry.json` keeps (`neckSections`): on each section, the skin's distance along each direction over the station's unit along it (`unit`), so a body scales
// it by its own neck station's breadth and depth and places the sections on its own landmarks.
console.log(
  JSON.stringify({
    station: r4(station),
    s: LEVELS,
    directions: DIRECTIONS,
    radius: LEVELS.map((s) => DIRECTIONS.map((d) => r4(distance(s, d) / unit(d)))),
  }),
)
