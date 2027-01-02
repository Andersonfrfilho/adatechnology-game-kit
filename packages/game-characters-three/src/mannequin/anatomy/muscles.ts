import { muscleScaleOf } from '@adatechnology/game-characters'
import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../../three'
import type { AnatomyChainLink, AnatomyPiece } from './asset-types'
import type { AnatomyMeshInfo, AnatomyPieceInfo, LoadedAnatomy } from './build'
import type { LowerFold } from './fold'
import { neckSharesOf } from './neck-base'
import type { NeckShares } from './neck-base'
import { placeInto, registerGroups } from './register'
import type { GroupMap } from './register'
import { separateSheets } from './separate'
import { settleUnderSkin } from './settle'
import type { RestSkin } from './rest-skin'

/**
 * The muscle level (spec 027, niveis-musculos-orgaos.md): BodyParts3D's muscles on the body, one mesh for all of them (one draw call), skinned to the joints each one crosses.
 *
 * A muscle is not a rigid piece under one joint like a bone: each of its vertices is placed and moved between two groups of its chain (pack.ts chose them per vertex: the bones it
 * lies nearest, or for the trunk's muscles the levels of the spine along it), so the biceps bends at the elbow and the shoulder, the gastrocnemius at the knee and the ankle, and
 * a finger flexor's tendon goes with its finger. Each frame a vertex goes where both joints would take it,
 * weighed by its share: `p = lerp(J_a(p0), J_b(p0), w)` with `J(p0) = position + R (p0 - reference)`, the joint's posed centre and orientation, the same move the joint's node
 * gives the bones (linear blend skinning). Nothing is a fixed offset: a skeleton whose joint centres move (the shoulder's, say) moves the muscles with them.
 *
 * The muscles take the bones' registration with the limbs thickened by the body's muscle (`muscleScaleOf`: sex, age, muscularity) and capped by the limb's skin (register.ts).
 */
export type MusclesBuilt = {
  readonly mesh: THREE_NS.Mesh
  setVisible(visible: boolean): void
  /** Moves the vertices with the posed skeleton (only while shown): no allocation, no Math.hypot, no Vector3 calls. */
  follow(posed: pure.PosedSkeleton): void
  /** Moves the rest points by `depth` times the layer's breathing offsets (the organs' lungs and diaphragm; nothing for the muscles). Not per frame: once per change. */
  setBreath(depth: number): void
}

/** A piece placed on the body at rest, before it is skinned: its rest points (`rest`, the body's frame) and, per vertex, its two groups and the second's weight. */
export type PlacedPiece = {
  readonly piece: AnatomyPiece
  readonly rest: Float32Array
  readonly triangles: Uint16Array
  readonly first: Uint8Array
  readonly second: Uint8Array
  readonly weight: Float32Array
}

/** What makes a layer of pieces skinned to the joints (the muscles, the organs): the maps that place it and what it does with its pieces once placed. */
export type SkinnedLayer = {
  /** False for a layer nobody sees (the surfaces a bullet is compared with): its flush sheets stay flush, and the slowest step of the build is not made. */
  readonly parted?: boolean
  readonly layer: 'muscle' | 'organ'
  readonly maps: Readonly<Record<string, GroupMap>>
  /** Whether a piece is drawn on this body (an organ of the other sex is not). */
  readonly include?: (piece: AnatomyPiece) => boolean
  /** The lower trunk's fold (mannequin.ts `skinLower`): the vertices the pelvis and the hips hold go where the skin goes there. */
  readonly lowerFold?: LowerFold
  /** The skin the layer settles under. */
  readonly restSkin?: RestSkin
  /** The shares of the neck's and the head's turn at each height of the neck and the trunk's top (neck-base.ts). */
  readonly neckShares?: NeckShares
  /** Changes the placed rest points before they are skinned (the organs' scale to their reference mass). */
  readonly adjust?: (placed: readonly PlacedPiece[]) => void
  /**
   * Puts back what parting the flush sheets changed (after `separateSheets`, before the mesh is made): the organs' volumes to their reference mass, since the face behind goes 2 mm
   * into its organ. `positions` are the parted rest points of the whole layer, `pieces` the triangles of each piece in `indices`.
   */
  readonly refit?: (positions: Float32Array, indices: readonly number[], pieces: readonly AnatomyPieceInfo[]) => void
  /** A colour per piece, as a vertex colour (linear RGB): the organs' tissues in one draw. */
  readonly colorOf?: (piece: AnatomyPiece) => readonly [number, number, number]
  /** Per piece, the offset of each rest point at a full breath (metres, the body's frame), or nothing. */
  readonly breathOf?: (placed: PlacedPiece) => Float32Array | undefined
}

const QUANT = 65535
/** Under the hip joint, how deep under the skin (metres) a muscle still takes the whole of the lower trunk's fold, and from where on it takes none (see `foldLeft`). */
const FOLD_WHOLE = 0.01
const FOLD_NONE = 0.03
/** The cosine of the hip's bend (35 degrees) up to which every muscle takes the whole fold. */
const FOLD_STEP_FROM = 0.82
/** 0 to 1 with no slope at either end. */
const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}
/**
 * How superficial each sheet muscle lies against the ones it lies on, 1 the deepest layer: the layers of the back (Moore, Clinically Oriented Anatomy: the trapezius and the latissimus
 * superficial, the rhomboids, the levator scapulae and the splenius under them, the serratus anterior on the ribs and
 * the erector spinae by the spine under them all), of the thigh's adductors (longus, brevis, magnus from front to
 * back), of the hamstrings (the semitendinosus over the semimembranosus) and of the masseter. A muscle not here, or two of one layer, part by which lies behind (separate.ts).
 */
const LAYER_DEPTH: Readonly<Record<string, number>> = {
  trapezius_descending: 4, trapezius_transverse: 4, trapezius_ascending: 4, latissimus_dorsi: 4, pectoralis_major_clavicular: 4, pectoralis_major_sternocostal: 4, pectoralis_major_abdominal: 4,
  deltoid_clavicular: 4, deltoid_acromial: 4, deltoid_spinal: 4, sternocleidomastoid: 4, external_oblique: 4, semitendinosus: 4, adductor_longus: 4, masseter_superficial: 4,
  rhomboid_major: 3, rhomboid_minor: 3, levator_scapulae: 3, splenius_capitis: 3, semimembranosus: 3, adductor_brevis: 3, masseter_deep: 3,
  serratus_anterior: 2, adductor_magnus: 2,
  iliocostalis_lumborum: 2, iliocostalis_thoracis: 2, longissimus_thoracis: 2,
}
const rightOf = (joint: string): string => (joint.endsWith('L') ? `${joint.slice(0, -1)}R` : joint)
/**
 * The joint a group's muscle vertices move with: the radius's the forearm's twist joint (the radius turns about the ulna with the hand, as the forearm's skin does), every other
 * group's its own (the ulna's the elbow: the ulna does not turn in pronation, so the triceps's insertion on the olecranon stays where it is).
 */
const skinJointOf = (group: string, map: GroupMap): string => (group === 'radius' ? 'forearmL' : map.joint)

export const buildMuscles = (THREE: Three, skeleton: pure.Skeleton, root: THREE_NS.Object3D, material: THREE_NS.Material, loaded: LoadedAnatomy, lowerFold?: LowerFold, restSkin?: RestSkin): MusclesBuilt =>
  buildSkinned(THREE, skeleton, root, material, loaded, { layer: 'muscle', maps: registerGroups(skeleton, loaded.asset, muscleScaleOf(skeleton.measures)), lowerFold, restSkin, neckShares: neckSharesOf(skeleton, restSkin) })

/** Registered rest vertices, also used for partial exposures on the crowd. */
export function placeSkinnedPieces({ asset, data }: LoadedAnatomy, spec: Pick<SkinnedLayer, 'maps' | 'layer' | 'include'>): PlacedPiece[] {
  const { maps, layer } = spec
  const placedPieces: PlacedPiece[] = []
  const placed = new Float32Array(6)
  const coords = new Float64Array(3)
  /** A point of the first group's frame in the frame of the chain's link (or the first group's own). */
  const inLink = (link: AnatomyChainLink | undefined, a: number, t: number, f: number): void => {
    if (!link) {
      coords[0] = a
      coords[1] = t
      coords[2] = f
      return
    }
    const r = link.rotation
    coords[0] = r[0]! * a + r[1]! * t + r[2]! * f + link.offset[0]
    coords[1] = r[3]! * a + r[4]! * t + r[5]! * f + link.offset[1]
    coords[2] = r[6]! * a + r[7]! * t + r[8]! * f + link.offset[2]
  }
  for (const piece of asset.pieces) {
    if (piece.layer !== layer || (spec.include && !spec.include(piece))) continue
    const chain = piece.chain
    // a muscle spans two groups at least; an organ may stay in one (the brain in the skull)
    if (!chain || (layer === 'muscle' && chain.length === 0)) throw new Error(`anatomy: ${layer} "${piece.id}" has no chain`)
    const groups = [piece.group, ...chain.map((link) => link.group)]
    const links: readonly (AnatomyChainLink | undefined)[] = [undefined, ...chain]
    const groupMaps = groups.map((g) => {
      const map = maps[g]
      if (!map) throw new Error(`anatomy: no map for group "${g}"`)
      return map
    })
    const q = new Uint16Array(data.buffer, data.byteOffset + piece.offset, piece.vertices * 3)
    const triangles = new Uint16Array(data.buffer, data.byteOffset + piece.offset + piece.vertices * 6, piece.triangles * 3)
    const skin = new Uint16Array(data.buffer, data.byteOffset + piece.offset + piece.vertices * 6 + piece.triangles * 6, piece.vertices * 2)
    const span = [piece.max[0] - piece.min[0], piece.max[1] - piece.min[1], piece.max[2] - piece.min[2]] as const
    const rest = new Float32Array(piece.vertices * 3)
    const first = new Uint8Array(piece.vertices)
    const second = new Uint8Array(piece.vertices)
    const weight = new Float32Array(piece.vertices)
    for (let v = 0; v < piece.vertices; v++) {
      const a = piece.min[0] + (q[v * 3]! / QUANT) * span[0]
      const t = piece.min[1] + (q[v * 3 + 1]! / QUANT) * span[1]
      const f = piece.min[2] + (q[v * 3 + 2]! / QUANT) * span[2]
      const ka = skin[v * 2]! & 255
      const kb = skin[v * 2]! >> 8
      const w = skin[v * 2 + 1]! / QUANT
      inLink(links[ka], a, t, f)
      placeInto(groupMaps[ka]!, coords[0]!, coords[1]!, coords[2]!, placed, 0)
      inLink(links[kb], a, t, f)
      placeInto(groupMaps[kb]!, coords[0]!, coords[1]!, coords[2]!, placed, 3)
      for (let c = 0; c < 3; c++) rest[v * 3 + c] = placed[c]! + (placed[3 + c]! - placed[c]!) * w
      first[v] = ka
      second[v] = kb
      weight[v] = w
    }
    placedPieces.push({ piece, rest, triangles, first, second, weight })
  }
  return placedPieces
}

/** A layer of pieces skinned to the joints, one mesh for the body (the muscles above; the organs, organs.ts). */
export const buildSkinned = (THREE: Three, skeleton: pure.Skeleton, root: THREE_NS.Object3D, material: THREE_NS.Material, loaded: LoadedAnatomy, spec: SkinnedLayer): MusclesBuilt => {
  const { maps, layer, lowerFold, restSkin, neckShares } = spec
  const { index, reference } = skeleton
  const jointIndex = (joint: string): number => {
    const i = index.get(joint)
    if (i === undefined) throw new Error(`anatomy: no joint "${joint}"`)
    return i
  }
  const positions: number[] = []
  const indices: number[] = []
  const jointA: number[] = []
  const jointB: number[] = []
  const weights: number[] = []
  const colors: number[] = []
  const breaths: number[] = []
  let breathes = false
  const pieces: AnatomyPieceInfo[] = []
  const owner: number[] = []
  const depths: number[] = []
  const placedPieces = placeSkinnedPieces(loaded, spec)
  spec.adjust?.(placedPieces)
  for (const placedPiece of placedPieces) {
    const { piece, rest, triangles, first, second, weight } = placedPiece
    const groups = [piece.group, ...(piece.chain ?? []).map((link) => link.group)]
    const groupMaps = groups.map((g) => maps[g]!)
    const color = spec.colorOf?.(piece)
    const breath = spec.breathOf?.(placedPiece)
    if (breath) breathes = true
    const sides: readonly ('L' | 'R')[] = piece.sided ? ['L', 'R'] : ['L']
    for (const side of sides) {
      const mirror = side === 'R' ? -1 : 1
      const joints = groups.map((g, i) => {
        const joint = skinJointOf(g, groupMaps[i]!)
        return jointIndex(side === 'R' ? rightOf(joint) : joint)
      })
      const base = positions.length / 3
      for (let v = 0; v < piece.vertices; v++) {
        positions.push(rest[v * 3]! * mirror, rest[v * 3 + 1]!, rest[v * 3 + 2]!)
        jointA.push(joints[first[v]!]!)
        jointB.push(joints[second[v]!]!)
        weights.push(weight[v]!)
        owner.push(depths.length)
        if (color) colors.push(color[0], color[1], color[2])
        breaths.push(breath ? breath[v * 3]! * mirror : 0, breath ? breath[v * 3 + 1]! : 0, breath ? breath[v * 3 + 2]! : 0)
      }
      depths.push(LAYER_DEPTH[piece.id] ?? Number.NaN)
      const start = indices.length
      for (let k = 0; k < triangles.length; k += 3) {
        if (mirror > 0) indices.push(base + triangles[k]!, base + triangles[k + 1]!, base + triangles[k + 2]!)
        else indices.push(base + triangles[k]!, base + triangles[k + 2]!, base + triangles[k + 1]!)
      }
      pieces.push({ id: piece.id, name: piece.name, conceptId: piece.conceptId, group: piece.group, side: piece.sided ? side : null, start, count: triangles.length })
    }
  }
  // the sheets this body's registration left under a millimetre apart go 2 mm apart, once here (§13), so the pose never brings them flush
  const parted = Float32Array.from(positions)
  const part = (): void => {
    const centroids = new Float32Array(depths.length * 3)
    const counts = new Uint32Array(depths.length)
    owner.forEach((o, v) => {
      counts[o]!++
      for (let c = 0; c < 3; c++) centroids[o * 3 + c] = centroids[o * 3 + c]! + parted[v * 3 + c]!
    })
    centroids.forEach((sum, k) => (centroids[k] = sum / counts[Math.floor(k / 3)]!))
    separateSheets({ positions: parted, indices, owner, centroids, depths })
  }
  if (spec.parted !== false) part()
  if (spec.parted !== false) spec.refit?.(parted, indices, pieces)
  // where the body's skin is shallower than the anatomy measured, the layer then settles under it (settle.ts); the lower trunk's fold, which places its own vertices by the skin's, takes
  // the points where the registration put them and the settling rides on top of it (`settled`, below)
  const unsettled = Float32Array.from(parted)
  /** How deep under the nearest skin each vertex lies (metres, no more than settle.ts looks for). */
  const depth = new Float32Array(owner.length)
  if (restSkin) {
    // the skin a vertex settles under is the skin of the joints it moves with, their parents and their children: not a hand's that hangs by the thigh at rest
    const above = (x: number, y: number): boolean => {
      for (let k = x; k >= 0; k = skeleton.parent[k]!) if (k === y) return true
      return false
    }
    // a twist joint right between the two (the forearm's, one or two joints from the vertex's) turns the skin it carries, the skin below it, about the limb's line while the bones' muscles stay
    const twisted = (x: number, y: number): boolean => {
      let steps = 0
      for (let k = x; k >= 0 && k !== y; k = skeleton.parent[k]!, steps++) if (skeleton.defs[k]!.kind === 'twist') return steps <= 1
      return false
    }
    const relationOf = (o: number, j: number): 0 | 1 | 2 => (above(o, j) ? (twisted(o, j) ? 2 : 1) : above(j, o) ? 1 : 0)
    const owners = restSkin.owners.map((name) => index.get(name) ?? -1)
    const relations = new Map<number, (0 | 1 | 2)[]>()
    settleUnderSkin(parted, restSkin, (v, piece) => {
      const key = jointA[v]! * 4096 + jointB[v]!
      let row = relations.get(key)
      if (!row) {
        row = owners.map((o): 0 | 1 | 2 => (o < 0 ? 1 : (Math.max(relationOf(o, jointA[v]!), relationOf(o, jointB[v]!)) as 0 | 1 | 2)))
        relations.set(key, row)
      }
      return row[piece]!
    }, (u, v) => jointA[u] === jointA[v] || jointA[u] === jointB[v] || jointB[u] === jointA[v] || jointB[u] === jointB[v], depth, (deep, over) => depths[owner[deep]!]! < depths[owner[over]!]!)
    // the settling squeezes the layers a little nearer: parted again
    part()
  }
  const settled = Float32Array.from(parted, (x, k) => x - unsettled[k]!)
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.Float32BufferAttribute(parted, 3)
  position.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setIndex(positions.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(indices, 1) : new THREE.Uint16BufferAttribute(indices, 1))
  if (spec.colorOf) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const normal = geometry.getAttribute('normal') as THREE_NS.BufferAttribute | undefined
  if (!normal) throw new Error(`anatomy: the ${layer} layer has no normals`)
  normal.setUsage(THREE.DynamicDrawUsage)
  const restPositions = Float32Array.from(position.array as Float32Array)
  /** The rest points with no breath, and each one's offset at a full breath (only for a layer that breathes). */
  const basePositions = breathes ? Float32Array.from(restPositions) : undefined
  const breathOffsets = breathes ? Float32Array.from(breaths) : undefined
  const restNormals = Float32Array.from(normal.array as Float32Array)
  const a = Uint16Array.from(jointA)
  const b = Uint16Array.from(jointB)
  const w = Float32Array.from(weights)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = `${layer}:body`
  mesh.userData.anatomy = { joint: 'body', layer, pieces } satisfies AnatomyMeshInfo
  // the vertices move with the pose anywhere about the body: the rest bounds do not hold them, and one mesh for the body is never worth culling apart from it
  mesh.frustumCulled = false
  root.add(mesh)
  // ---- the joints the muscles move with: a joint's node stands at its reference centre with no turn at rest (mannequin.ts), as the bones' pieces assume
  // the vertices the pelvis's and the hips' joints hold, in the pelvis's own region, go where the lower trunk's skin goes there (mannequin.ts `skinLower`), which folds about the hips' side
  // axis instead of blending the two joints: each such vertex takes the fold's place for the joints of the trunk (the pelvis and the hips) and blends it with the other joint, if it has one
  const trunkJoints = new Set(['pelvis', 'hipL', 'hipR'].map(jointIndex))
  const wanted = new Uint8Array(w.length)
  /** Per vertex, bit 0: its first joint is of the trunk and has a share, bit 1: so is its second. */
  const trunkShare = new Uint8Array(w.length)
  for (let v = 0; v < w.length; v++) {
    trunkShare[v] = (trunkJoints.has(a[v]!) && w[v]! < 1 ? 1 : 0) | (trunkJoints.has(b[v]!) && w[v]! > 0 ? 2 : 0)
    wanted[v] = trunkShare[v] ? 1 : 0
  }
  const hipL = jointIndex('hipL')
  const hipR = jointIndex('hipR')
  const folded = lowerFold?.attach(unsettled, wanted)
  // the fold has a step at the crotch ring (the skin under it is the thigh's, turning whole with the hip; over it the trunk's, held): the skin's own rings span it, but a muscle in the deep
  // of the thigh crosses that height whole, and the adductor longus tore there with the hip at 100 degrees. So under the hip joint the fold is the skin's and what lies just under it, and
  // the deep goes with its joints, the more the further the hip bends (the step is the angle's: up to FOLD_STEP_FROM, a walk's, it is small and the sheets stay in the order they lie in)
  const hipHeight = reference[hipL * 3 + 1]!
  const crotchHeight = skeleton.measures.crotchHeight
  /** How much of the fold each vertex leaves to its joints with its hip bent all the way. */
  const foldLeft = Float32Array.from(depth, (d, v) => ease((d - FOLD_WHOLE) / (FOLD_NONE - FOLD_WHOLE)) * ease((hipHeight - unsettled[v * 3 + 1]!) / (hipHeight - crotchHeight)))
  const slotOf = folded?.slot ?? new Int32Array(w.length).fill(-1)
  const foldOut = folded?.out ?? new Float32Array(0)
  const pelvis = jointIndex('pelvis')
  const thoracic = jointIndex('thoracic')
  const neck = jointIndex('neck')
  const head = jointIndex('head')
  // at the neck and the trunk's top each vertex takes the shares of the neck's and the head's turn its height has (neck-base.ts), out of the weight it has on the thorax's and the neck's
  // joints: what it passes to the neck's (negative: takes from it) and to the head's, both from the thorax's; the weight on a third joint (the clavicle's, the head's own) stays
  const toNeck = new Float32Array(w.length)
  const toHead = new Float32Array(w.length)
  if (neckShares)
    for (let v = 0; v < w.length; v++) {
      const onNeck = (a[v] === neck ? 1 - w[v]! : 0) + (b[v] === neck ? w[v]! : 0)
      const onBoth = onNeck + (a[v] === thoracic ? 1 - w[v]! : 0) + (b[v] === thoracic ? w[v]! : 0)
      const height = restPositions[v * 3 + 1]!
      toHead[v] = onBoth * neckShares.head(height)
      toNeck[v] = onBoth * (1 - neckShares.head(height)) * neckShares.neck(height) - onNeck
    }
  const used = Int32Array.from(new Set([...a, ...b, thoracic, neck, head, ...(folded ? [pelvis, hipL, hipR] : [])]))
  /** Per joint, this frame: its rotation (3 x 3 row-major), then its translation. */
  const frame = new Float64Array(skeleton.count * 12)
  /** Per side (left, right), this frame: 0 with the hip bent up to FOLD_STEP_FROM, 1 from a right angle on. */
  const bent = new Float64Array(2)
  const out = position.array as Float32Array
  const pelvisX = reference[pelvis * 3]!
  const pelvisY = reference[pelvis * 3 + 1]!
  const pelvisZ = reference[pelvis * 3 + 2]!
  const outNormal = normal.array as Float32Array
  let visible = true
  return {
    mesh,
    setVisible(shown) {
      visible = shown
      mesh.visible = shown
      folded?.setActive(shown)
    },
    setBreath(depth) {
      if (!basePositions || !breathOffsets) return
      for (let i = 0; i < restPositions.length; i++) restPositions[i] = basePositions[i]! + breathOffsets[i]! * depth
    },
    follow(posed) {
      if (!visible) return
      const { orientation, position: at } = posed
      for (let k = 0; k < used.length; k++) {
        const j = used[k]!
        const x = orientation[j * 4]!
        const y = orientation[j * 4 + 1]!
        const z = orientation[j * 4 + 2]!
        const qw = orientation[j * 4 + 3]!
        const o = j * 12
        frame[o] = 1 - 2 * (y * y + z * z)
        frame[o + 1] = 2 * (x * y - z * qw)
        frame[o + 2] = 2 * (x * z + y * qw)
        frame[o + 3] = 2 * (x * y + z * qw)
        frame[o + 4] = 1 - 2 * (x * x + z * z)
        frame[o + 5] = 2 * (y * z - x * qw)
        frame[o + 6] = 2 * (x * z - y * qw)
        frame[o + 7] = 2 * (y * z + x * qw)
        frame[o + 8] = 1 - 2 * (x * x + y * y)
        // translation: the joint's posed centre less its turned reference centre
        const cx = reference[j * 3]!
        const cy = reference[j * 3 + 1]!
        const cz = reference[j * 3 + 2]!
        frame[o + 9] = at[j * 3]! - (frame[o]! * cx + frame[o + 1]! * cy + frame[o + 2]! * cz)
        frame[o + 10] = at[j * 3 + 1]! - (frame[o + 3]! * cx + frame[o + 4]! * cy + frame[o + 5]! * cz)
        frame[o + 11] = at[j * 3 + 2]! - (frame[o + 6]! * cx + frame[o + 7]! * cy + frame[o + 8]! * cz)
      }
      const count = w.length
      const fp = pelvis * 12
      const ft = thoracic * 12
      const fn = neck * 12
      const fh = head * 12
      for (let k = 0; k < 2; k++) {
        // the cosine between the pelvis's and the thigh's long axes (the middle columns of their rotations), eased in numbers: no call, no boxed number
        const h = (k === 0 ? hipL : hipR) * 12
        const cosine = frame[fp + 1]! * frame[h + 1]! + frame[fp + 4]! * frame[h + 4]! + frame[fp + 7]! * frame[h + 7]!
        const t = Math.min(1, Math.max(0, 1 - cosine / FOLD_STEP_FROM))
        bent[k] = t * t * (3 - 2 * t)
      }
      const bentL = bent[0]!
      const bentR = bent[1]!
      for (let v = 0; v < count; v++) {
        const i = v * 3
        const ox = restPositions[i]!
        const oy = restPositions[i + 1]!
        const oz = restPositions[i + 2]!
        const nx = restNormals[i]!
        const ny = restNormals[i + 1]!
        const nz = restNormals[i + 2]!
        const fa = a[v]! * 12
        const fb = b[v]! * 12
        const s = w[v]!
        const r = 1 - s
        // the two joints' rotations, blended (the weights sum to one), then the point and the normal through them
        const m0 = frame[fa]! * r + frame[fb]! * s
        const m1 = frame[fa + 1]! * r + frame[fb + 1]! * s
        const m2 = frame[fa + 2]! * r + frame[fb + 2]! * s
        const m3 = frame[fa + 3]! * r + frame[fb + 3]! * s
        const m4 = frame[fa + 4]! * r + frame[fb + 4]! * s
        const m5 = frame[fa + 5]! * r + frame[fb + 5]! * s
        const m6 = frame[fa + 6]! * r + frame[fb + 6]! * s
        const m7 = frame[fa + 7]! * r + frame[fb + 7]! * s
        const m8 = frame[fa + 8]! * r + frame[fb + 8]! * s
        out[i] = m0 * ox + m1 * oy + m2 * oz + frame[fa + 9]! * r + frame[fb + 9]! * s
        out[i + 1] = m3 * ox + m4 * oy + m5 * oz + frame[fa + 10]! * r + frame[fb + 10]! * s
        out[i + 2] = m6 * ox + m7 * oy + m8 * oz + frame[fa + 11]! * r + frame[fb + 11]! * s
        const g = slotOf[v]!
        if (g >= 0) {
          // where the joints alone take it: what the fold does not share
          const jx = out[i]!
          const jy = out[i + 1]!
          const jz = out[i + 2]!
          // the fold's place, in the pelvis node's frame, taken to the root's by the pelvis joint, stands for each trunk joint of the vertex
          const fx = foldOut[g * 3]! + pelvisX
          const fy = foldOut[g * 3 + 1]! + pelvisY
          const fz = foldOut[g * 3 + 2]! + pelvisZ
          const px = frame[fp]! * fx + frame[fp + 1]! * fy + frame[fp + 2]! * fz + frame[fp + 9]!
          const py = frame[fp + 3]! * fx + frame[fp + 4]! * fy + frame[fp + 5]! * fz + frame[fp + 10]!
          const pz = frame[fp + 6]! * fx + frame[fp + 7]! * fy + frame[fp + 8]! * fz + frame[fp + 11]!
          const kind = trunkShare[v]!
          const aOnly = kind & 1
          const bOnly = kind & 2
          out[i] = r * (aOnly ? px : frame[fa]! * ox + frame[fa + 1]! * oy + frame[fa + 2]! * oz + frame[fa + 9]!) + s * (bOnly ? px : frame[fb]! * ox + frame[fb + 1]! * oy + frame[fb + 2]! * oz + frame[fb + 9]!)
          out[i + 1] = r * (aOnly ? py : frame[fa + 3]! * ox + frame[fa + 4]! * oy + frame[fa + 5]! * oz + frame[fa + 10]!) + s * (bOnly ? py : frame[fb + 3]! * ox + frame[fb + 4]! * oy + frame[fb + 5]! * oz + frame[fb + 10]!)
          out[i + 2] = r * (aOnly ? pz : frame[fa + 6]! * ox + frame[fa + 7]! * oy + frame[fa + 8]! * oz + frame[fa + 11]!) + s * (bOnly ? pz : frame[fb + 6]! * ox + frame[fb + 7]! * oy + frame[fb + 8]! * oz + frame[fb + 11]!)
          // the fold's place is where the registration put the point: the settling under the skin goes with the point's joint
          const sx = settled[i]!
          const sy = settled[i + 1]!
          const sz = settled[i + 2]!
          if (aOnly) {
            out[i] += r * (frame[fa]! * sx + frame[fa + 1]! * sy + frame[fa + 2]! * sz)
            out[i + 1] += r * (frame[fa + 3]! * sx + frame[fa + 4]! * sy + frame[fa + 5]! * sz)
            out[i + 2] += r * (frame[fa + 6]! * sx + frame[fa + 7]! * sy + frame[fa + 8]! * sz)
          }
          if (bOnly) {
            out[i] += s * (frame[fb]! * sx + frame[fb + 1]! * sy + frame[fb + 2]! * sz)
            out[i + 1] += s * (frame[fb + 3]! * sx + frame[fb + 4]! * sy + frame[fb + 5]! * sz)
            out[i + 2] += s * (frame[fb + 6]! * sx + frame[fb + 7]! * sy + frame[fb + 8]! * sz)
          }
          const share = 1 - foldLeft[v]! * (unsettled[i]! > 0 ? bentL : bentR)
          out[i] = jx + (out[i]! - jx) * share
          out[i + 1] = jy + (out[i + 1]! - jy) * share
          out[i + 2] = jz + (out[i + 2]! - jz) * share
        }
        let tx = m0 * nx + m1 * ny + m2 * nz
        let ty = m3 * nx + m4 * ny + m5 * nz
        let tz = m6 * nx + m7 * ny + m8 * nz
        const en = toNeck[v]!
        const eh = toHead[v]!
        if (en !== 0 || eh !== 0) {
          // from where the thorax takes it to where the neck and the head do
          const et = -en - eh
          const d0 = frame[ft]! * et + frame[fn]! * en + frame[fh]! * eh
          const d1 = frame[ft + 1]! * et + frame[fn + 1]! * en + frame[fh + 1]! * eh
          const d2 = frame[ft + 2]! * et + frame[fn + 2]! * en + frame[fh + 2]! * eh
          const d3 = frame[ft + 3]! * et + frame[fn + 3]! * en + frame[fh + 3]! * eh
          const d4 = frame[ft + 4]! * et + frame[fn + 4]! * en + frame[fh + 4]! * eh
          const d5 = frame[ft + 5]! * et + frame[fn + 5]! * en + frame[fh + 5]! * eh
          const d6 = frame[ft + 6]! * et + frame[fn + 6]! * en + frame[fh + 6]! * eh
          const d7 = frame[ft + 7]! * et + frame[fn + 7]! * en + frame[fh + 7]! * eh
          const d8 = frame[ft + 8]! * et + frame[fn + 8]! * en + frame[fh + 8]! * eh
          out[i] += d0 * ox + d1 * oy + d2 * oz + frame[ft + 9]! * et + frame[fn + 9]! * en + frame[fh + 9]! * eh
          out[i + 1] += d3 * ox + d4 * oy + d5 * oz + frame[ft + 10]! * et + frame[fn + 10]! * en + frame[fh + 10]! * eh
          out[i + 2] += d6 * ox + d7 * oy + d8 * oz + frame[ft + 11]! * et + frame[fn + 11]! * en + frame[fh + 11]! * eh
          tx += d0 * nx + d1 * ny + d2 * nz
          ty += d3 * nx + d4 * ny + d5 * nz
          tz += d6 * nx + d7 * ny + d8 * nz
        }
        const length = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1
        outNormal[i] = tx / length
        outNormal[i + 1] = ty / length
        outNormal[i + 2] = tz / length
      }
      position.needsUpdate = true
      normal.needsUpdate = true
    },
  }
}
