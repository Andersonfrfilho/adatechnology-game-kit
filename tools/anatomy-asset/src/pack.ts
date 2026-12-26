/**
 * Writes the anatomy asset: each piece moved into its group's frame (landmarks.ts), reduced to its share of the layer's triangle budget (reduce.ts), quantized to 16 bits in its
 * own box, and the lot written as one base64 string with a JSON header into packages/game-characters-three/src/mannequin/anatomy/asset.generated.ts.
 */
import { writeFileSync } from 'node:fs'

import type { AnatomyAsset, AnatomyChainLink, AnatomyLayer, AnatomyPiece } from '../../../packages/game-characters-three/src/mannequin/anatomy/asset-types.ts'
import type { GroupFrame, Landmarks } from './landmarks.ts'
import { inFrame } from './landmarks.ts'
import { centroid, dot, normalize, principalAxis, rotateAbout, sub, volumeOf } from './math.ts'
import type { V3 } from './math.ts'
import type { ObjMesh } from './obj.ts'
import { STACKED } from './parts.ts'
import type { GroupId, MusclePart, OrganId, OrganPart, Part } from './parts.ts'
import { fuseShells } from './fuse.ts'
import { organOverlaps } from './overlap.ts'
import { reduce } from './reduce.ts'
import { assertWhole, countFlush, isWhole, separateFlush } from './separate.ts'
import type { Deep } from './separate.ts'
import { foldsOf, unpleat } from './unpleat.ts'

/**
 * Triangles drawn per level, both sides counted (a left piece is drawn twice): the skeleton's. The cost is drawn once per body on the bench (three to seven bodies), so the level
 * stays under the skin's own count times a few (tools/shapes-bench records it).
 */

/**
 * A sided piece is drawn twice, the right one the mirror of the left: what of it crosses the midline (the parietal's sagittal edge by 7 mm, the nasal, the maxilla and the palatine by
 * 1 to 2 mm) would lie on its own mirror, facing the same way, and flicker (§13). The bone stops 1 mm short of the midline, where its twin's suture meets it.
 */
const MIDLINE_GAP = 0.001
const keepOffMidline = (positions: Float64Array): void => {
  for (let i = 0; i < positions.length; i += 3) positions[i] = Math.max(positions[i]!, MIDLINE_GAP)
}

/**
 * An intervertebral disc's rim lies flush with the rims of the vertebral bodies above and below it, which are placed by another group's scale: flush faces facing the same way
 * flicker (§13). The disc is drawn receded 3 mm into the bodies, every point of its section toward its centre in the transverse plane.
 */
const DISC_RECESS = 0.003
const recedeFromRim = (positions: Float64Array): void => {
  let cx = 0
  let cz = 0
  const n = positions.length / 3
  for (let i = 0; i < positions.length; i += 3) {
    cx += positions[i]! / n
    cz += positions[i + 2]! / n
  }
  // every point of the rim comes in by the recess, toward the centre (a scale per point: the disc's outline keeps its shape)
  for (let i = 0; i < positions.length; i += 3) {
    const dx = positions[i]! - cx
    const dz = positions[i + 2]! - cz
    const r = Math.sqrt(dx * dx + dz * dz)
    const scale = r > 2 * DISC_RECESS ? (r - DISC_RECESS) / r : 0.5
    positions[i] = cx + dx * scale
    positions[i + 2] = cz + dz * scale
  }
}

/** The organs' budget is the sum of each organ's own share (`OrganPart.triangles`, parts.ts): their meshes are far denser in some organs (the heart's wall, the diaphragm) than others. */
export const LAYER_BUDGET: Readonly<Record<Exclude<AnatomyLayer, 'organ'>, number>> = { bone: 28000, cartilage: 3000, muscle: 40000 }
/** No piece is reduced below this many triangles (or its own count, if smaller): a phalanx or a carpal keeps its shape. */
const MIN_TRIANGLES = 48
const QUANT = 65535
/** Rounds of parting and unpleating at most (the build stops if faces are still flush after them). */
const PART_ROUNDS = 6

export const SOURCE: AnatomyAsset['source'] = {
  database: 'BodyParts3D',
  release:
    '4.0 (2013-06-19); 3.0 (2011-09-15) for the latissimus dorsi, the rectus abdominis, the masseter and the temporalis, and for the lungs\' lobes, the liver, the heart\'s wall, the jejunum and the ileum, which 4.0 does not have as closed surfaces',
  tree: 'PART-OF (bones, cartilages and organs) and IS-A (muscles, the spleen), polygon reduction rate 99 %',
  url: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  attribution: 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
}

/** The share of each piece's triangles kept so the layer meets its budget (bisection on one ratio; small pieces keep at least MIN_TRIANGLES). */
const budgetOf = (counts: readonly { readonly triangles: number; readonly copies: number }[], budget: number): ((triangles: number) => number) => {
  const target = (ratio: number) => (triangles: number) => Math.min(triangles, Math.max(MIN_TRIANGLES, Math.round(triangles * ratio)))
  const drawn = (ratio: number): number => counts.reduce((sum, c) => sum + c.copies * target(ratio)(c.triangles), 0)
  let lo = 0
  let hi = 1
  for (let k = 0; k < 40; k++) {
    const m = (lo + hi) / 2
    if (drawn(m) > budget) hi = m
    else lo = m
  }
  return target(lo)
}

const round = (value: number, digits = 6): number => Number(value.toFixed(digits))
const roundV = (v: V3): V3 => [round(v[0]), round(v[1]), round(v[2])]
const finite = (values: readonly number[]): (number | null)[] => values.map((v) => (Number.isFinite(v) ? round(v) : null))

/** A piece skinned between the groups of its chain: a muscle or an organ. */
type Skinned = MusclePart | OrganPart
const isSkinned = (part: Part): part is Skinned => 'chain' in part
const isOrgan = (part: Part): part is OrganPart => part.layer === 'organ'

/** The skeleton's tree over the groups: a group's parent is the group whose joint carries it. */
const PARENT: Readonly<Partial<Record<GroupId, GroupId>>> = {
  lumbar: 'pelvis', thorax: 'lumbar', neck: 'thorax', skull: 'neck', mandible: 'skull', girdle: 'thorax', humerus: 'girdle', ulna: 'humerus', radius: 'humerus', hand: 'radius',
  femur: 'pelvis', shank: 'femur', foot: 'shank',
}
const descends = (child: GroupId, ancestor: GroupId): boolean => {
  for (let g = PARENT[child]; g; g = PARENT[g]) if (g === ancestor) return true
  return false
}
/** Where a muscle passes from group `a` to group `b`: the joint of the one that descends from the other (its frame's origin), the jaw's hinge between the skull and the mandible. */
const jointBetween = (landmarks: Landmarks, a: GroupId, b: GroupId): V3 => {
  if ((a === 'skull' && b === 'mandible') || (a === 'mandible' && b === 'skull')) return landmarks.condyle
  return descends(a, b) ? landmarks.frames[a].origin : landmarks.frames[b].origin
}
/**
 * Half the length, along the muscle, over which a vertex passes from one group to the next across a joint (a drawing choice: the muscle bends over about 6 cm about the joint,
 * as the skin of a limb does, instead of breaking at it).
 */
const BLEND = 0.03
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** The groups of the trunk's axis: a muscle whose chain stays among them bends along its own long axis (`axisSharesOf`), not by the nearest bone. */
const AXIAL: ReadonlySet<GroupId> = new Set(['pelvis', 'lumbar', 'thorax', 'neck', 'skull'])
/**
 * The share of a muscle's vertex along a chain of the trunk's axis: the muscle's own long axis (its points' principal axis), each joint of the chain where it crosses that axis,
 * and the vertex passing to the next group over BLEND each side of the joint. The abdominal wall and the back's long muscles lie far from the vertebral bodies, so the nearest bone
 * would not tell their levels apart; the spine's joints along the muscle do.
 */
const axisSharesOf = (points: readonly V3[], chain: readonly GroupId[], landmarks: Landmarks, alongSpine: boolean): Skin[] => {
  const joints = chain.slice(1).map((g, k) => jointBetween(landmarks, chain[k]!, g))
  const centre = centroid(points)
  const hint: V3 = joints.length > 1 ? sub(joints[joints.length - 1]!, joints[0]!) : sub(joints[0]!, landmarks.frames[chain[0]!].origin)
  // an organ's level is its height along the spine (the liver and the transverse colon lie across it, their own long axis would cross the joints out of order)
  const axis = alongSpine ? normalize(hint) : principalAxis(points, hint)
  const at = joints.map((j) => dot(sub(j, centre), axis))
  for (let k = 1; k < at.length; k++) if (at[k]! < at[k - 1]!) throw new Error(`muscle over ${chain.join('-')}: its joints do not follow each other along it`)
  return points.map((p): Skin => {
    const u = at.reduce((sum, a) => sum + smooth(a - BLEND, a + BLEND, dot(sub(p, centre), axis)), 0)
    const k = Math.min(at.length - 1, Math.floor(u))
    return [k, k + 1, u - k]
  })
}
/**
 * Where, between two neighbouring groups, a vertex passes from the nearer to the other, as the share of its distances `d_near / (d_near + d_other)` (0 on the near bone, 1/2 half
 * way): a vertex nearer one bone by a third or more goes with it alone, the ones about half way between bend (a drawing choice, as BLEND).
 */
const BEND_FROM = 0.3
/** The muscles that spring from the shoulder blade and then run on the humerus's shaft (the triceps's long head, from the infraglenoid tubercle down the back of the arm; the coracobrachialis, from the coracoid to the middle of the humerus's medial face; Moore, Clinically Oriented Anatomy). */
const ON_THE_SHAFT: ReadonlySet<string> = new Set(['triceps_long', 'coracobrachialis'])
/**
 * The skin of a muscle's vertex over a chain that crosses a limb joint or the jaw: the vertex goes with the bones of the chain's group it lies nearest (its origin stays on the
 * bone it springs from even where that lies past the joint along the muscle, as the adductor magnus's on the ischium below the hip, the teres major's on the scapula, the
 * iliacus's in the iliac fossa; a long flexor's tendon goes with the phalanx it lies on), and passes to the next nearest group as it nears half way between the two bones.
 */
const nearestSharesOf = (id: string, points: readonly V3[], chain: readonly GroupId[], clouds: ReadonlyMap<GroupId, readonly V3[]>, landmarks: Landmarks): Skin[] => {
  // the scapula's rim lies as near the humerus's shaft as the shaft's own muscles do, so the nearest bone cannot tell a vertex of the arm from one of the shoulder blade (the long head
  // of the triceps, from the infraglenoid tubercle down the back of the arm, was half scapula, half humerus at mid-arm, and the arm raised dragged it half way across the armpit):
  // along the fibre of a muscle of `ON_THE_SHAFT`, a vertex further down the humerus than BLEND from the joint, and further than BLEND from the scapula's own surface (the origin
  // stays on the scapula), goes with the humerus alone
  const shoulder = ON_THE_SHAFT.has(id) && chain[0] === 'girdle' && chain[1] === 'humerus' ? landmarks.frames.humerus : undefined
  const near = (p: V3, group: GroupId): number => {
    const cloud = clouds.get(group)
    if (!cloud || cloud.length === 0) throw new Error(`muscle over ${chain.join('-')}: no bone of group ${group}`)
    let best = Infinity
    for (const q of cloud) best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)
    return Math.sqrt(best)
  }
  return points.map((p): Skin => {
    const d = chain.map((g) => near(p, g))
    if (shoulder && dot(sub(p, shoulder.origin), shoulder.along) > BLEND && d[0]! > BLEND) return [1, 1, 0]
    const order = d.map((_, k) => k).sort((x, y) => d[x]! - d[y]!)
    const [first, second] = [order[0]!, order[1] ?? order[0]!]
    const pass = second === first ? 0 : 0.5 * smooth(BEND_FROM, 0.5, d[first]! / (d[first]! + d[second]!))
    return [first, second, pass]
  })
}
/**
 * The muscles that make one belly in layers about one bone and end in one tendon over the next (the three vasti of the quadriceps, over the femur to the patella; the gastrocnemius's two
 * heads, from the femur's condyles over the shank to the calcaneus by the calcaneal tendon): the share of their vertex is the same function of the distance along the limb's bones to
 * each joint for all of them (the nearest bone would tell their layers apart by a few millimetres, and the layers would slide over each other as the knee bends, §13).
 */
const SHARED_FIELD: ReadonlySet<string> = new Set(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'gastrocnemius_medial', 'gastrocnemius_lateral'])
const sharedFieldSharesOf = (points: readonly V3[], chain: readonly GroupId[], landmarks: Landmarks): Skin[] => {
  const origin = landmarks.frames[chain[0]!].origin
  const joints = chain.slice(1).map((g, k) => jointBetween(landmarks, chain[k]!, g))
  const along = sub(joints[joints.length - 1]!, origin)
  const length = Math.sqrt(dot(along, along))
  const at = joints.map((j) => dot(sub(j, origin), along) / length)
  return points.map((p): Skin => {
    const x = dot(sub(p, origin), along) / length
    const u = at.reduce((sum, a) => sum + smooth(a - BLEND, a + BLEND, x), 0)
    const k = Math.min(at.length - 1, Math.floor(u))
    return [k, k + 1, u - k]
  })
}
/**
 * The muscles that end together in one tendon on the last bone of their chain (the latissimus dorsi and the teres major, inserted side by side in the humerus's intertubercular
 * sulcus, the latissimus's tendon wrapped about the teres's; Moore, Clinically Oriented Anatomy): the share of that bone is the same function of the distance to it for both, the
 * vertex passing to the muscle's other groups over BLEND each side of BLEND from the bone (the nearest bone weighed it by the distance to the other group as well, the thorax for
 * the one, the scapula for the other, and the two tendons slid over each other as the arm swings, §13). Further from the bone, the other groups: along the muscle's own long axis
 * where they are the trunk's (the latissimus's sheet lies far from the vertebral bodies, and the nearest bone folded it on itself over the lower back, `axisSharesOf`), else the nearest.
 */
const SHARED_INSERTION: ReadonlySet<string> = new Set(['latissimus_dorsi', 'teres_major'])
const sharedInsertionSharesOf = (id: string, points: readonly V3[], chain: readonly GroupId[], clouds: ReadonlyMap<GroupId, readonly V3[]>, landmarks: Landmarks): Skin[] => {
  const last = chain.length - 1
  const rest = chain.slice(0, last)
  const bone = clouds.get(chain[last]!) ?? []
  const away = (p: V3): number => {
    let best = Infinity
    for (const q of bone) best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)
    return Math.sqrt(best)
  }
  const others =
    rest.length < 2 ? points.map((): Skin => [0, 0, 0]) : rest.every((g) => AXIAL.has(g)) ? axisSharesOf(points, rest, landmarks, false) : nearestSharesOf(id, points, rest, clouds, landmarks)
  return points.map((p, i): Skin => {
    const share = 1 - smooth(0, BLEND, away(p))
    const [a, b, w] = others[i]!
    if (share > 0) return [w > 0.5 ? b : a, last, share]
    return [a, b, w]
  })
}
/** A vertex's skin: the two groups of the chain it moves with (indices into the chain) and the weight of the second. */
type Skin = readonly [number, number, number]
/**
 * How far about a vertex its skin is averaged (a drawing choice): both faces of a thin sheet (the serratus, the rhomboids, the sternocleidomastoid, a few millimetres thick) and
 * the vertices next to each other along a seam between two groups get the same blend, so the two groups' maps, which scale differently, move them together and never fold the
 * sheet onto itself (faces folded flush flicker, §13).
 */
const SMOOTH = 0.008
const smoothSkins = (points: readonly V3[], skins: readonly Skin[], groups: number): Skin[] => {
  const cell = (p: V3): string => `${Math.floor(p[0] / SMOOTH)},${Math.floor(p[1] / SMOOTH)},${Math.floor(p[2] / SMOOTH)}`
  const grid = new Map<string, number[]>()
  points.forEach((p, i) => {
    const key = cell(p)
    const list = grid.get(key)
    if (list) list.push(i)
    else grid.set(key, [i])
  })
  const weights = new Float64Array(groups)
  return points.map((p): Skin => {
    weights.fill(0)
    const [cx, cy, cz] = p.map((x) => Math.floor(x / SMOOTH)) as [number, number, number]
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
            const q = points[j]!
            const d = Math.sqrt((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)
            if (d >= SMOOTH) continue
            const near = 1 - d / SMOOTH
            const [a, b, w] = skins[j]!
            weights[a] = weights[a]! + near * (1 - w)
            weights[b] = weights[b]! + near * w
          }
    const order = Array.from(weights.keys()).sort((x, y) => weights[y]! - weights[x]!)
    const [first, second] = [order[0]!, order[1]!]
    const sum = weights[first]! + weights[second]!
    return weights[second]! > 0 ? [first, second, weights[second]! / sum] : [first, first, 0]
  })
}
const sharesOf = (id: string, positions: Float64Array, chain: readonly GroupId[], landmarks: Landmarks, clouds: ReadonlyMap<GroupId, readonly V3[]>, organ: boolean): Skin[] => {
  const points: V3[] = []
  for (let i = 0; i < positions.length; i += 3) points.push([positions[i]!, positions[i + 1]!, positions[i + 2]!])
  if (chain.length === 1) return points.map((): Skin => [0, 0, 0])
  if (SHARED_FIELD.has(id)) return sharedFieldSharesOf(points, chain, landmarks)
  const skins = SHARED_INSERTION.has(id)
    ? sharedInsertionSharesOf(id, points, chain, clouds, landmarks)
    : chain.every((g) => AXIAL.has(g))
      ? axisSharesOf(points, chain, landmarks, organ)
      : nearestSharesOf(id, points, chain, clouds, landmarks)
  return smoothSkins(points, skins, chain.length)
}
/** The rigid change from the coordinates of frame `from` to those of frame `to`. */
const linkOf = (group: GroupId, from: GroupFrame, to: GroupFrame): AnatomyChainLink => {
  const axes = (f: GroupFrame): readonly V3[] => [f.across, f.along, f.forward]
  const rotation = axes(to).flatMap((row) => axes(from).map((col) => round(dot(row, col), 9)))
  return { group, rotation, offset: roundV(inFrame(to, from.origin)) }
}
/** The forearm's muscles turn from supination to the kit's neutral forearm with the radius: none at the radial head, all of the turn at the wrist and beyond (landmarks.ts). */
const turnForearm = (positions: Float64Array, landmarks: Landmarks): void => {
  const { centre, axis, angle, length: span } = landmarks.pronation
  for (let i = 0; i < positions.length; i += 3) {
    const p: V3 = [positions[i]!, positions[i + 1]!, positions[i + 2]!]
    const share = Math.max(0, Math.min(1, dot(sub(p, centre), axis) / span))
    if (share > 0) positions.set(rotateAbout(p, centre, axis, angle * share), i)
  }
}
const FOREARM = /^(ulna|radius|hand)$/

/** The way into the body from a point of a muscle: toward the bone nearest to it (one point of the bones kept per `BONE_STEP`, metres: a direction, not a distance). */
const BONE_STEP = 0.005
const towardBone = (bones: readonly V3[]): Deep => {
  const kept = [...new Map(bones.map((p) => [p.map((x) => Math.round(x / BONE_STEP)).join(), p])).values()]
  return (point) => {
    let best = kept[0]!
    let least = Infinity
    for (const p of kept) {
      const d = (p[0] - point[0]) ** 2 + (p[1] - point[1]) ** 2 + (p[2] - point[2]) ** 2
      if (d >= least) continue
      least = d
      best = p
    }
    return sub(best, point)
  }
}

export type PackInput = {
  readonly parts: readonly Part[]
  readonly pieces: ReadonlyMap<string, ObjMesh>
  readonly landmarks: Landmarks
  /** What ICRP 89 weighs of each organ, on the BodyParts3D man (cubic metres, cli.ts). */
  readonly organVolumes: Partial<Record<OrganId, number>>
  readonly out: string
  /** The asset's sources and attribution (default BodyParts3D's alone). */
  readonly source?: AnatomyAsset['source']
}

export const packAsset = async ({ parts, pieces, landmarks, organVolumes, out, source = SOURCE }: PackInput) => {
  const layers = [...new Set(parts.map((p) => p.layer))]
  const quota = new Map(
    layers.filter((layer): layer is Exclude<AnatomyLayer, 'organ'> => layer !== 'organ').map((layer) => {
      const own = parts.filter((p) => p.layer === layer)
      return [layer, budgetOf(own.map((p) => ({ triangles: pieces.get(p.id)!.indices.length / 3, copies: p.sided ? 2 : 1 })), LAYER_BUDGET[layer])]
    }),
  )
  // the bones of each group, as the muscles' shares measure them (the ulna and the radius apart: the ulna stays with the elbow, the radius turns about it with the hand)
  const clouds = new Map<GroupId, V3[]>()
  for (const part of parts) {
    if (part.layer !== 'bone') continue
    const positions = landmarks.moved.get(part.id) ?? pieces.get(part.id)!.positions
    const cloud = clouds.get(part.group) ?? []
    for (let i = 0; i < positions.length; i += 3) cloud.push([positions[i]!, positions[i + 1]!, positions[i + 2]!])
    clouds.set(part.group, cloud)
  }
  // a muscle modelled as shells stacked on each other is one solid before anything else (fuse.ts); its share of the budget stays the source's count, so every other piece keeps its own
  const solids = new Map(parts.filter((part) => STACKED.has(part.id)).map((part) => [part.id, fuseShells({ positions: landmarks.moved.get(part.id) ?? pieces.get(part.id)!.positions, indices: pieces.get(part.id)!.indices })]))
  /** A piece's source points where it lies, moved off the midline and from the rims, the forearm's muscles turned to the kit's neutral forearm. */
  const sourceOf = (part: Part): Float64Array => {
    const source = Float64Array.from(solids.get(part.id)?.positions ?? landmarks.moved.get(part.id) ?? pieces.get(part.id)!.positions)
    if (part.sided) keepOffMidline(source)
    if (part.id.startsWith('disc_')) recedeFromRim(source)
    if (isSkinned(part) && part.chain.some((g) => FOREARM.test(g))) turnForearm(source, landmarks)
    return source
  }
  const trianglesOf = (part: Part): number => {
    const own = pieces.get(part.id)!.indices.length / 3
    return isOrgan(part) ? Math.min(own, part.triangles) : quota.get(part.layer as Exclude<AnatomyLayer, 'organ'>)!(own)
  }
  // the muscles are reduced where they lie, all of them before any is written: the faces of one lying flush on another's are parted first (separate.ts)
  const muscles = new Map<string, Awaited<ReturnType<typeof reduce>>>()
  for (const part of parts) if (part.layer === 'muscle') muscles.set(part.id, unpleat(await reduce(sourceOf(part), solids.get(part.id)?.indices ?? pieces.get(part.id)!.indices, trianglesOf(part))))
  const sided = new Set(parts.filter((p) => p.sided).map((p) => p.id))
  /**
   * Parts the flush faces of the pieces among them (separate.ts) and undoes the pleats the pushes leave (unpleat.ts), until neither finds any; returns how many pairs it parted. Stops the
   * build at a piece that did not keep its volume, or at faces still flush.
   */
  const partFlush = (ids: readonly string[], deep?: Deep): number => {
    const volumes = ids.map((id) => volumeOf(muscles.get(id)!.positions, muscles.get(id)!.indices))
    let pairs = 0
    let left = Infinity
    for (let round = 0; round < PART_ROUNDS && (left > 0 || !ids.every((id, k) => isWhole(volumes[k]!, muscles.get(id)!))); round++) {
      const own = ids.map((id) => muscles.get(id)!)
      pairs += separateFlush(own, volumes, round === 0 ? deep : undefined)
      ids.forEach((id, k) => {
        if (sided.has(id)) keepOffMidline(own[k]!.positions)
        muscles.set(id, unpleat(own[k]!))
      })
      left = countFlush(ids.map((id) => muscles.get(id)!)) + ids.reduce((sum, id) => sum + foldsOf(muscles.get(id)!).length, 0)
    }
    if (left > 0) throw new Error(`${left} pairs of faces still flush after ${PART_ROUNDS} rounds of parting`)
    ids.forEach((id, k) => assertWhole(id, volumes[k]!, muscles.get(id)!))
    return pairs
  }
  const parted = partFlush(parts.filter((p) => p.layer === 'muscle').map((p) => p.id), towardBone([...clouds.values()].flat()))
  // the organs are reduced only after the bones and the muscles: meshoptimizer 0.18's WebAssembly simplifier gives a piece a slightly different result (0.15 mm on the
  // frontal) depending on the calls made before it, so reducing the organs first moved the skull the skeleton's skin ledger measures; this order keeps every earlier piece as it was
  let partedOrgans: number | undefined
  let sourceOverlapsMm: ReturnType<typeof organOverlaps> = {}
  const reduceOrgans = async (): Promise<void> => {
    const organs = parts.filter(isOrgan)
    for (const part of organs) muscles.set(part.id, unpleat(await reduce(sourceOf(part), pieces.get(part.id)!.indices, trianglesOf(part))))
    partedOrgans = partFlush(organs.map((p) => p.id))
    const byOrgan = new Map<string, Awaited<ReturnType<typeof reduce>>[]>()
    for (const p of organs) byOrgan.set(p.organ, [...(byOrgan.get(p.organ) ?? []), muscles.get(p.id)!])
    sourceOverlapsMm = organOverlaps(byOrgan)
  }
  const chunks: Uint8Array[] = []
  let offset = 0
  const written: AnatomyPiece[] = []
  /** The volume of each organ's drawn pieces as reduced, on the BodyParts3D man: with `organVolumes`, the share of the weighed organ the drawn surface encloses. */
  const drawnVolumes: Partial<Record<OrganId, number>> = {}
  for (const part of parts) {
    const mesh = pieces.get(part.id)!
    const frame: GroupFrame = landmarks.frames[part.group]
    const muscle = isSkinned(part) ? part : undefined
    if (isOrgan(part) && !muscles.has(part.id)) await reduceOrgans()
    const source = muscle ? new Float64Array(0) : sourceOf(part)
    // a muscle is reduced where it lies (its shares are measured on the kept vertices), a bone in its frame
    const toLocal = (world: Float64Array): Float64Array => {
      const local = new Float64Array(world.length)
      for (let i = 0; i < world.length / 3; i++) local.set(inFrame(frame, [world[i * 3]!, world[i * 3 + 1]!, world[i * 3 + 2]!]), i * 3)
      return local
    }
    const kept = muscle ? muscles.get(part.id)! : await reduce(toLocal(source), mesh.indices, trianglesOf(part))
    const shares = muscle ? sharesOf(part.id, kept.positions, muscle.chain, landmarks, clouds, isOrgan(part)) : undefined
    const reduced = muscle ? { positions: toLocal(kept.positions), indices: kept.indices } : kept
    const vertices = reduced.positions.length / 3
    if (vertices > 65535) throw new Error(`${part.id}: ${vertices} vertices, over 16-bit indices`)
    const min: [number, number, number] = [Infinity, Infinity, Infinity]
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < reduced.positions.length; i++) {
      min[i % 3] = Math.min(min[i % 3]!, reduced.positions[i]!)
      max[i % 3] = Math.max(max[i % 3]!, reduced.positions[i]!)
    }
    const box: [V3, V3] = [roundV(min), roundV(max)]
    const quantized = new Uint16Array(reduced.positions.length)
    for (let i = 0; i < reduced.positions.length; i++) {
      const lo = box[0][i % 3]
      const span = box[1][i % 3] - lo || 1
      quantized[i] = Math.max(0, Math.min(QUANT, Math.round(((reduced.positions[i]! - lo) / span) * QUANT)))
    }
    const indices = Uint16Array.from(reduced.indices)
    chunks.push(new Uint8Array(quantized.buffer), new Uint8Array(indices.buffer))
    let bytes = quantized.byteLength + indices.byteLength
    let chain: AnatomyChainLink[] | undefined
    if (muscle && shares) {
      if (muscle.chain.length > 256) throw new Error(`${part.id}: a chain of ${muscle.chain.length} groups, over 8-bit indices`)
      // per vertex two 16-bit words: the two groups (low byte, high byte), then the second's weight
      const packed = new Uint16Array(shares.length * 2)
      shares.forEach(([a, b, w], v) => {
        packed[v * 2] = a | (b << 8)
        packed[v * 2 + 1] = Math.round(Math.min(1, Math.max(0, w)) * QUANT)
      })
      chunks.push(new Uint8Array(packed.buffer))
      bytes += packed.byteLength
      chain = muscle.chain.slice(1).map((g) => linkOf(g, frame, landmarks.frames[g]))
    }
    written.push({
      id: part.id,
      name: mesh.name,
      conceptId: mesh.conceptId,
      file: part.file,
      group: part.group,
      layer: part.layer,
      sided: part.sided,
      vertices,
      triangles: indices.length / 3,
      min: box[0],
      max: box[1],
      offset,
      ...(chain ? { chain } : {}),
      ...(isOrgan(part) ? { organ: part.organ } : {}),
    })
    if (isOrgan(part) && organVolumes[part.organ] !== undefined) drawnVolumes[part.organ] = (drawnVolumes[part.organ] ?? 0) + volumeOf(kept.positions, kept.indices)
    offset += bytes
  }
  const data = Buffer.concat(chunks)
  const groups = Object.fromEntries(
    [...new Set(parts.flatMap((p) => (isSkinned(p) ? p.chain : [p.group])))].map((id) => {
      const frame = landmarks.frames[id]
      return [
        id,
        {
          refs: Object.fromEntries(Object.entries(frame.refs).map(([k, v]) => [k, round(v)])),
          ...(frame.points ? { points: Object.fromEntries(Object.entries(frame.points).map(([k, v]) => [k, roundV(v)])) } : {}),
          ...(frame.profile ? { profile: { t: frame.profile.t, across: finite(frame.profile.across), inner: finite(frame.profile.inner), front: finite(frame.profile.front), back: finite(frame.profile.back) } } : {}),
        },
      ]
    }),
  )
  const organs = Object.fromEntries(
    Object.entries(drawnVolumes).map(([organ, drawn]) => {
      const weighed = organVolumes[organ as OrganId]
      if (!weighed || !(drawn > 0)) throw new Error(`${organ}: no volume measured (${weighed}, drawn ${drawn})`)
      return [organ, { sourceVolume: round(weighed, 9), drawnVolume: round(drawn, 9) }]
    }),
  )
  const asset: AnatomyAsset = { version: 1, source, groups, pieces: written, organs, organOverlapsMm: sourceOverlapsMm, bytes: data.byteLength }
  writeFileSync(
    out,
    [
      '// GENERATED by tools/anatomy-asset (node tools/anatomy-asset/src/cli.ts --source <BodyParts3D folder>). Do not edit.',
      `// ${source.attribution} (${source.licenseUrl}). Changes: pieces selected, reduced to a triangle budget, moved into the frames of the skeleton's groups and quantized to 16 bits.`,
      "import type { AnatomyAsset } from './asset-types'",
      '',
      `export const ANATOMY_ASSET: AnatomyAsset = ${JSON.stringify(asset)}`,
      '',
      `export const ANATOMY_DATA = '${data.toString('base64')}'`,
      '',
    ].join('\n'),
  )
  const drawn = written.reduce((sum, p) => sum + p.triangles * (p.sided ? 2 : 1), 0)
  return {
    report: {
      pieces: written.length,
      flushMusclePairsParted: parted,
      flushOrganPairsParted: partedOrgans,
      sourceOverlapsMm,
      triangles: written.reduce((sum, p) => sum + p.triangles, 0),
      drawnTriangles: drawn,
      bytes: data.byteLength,
      byLayer: Object.fromEntries(layers.map((layer) => [layer, written.filter((p) => p.layer === layer).reduce((sum, p) => sum + p.triangles * (p.sided ? 2 : 1), 0)])),
      perPiece: written.map((p) => [p.id, p.triangles, pieces.get(p.id)!.indices.length / 3]),
    },
  }
}
