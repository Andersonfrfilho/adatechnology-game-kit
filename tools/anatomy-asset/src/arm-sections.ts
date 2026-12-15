/**
 * Measures the upper arm of the BodyParts3D body (CC BY 4.0, "BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International") around its
 * humerus: the glenohumeral centre against the acromion, and the skin's cross-sections from above the joint down to the elbow. The table it prints is what
 * `estimates.json` (game-characters, `sections.armRest.armSections`) records as measured.
 *
 * Run (Node 22, outside the repository's packages; the meshes are untrusted data, read by `obj.ts`), on the IS-A set (it holds the arm muscles the PART-OF set lacks):
 *   node tools/anatomy-asset/src/arm-sections.ts --source ~/bodyparts3d-isa/isa_BP3D_4.0_obj_99
 *
 * Every level is a plane at right angles to the humerus (the line from the humeral head centre to the midpoint of the epicondyles), at `t` of that length from the head centre
 * (negative: above it). In the plane, from the humeral axis: the skin's distance laterally (`lateral`), medially (`medial`), in front and behind, the perimeter and the area centroid
 * of the arm's own outline (72 rays). Above the axilla the medial ray runs into the trunk: there the outline is not the arm's alone and only the lateral, front and back distances count.
 */
import { join } from 'node:path'
import type { V3 } from './math.ts'
import { band, cross, dot, extreme, length, mid, normalize, orthogonal, pointsOf, principalAxis, scale, sphereFit, sub } from './math.ts'
import type { ObjMesh } from './obj.ts'
import { readObj } from './obj.ts'

const FILES = { skin: 'FJ2810', humerus: 'FJ3262', scapula: 'FJ3279', radius: 'FJ3277' } as const
/** The muscles of the left upper arm (the IS-A set's files: the PART-OF set leaves out the deltoid, biceps and triceps) and the humerus they wrap. */
const MUSCLES = {
  deltoidAcromial: 'FJ1467M',
  deltoidClavicular: 'FJ1468M',
  deltoidSpinal: 'FJ1513M',
  bicepsShort: 'FJ1512M',
  bicepsLong: 'FJ1478M',
  tricepsLong: 'FJ1479M',
  tricepsMedial: 'FJ1480M',
  tricepsLateral: 'FJ1477M',
  coracobrachialis: 'FJ1488M',
  brachialis: 'FJ1486M',
  humerus: FILES.humerus,
} as const
const LEFT: V3 = [1, 0, 0]
const DOWN: V3 = [0, -1, 0]
const RAYS = 72
/** A medial distance this many times the lateral one has left the arm (the ray crossed the axilla into the trunk). */
const JOINED = 2.5

type Frame = { readonly origin: V3; readonly along: V3; readonly lateral: V3; readonly forward: V3 }
type Segment = readonly [number, number, number, number]

const local = (f: Frame, p: V3): V3 => {
  const d = sub(p, f.origin)
  return [dot(d, f.lateral), dot(d, f.along), dot(d, f.forward)]
}

/** The skin cut by the plane `along` = `at`: segments in (lateral, forward). */
const slice = (skin: ObjMesh, f: Frame, at: number): Segment[] => {
  const out: Segment[] = []
  const p = skin.positions
  const corner = (i: number): V3 => local(f, [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!])
  for (let t = 0; t < skin.indices.length; t += 3) {
    const c = [corner(skin.indices[t]!), corner(skin.indices[t + 1]!), corner(skin.indices[t + 2]!)]
    const hits: [number, number][] = []
    for (let k = 0; k < 3; k++) {
      const a = c[k]!
      const b = c[(k + 1) % 3]!
      if ((a[1] - at) * (b[1] - at) > 0 || a[1] === b[1]) continue
      const s = (at - a[1]) / (b[1] - a[1])
      hits.push([a[0] + s * (b[0] - a[0]), a[2] + s * (b[2] - a[2])])
    }
    if (hits.length >= 2) out.push([hits[0]![0], hits[0]![1], hits[1]![0], hits[1]![1]])
  }
  return out
}

/** The nearest crossing of the ray from the axis along (dx, dz) with the outline. */
const ray = (segments: readonly Segment[], dx: number, dz: number): number => {
  let best = Number.POSITIVE_INFINITY
  for (const [x1, z1, x2, z2] of segments) {
    const ex = x2 - x1
    const ez = z2 - z1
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
  if (!value) throw new Error('usage: arm-sections.ts --source <folder of the BodyParts3D PART-OF OBJ files>')
  return value
}

const source = sourceArg()
const read = (id: string): ObjMesh => readObj(join(source, `${id}.obj`), id)
const skin = read(FILES.skin)
const humerus = pointsOf(read(FILES.humerus).positions)
const scapula = pointsOf(read(FILES.scapula).positions)
const radius = pointsOf(read(FILES.radius).positions)

// the humerus: its head (the sphere through the medial side of its top 12 %, as landmarks.ts measures it) and the midpoint of its epicondyles
const shaft = principalAxis(humerus, DOWN)
const top = band(humerus, scale(shaft, -1), 0.88, 1)
const medialX = Math.min(...top.map((p) => p[0]))
const lateralX = Math.max(...top.map((p) => p[0]))
const head = sphereFit(top.filter((p) => p[0] < medialX + 0.45 * (lateralX - medialX)))
const end = band(humerus, scale(shaft, -1), 0, 0.1)
const across = orthogonal(LEFT, shaft)
const elbow = mid(extreme(end, scale(across, -1)), extreme(end, across))
const along = normalize(sub(elbow, head.centre))
const lateral = orthogonal(LEFT, along)
const frame: Frame = { origin: head.centre, along, lateral, forward: cross(lateral, along) }
const humerusLength = length(sub(elbow, head.centre))

// the acromion (ANSUR's acromiale): the highest point of the scapula's most lateral 15 mm
const scapulaLateral = Math.max(...scapula.map((p) => p[0]))
const acromion = extreme(
  scapula.filter((p) => p[0] > scapulaLateral - 0.015),
  [0, 1, 0],
)
const skinPoints = pointsOf(skin.positions)
const floor = Math.min(...skinPoints.map((p) => p[1]))
// the skin over the acromion: the highest skin point within 10 mm of it in the horizontal plane (ANSUR measures the acromiale on the skin)
const acromionSkin = Math.max(...skinPoints.filter((p) => Math.hypot(p[0] - acromion[0], p[2] - acromion[2]) < 0.01).map((p) => p[1]))
// the radiale (ANSUR): the top of the radial head, its highest point
const radiale = extreme(radius, [0, 1, 0])
const stature = Math.max(...skinPoints.map((p) => p[1])) - floor

const r4 = (v: number): number => Number(v.toFixed(4))
console.log(
  JSON.stringify({
    stature: r4(stature),
    humerusLength: r4(humerusLength),
    headRadius: r4(head.radius),
    acromionHeight: r4(acromion[1] - floor),
    jointHeight: r4(head.centre[1] - floor),
    jointBelowAcromion: r4(acromion[1] - head.centre[1]),
    acromionSkinHeight: r4(acromionSkin - floor),
    jointBelowAcromionSkin: r4(acromionSkin - head.centre[1]),
    radialeHeight: r4(radiale[1] - floor),
    elbowAboveRadiale: r4(elbow[1] - radiale[1]),
    acromionSkinToRadiale: r4(acromionSkin - radiale[1]),
    jointMedialOfAcromion: r4(acromion[0] - head.centre[0]),
    elbowHeight: r4(elbow[1] - floor),
  }),
)
const muscles = Object.values(MUSCLES).map(read)
const humerusMesh = muscles[muscles.length - 1]!
/** The humeral shaft's centre at a level (the middle of its outline's extents), lateral and forward of the head-to-elbow line. */
const shaftCentre = (at: number): readonly [number, number] => {
  let x0 = Infinity
  let x1 = -Infinity
  let z0 = Infinity
  let z1 = -Infinity
  for (const [a, b, c, d] of slice(humerusMesh, frame, at)) {
    x0 = Math.min(x0, a, c)
    x1 = Math.max(x1, a, c)
    z0 = Math.min(z0, b, d)
    z1 = Math.max(z1, b, d)
  }
  return [(x0 + x1) / 2, (z0 + z1) / 2]
}
/** The farthest the muscles (and the humerus) reach from the axis at a level, along each of the four directions of the plane. */
const muscleExtents = (at: number): { readonly lateral: number; readonly medial: number; readonly front: number; readonly back: number } => {
  let lateral = 0
  let medial = 0
  let front = 0
  let back = 0
  for (const mesh of muscles)
    for (const [x1, z1, x2, z2] of slice(mesh, frame, at)) {
      lateral = Math.max(lateral, x1, x2)
      medial = Math.max(medial, -x1, -x2)
      front = Math.max(front, z1, z2)
      back = Math.max(back, -z1, -z2)
    }
  return { lateral, medial, front, back }
}
console.log('t\tmuscleLateral\tmuscleMedial\tmuscleFront\tmuscleBack\tshaftLateral\tshaftForward   (the muscles and the humerus, over the humerus length)')
for (let i = -4; i <= 20; i++) {
  const t = i * 0.05
  const e = muscleExtents(t * humerusLength)
  console.log([t.toFixed(2), ...[e.lateral, e.medial, e.front, e.back, ...shaftCentre(t * humerusLength)].map((v) => (Number.isFinite(v) ? r4(v / humerusLength).toFixed(4) : '-'))].join('\t'))
}
console.log('t\tlateral\tmedial\tfront\tback\tperimeter\tcentroidLateral\tcentroidForward\tjoined   (lengths over the humerus length)')
for (let i = -4; i <= 20; i++) {
  const t = i * 0.05
  const segments = slice(skin, frame, t * humerusLength)
  const lat = ray(segments, 1, 0)
  const med = ray(segments, -1, 0)
  const front = ray(segments, 0, 1)
  const back = ray(segments, 0, -1)
  const joined = !(med < JOINED * lat)
  let perimeter = 0
  let area = 0
  let cx = 0
  let cz = 0
  if (!joined) {
    const pts: [number, number][] = []
    for (let k = 0; k < RAYS; k++) {
      const a = (2 * Math.PI * k) / RAYS
      const r = ray(segments, Math.cos(a), Math.sin(a))
      pts.push([r * Math.cos(a), r * Math.sin(a)])
    }
    for (let k = 0; k < RAYS; k++) {
      const [x1, z1] = pts[k]!
      const [x2, z2] = pts[(k + 1) % RAYS]!
      const w = x1 * z2 - x2 * z1
      area += w / 2
      cx += ((x1 + x2) * w) / 6
      cz += ((z1 + z2) * w) / 6
      perimeter += Math.hypot(x2 - x1, z2 - z1)
    }
    cx /= area
    cz /= area
  }
  const n = (v: number): string => (Number.isFinite(v) ? r4(v / humerusLength).toFixed(4) : '-')
  console.log([t.toFixed(2), n(lat), n(med), n(front), n(back), joined ? '-' : n(perimeter), joined ? '-' : n(cx), joined ? '-' : n(cz), joined ? 'yes' : 'no'].join('\t'))
}

// The record `anthropometry.json` keeps (`armSections`): from the joint centre to the elbow, the skin's distance from the joint line laterally (the skin, at every level) and
// medially. Where the arm hangs against the trunk (the medial ray runs into it) the medial skin is the muscles' medial reach plus the medial subcutaneous layer measured where the
// arm hangs free (the mean of skin less muscle over `FREE`). `shaftLateral`: the humeral shaft's centre lateral of the joint line.
const FREE = [0.7, 0.75, 0.8] as const
const medialLayer = FREE.reduce((sum, t) => sum + ray(slice(skin, frame, t * humerusLength), -1, 0) - muscleExtents(t * humerusLength).medial, 0) / FREE.length
const t: number[] = []
const lateralOut: number[] = []
const medialOut: number[] = []
const fromSkin: boolean[] = []
const shaftOut: number[] = []
for (let i = 0; i <= 20; i++) {
  const at = i * 0.05
  const segments = slice(skin, frame, at * humerusLength)
  const lat = ray(segments, 1, 0)
  const med = ray(segments, -1, 0)
  const free = med < JOINED * lat
  t.push(r4(at))
  lateralOut.push(r4(lat / humerusLength))
  medialOut.push(r4((free ? med : muscleExtents(at * humerusLength).medial + medialLayer) / humerusLength))
  fromSkin.push(free)
  shaftOut.push(r4(shaftCentre(at * humerusLength)[0] / humerusLength))
}
console.log(
  JSON.stringify({
    jointBelowAcromionOfUpperArm: r4((acromionSkin - head.centre[1]) / humerusLength),
    elbowAboveRadialeOfUpperArm: r4((elbow[1] - radiale[1]) / humerusLength),
    medialLayerOfUpperArm: r4(medialLayer / humerusLength),
    t,
    lateral: lateralOut,
    medial: medialOut,
    medialFromSkin: fromSkin,
    shaftLateral: shaftOut,
  }),
)
