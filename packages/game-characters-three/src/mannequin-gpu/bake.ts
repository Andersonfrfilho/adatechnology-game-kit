import { skeleton as pure, skinning } from '@adatechnology/game-characters'

import { MANNEQUIN_COLORS, createMannequin } from '../mannequin'
import type { Mannequin, MannequinOptions } from '../mannequin/mannequin'
import type { THREE_NS, Three } from '../three'
import { MANNEQUIN_LEVELS, simplifyMannequin } from './lod'
import type { LevelGroup, MannequinLevelSpec } from './lod'

/**
 * A mannequin baked for the GPU (spec of the hordes, 2026-12-20): the very mannequin of `createMannequin` (113 pieces, ~34 thousand vertices, 7 materials) merged into ONE geometry in the
 * body's space, each vertex with its colour (the material's) and its four bones and weights (`skinning.fitSkinWeights` of game-characters), the triangles grouped by the few surfaces that
 * differ beyond colour (the matte skin and joints drawn from the front, the dark of the mouth and the spine cores from both sides). A batch of these (`batch.ts`) draws every body of one
 * kind in one call per group.
 *
 * The bake is a run of slices (`startBake`, one `BakeRun.step` per unit; whoever owns the frame times them) so no frame waits for it (CLAUDE.md §14):
 * - one slice builds the rich mannequin: the one long slice, 100 to 300 ms like any rich mannequin, which is why the street warms its kinds when the area opens;
 * - one gathers its pieces;
 * - two slices capture the rest-space skin displacement for bounce and sway;
 * - the training poses go one per slice, each posed on the rich mannequin and the pieces it deforms on the CPU read (about 12 ms each);
 * - one slice gathers the fit's job;
 * - the fit of the weights is a pure job for the worker (`skinning.skinWeightsKind`), and only the vertices that did not follow their own joint travel (about 14 thousand of 34);
 * - one slice merges the geometry;
 * - one slice per level of detail past the full mesh (`lod.ts`: the same vertices, an index of fewer triangles).
 *
 * `bakeMannequin` runs it all at once (the tests).
 */

/** What the materials of a group share: everything but the colour, which goes to the vertices. */
export type SurfaceSignature = { readonly side: THREE_NS.Side; readonly roughness: number; readonly metalness: number }

export type BakedMannequin = {
  /** Indexed skin geometry, including rest-space bounce and sway deltas for each vertex. */
  readonly geometry: THREE_NS.BufferGeometry
  readonly signatures: readonly SurfaceSignature[]
  readonly bind: skinning.SkinBind
  /** Bones: the skeleton's joints, then the helper bones (`helpers`, made each frame by `extendPose`). */
  readonly bones: number
  readonly helpers: readonly skinning.HelperBone[]
  readonly fit: skinning.SkinFitStats
  readonly vertices: number
  readonly triangles: number
  /** The pieces merged. */
  readonly pieces: number
  /** Pieces that hang under no joint of the skeleton (drawn with the pelvis): 0 for the mannequin as it is. */
  readonly unboned: number
  /** The levels of detail, the full mesh first (`geometry`'s own index): each an index over the same attributes, its groups the same surfaces (`lod.ts`). */
  readonly levels: readonly BakedLevel[]
}

/** One level of detail of a baked mannequin: its index over the bake's attributes and its groups. */
export type BakedLevel = { readonly index: THREE_NS.BufferAttribute; readonly groups: readonly LevelGroup[]; readonly triangles: number }

export type BakeLook = Pick<MannequinOptions, 'colors' | 'hair' | 'chestProfile' | 'chestSpacing' | 'showIntimateParts' | 'gluteVolume' | 'chestVolume'>

/**
 * Clothes as colour regions of the skin (the mannequin has no garments yet): the skin of the trunk and the upper arms takes `upper` (a short-sleeved shirt), the skin of the pelvis, thighs and
 * shins takes `lower` (trousers); `torn` (0..1) is the share of the cloth torn away in patches about `patch` metres wide (default 0.16), where the skin shows. A design device, not a garment:
 * the cloth is the skin's own surface, so it bends with the body and costs no vertex.
 */
export type MannequinClothes = { readonly upper?: number; readonly lower?: number; readonly torn?: number; readonly patch?: number }

/** The joints whose pieces the clothes cover (`MannequinClothes`). */
const UPPER_JOINTS: readonly string[] = ['lumbar', 'thoracic', 'clavicleL', 'clavicleR', 'shoulderL', 'shoulderR']
const LOWER_JOINTS: readonly string[] = ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR']
const DEFAULT_PATCH = 0.16

/** A hash of a patch of space to 0..1 (the torn patches: the same on every bake of the look). */
const patchHash = (x: number, y: number, z: number, patch: number): number => {
  const h = Math.imul(Math.floor(x / patch) | 0, 73856093) ^ Math.imul(Math.floor(y / patch) | 0, 19349663) ^ Math.imul(Math.floor(z / patch) | 0, 83492791)
  return ((Math.imul(h ^ (h >>> 13), 1274126177) >>> 0) % 10007) / 10007
}

export type BakeOptions = BakeLook & {
  /** Clothes painted on the skin (default none). */
  readonly clothes?: MannequinClothes
  /** The poses the rich mannequin is shown to fit the weights (`trainingPosesOf`); each with a weight (default 1). */
  readonly poses: readonly { readonly pose: Float64Array; readonly weight?: number }[]
  /** The helper bones by joint ids (default `MANNEQUIN_HELPERS`). */
  readonly helpers?: readonly (readonly [string, string, number])[]
  /** The levels of detail past the full mesh (default `MANNEQUIN_LEVELS`; none: only the full mesh). */
  readonly levels?: readonly MannequinLevelSpec[]
}

/** Halfway bones at the folds the rich mannequin shapes on the CPU: the hips and the waist (the lower trunk's fold), the base of the neck and the head (the neck's skin). */
export const MANNEQUIN_HELPERS: readonly (readonly [string, string, number])[] = [
  ['pelvis', 'hipL', 0.5],
  ['pelvis', 'hipR', 0.5],
  ['pelvis', 'lumbar', 0.5],
  ['lumbar', 'thoracic', 0.5],
  ['thoracic', 'neck', 0.5],
  ['neck', 'head', 0.5],
]

/** A small seeded generator (the bake is repeatable). */
const random = (seed: number): (() => number) => {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** The demo clips the weights are fitted over by default: the walks and the run, the legs and the trunk to their ranges, the arms, the crouch, the jaw (`DEMO_SEQUENCES`). */
export const TRAINING_CLIPS: readonly string[] = ['walk', 'run', 'legs', 'touch_toes', 'side_split', 'trunk_twist', 'hip_turn', 'arms', 'arm_sweep', 'crouch_walk', 'stand_to_crouch', 'blink_jaw']

/**
 * Poses to fit the weights over: the rest pose, the clips (`TRAINING_CLIPS` and `extra`, each sampled `perClip` times, weight 3: what the body does) and `random` poses with every angle
 * drawn within `share` of its range (what it may do between them: a fall, a stumble, a look), seeded.
 */
export const trainingPosesOf = (skeleton: pure.Skeleton, options: { readonly clips?: readonly string[]; readonly extra?: readonly pure.CompiledSequence[]; readonly perClip?: number; readonly random?: number; readonly share?: number; readonly seed?: number } = {}): { pose: Float64Array; weight: number }[] => {
  const poses: { pose: Float64Array; weight: number }[] = [{ pose: pure.createPose(skeleton), weight: 3 }]
  const perClip = options.perClip ?? 8
  const named = (options.clips ?? TRAINING_CLIPS).map((id) => {
    const sequence = pure.DEMO_SEQUENCES.find((s) => s.id === id)
    if (!sequence) throw new Error(`trainingPosesOf: no demo clip "${id}"`)
    return pure.compileSequence(skeleton, sequence)
  })
  for (const clip of [...named, ...(options.extra ?? [])]) {
    for (let f = 0; f < perClip; f++) {
      const pose = pure.createPose(skeleton)
      pure.samplePose(clip, (f / perClip) * clip.sequence.duration, pose)
      poses.push({ pose, weight: 3 })
    }
  }
  const next = random(options.seed ?? 1)
  const share = options.share ?? 0.3
  for (let n = 0; n < (options.random ?? 8); n++) {
    const pose = pure.createPose(skeleton)
    for (let i = 0; i < skeleton.count; i++) {
      const at = skeleton.slot[i]!
      for (let k = 0; k < skeleton.slotCount[i]!; k++) {
        const low = skeleton.min[i * 3 + k]! * share
        const high = skeleton.max[i * 3 + k]! * share
        pose[at + k] = low + (high - low) * next()
      }
    }
    poses.push({ pose, weight: 1 })
  }
  return poses
}

type Piece = {
  readonly mesh: THREE_NS.Mesh
  readonly home: number
  readonly first: number
  readonly count: number
  readonly hair: boolean
  /** The first training pose that deformed it (the poses before moved it rigidly with its joint), or -1. */
  deformFrom: number
  /** Where the rich mannequin put its vertices in each pose from `deformFrom` on (3 per vertex). */
  readonly observed: Float32Array[]
}

/** A vertex closer than this to where its own joint's bone puts it in every pose is rigid (the fit's default). */
const RIGID_TOLERANCE = 1e-4

const signatureKey = (s: SurfaceSignature): string => `${s.side}|${s.roughness}|${s.metalness}`

/** A piece of hair: under the mannequin's `hair` group or named `hair:<style>` (its strands swing with gravity on the CPU: not a function of the bones, kept on the head). */
const isHair = (mesh: THREE_NS.Object3D, root: THREE_NS.Object3D): boolean => {
  for (let up: THREE_NS.Object3D | null = mesh; up && up !== root; up = up.parent) if (up.name === 'hair' || up.name.startsWith('hair:')) return true
  return false
}

export type BakePhase = 'create' | 'gather' | 'tissue' | 'train' | 'job' | 'fit' | 'merge' | 'lod' | 'done'

/** One bake in slices (see the file's note). */
export type BakeRun = {
  readonly phase: BakePhase
  /** Runs one unit of work (building the rich mannequin is one), unless it waits for the fit or is done. The caller times the units: it holds the frame's clock (CLAUDE.md §15). */
  step(): void
  /** In the phase `fit`: the job of the worker (the vertices that did not follow their own joint). */
  fitJob(): skinning.SkinFitInput
  /** The worker's answer: the run goes on to `merge`. */
  takeFit(fit: skinning.SkinFit): void
  /** In the phase `done`. */
  readonly baked: BakedMannequin | null
}

export const startBake = (THREE: Three, skeleton: pure.Skeleton, options: BakeOptions): BakeRun => {
  const { poses: training, helpers: helperIds = MANNEQUIN_HELPERS, clothes, levels: levelSpecs = MANNEQUIN_LEVELS, ...look } = options
  const helpers: skinning.HelperBone[] = helperIds.map(([parentId, childId, share]) => {
    const parent = skeleton.index.get(parentId)
    const child = skeleton.index.get(childId)
    if (parent === undefined || child === undefined) throw new Error(`bakeMannequin: the helper bone ${parentId}-${childId} names a joint the skeleton does not have`)
    return { parent, child, share }
  })
  const bones = skeleton.count + helpers.length
  const extended = { position: new Float64Array(bones * 3), orientation: new Float64Array(bones * 4) }
  const parent = new Int32Array(bones)
  parent.set(skeleton.parent)
  helpers.forEach((h, i) => (parent[skeleton.count + i] = h.parent))
  const posed = pure.createPosedSkeleton(skeleton)

  let phase: BakePhase = 'create'
  let mannequin: Mannequin | null = null
  let bind: skinning.SkinBind | null = null
  const pieces: Piece[] = []
  let vertices = 0
  let unboned = 0
  let rest = new Float32Array(0)
  let normals = new Float32Array(0)
  const tissueDeltas: Float32Array[] = []
  let colors = new Float32Array(0)
  let home = new Int32Array(0)
  const groups = new Map<string, { signature: SurfaceSignature; indices: number[] }>()
  const extra: { source: number; color: THREE_NS.Color }[] = []
  const posesBones: Float32Array[] = []
  let trained = 0
  let job: { input: skinning.SkinFitInput; vertices: Int32Array } | null = null
  let fit: skinning.SkinFit | null = null
  let baked: BakedMannequin | null = null
  /** The bake before its levels past the full mesh (`lod`, one per slice). */
  let full: (Omit<BakedMannequin, 'levels'> & { readonly levels: BakedLevel[] }) | null = null

  const matrix = new THREE.Matrix4()
  const point = new THREE.Vector3()
  /** Where the vertices of `piece` are now, in the body's space (the root stays at the origin). */
  const readPiece = (piece: Piece, out: Float32Array, offset: number): void => {
    matrix.copy(piece.mesh.matrixWorld)
    const position = piece.mesh.geometry.getAttribute('position')
    for (let v = 0; v < piece.count; v++) {
      point.fromBufferAttribute(position, v).applyMatrix4(matrix)
      const o = (offset + v) * 3
      out[o] = point.x
      out[o + 1] = point.y
      out[o + 2] = point.z
    }
  }

  const create = (): void => {
    mannequin = createMannequin(skeleton, { ...look, THREE, blink: false })
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    skinning.extendPose(posed, skeleton.count, helpers, extended)
    bind = skinning.bindOf(extended, bones)
    phase = 'gather'
  }

  const gather = (rich: Mannequin): void => {
    // the pieces drawn: every visible mesh, its joint the node it hangs under
    rich.root.traverse((object) => {
      const mesh = object as THREE_NS.Mesh
      if (!mesh.isMesh) return
      for (let up: THREE_NS.Object3D | null = mesh; up; up = up.parent) if (!up.visible) return
      let node: THREE_NS.Object3D = mesh
      while (node.parent && node.parent !== rich.root) node = node.parent
      const joint = skeleton.index.get(node.name)
      if (joint === undefined) unboned++
      const position = mesh.geometry.getAttribute('position')
      pieces.push({ mesh, home: joint ?? 0, first: vertices, count: position.count, hair: isHair(mesh, rich.root), deformFrom: -1, observed: [] })
      vertices += position.count
    })
    rest = new Float32Array(vertices * 3)
    normals = new Float32Array(vertices * 3)
    colors = new Float32Array(vertices * 3)
    home = new Int32Array(vertices)
    const normalMatrix = new THREE.Matrix3()
    const normal = new THREE.Vector3()
    for (const piece of pieces) {
      readPiece(piece, rest, piece.first)
      const geometry = piece.mesh.geometry
      normalMatrix.getNormalMatrix(piece.mesh.matrixWorld)
      const normalAttribute = geometry.getAttribute('normal')
      for (let v = 0; v < piece.count; v++) {
        const o = (piece.first + v) * 3
        if (normalAttribute) normal.fromBufferAttribute(normalAttribute, v).applyMatrix3(normalMatrix).normalize()
        else normal.set(0, 1, 0)
        normals[o] = normal.x
        normals[o + 1] = normal.y
        normals[o + 2] = normal.z
        home[piece.first + v] = piece.home
      }
      // the triangles, grouped by signature; a vertex shared by two groups of different colour is copied (the copies appended)
      const materials = Array.isArray(piece.mesh.material) ? piece.mesh.material : [piece.mesh.material]
      const index = geometry.index
      const total = index ? index.count : piece.count
      const ranges = geometry.groups.length > 0 && Array.isArray(piece.mesh.material) ? geometry.groups.map((g) => ({ start: g.start, count: Math.min(g.count, total - g.start), material: g.materialIndex ?? 0 })) : [{ start: 0, count: total, material: 0 }]
      const flip = piece.mesh.matrixWorld.determinant() < 0
      const colored = new Map<number, THREE_NS.Color>()
      for (const range of ranges) {
        const material = materials[range.material] as THREE_NS.MeshStandardMaterial | undefined
        if (!material || !material.visible) continue
        const signature: SurfaceSignature = { side: material.side, roughness: material.roughness ?? 1, metalness: material.metalness ?? 0 }
        const key = signatureKey(signature)
        let group = groups.get(key)
        if (!group) groups.set(key, (group = { signature, indices: [] }))
        const color = material.color
        const copies = new Map<number, number>()
        const vertexOf = (local: number): number => {
          const was = colored.get(local)
          if (!was) {
            colored.set(local, color)
            const o = (piece.first + local) * 3
            colors[o] = color.r
            colors[o + 1] = color.g
            colors[o + 2] = color.b
            return piece.first + local
          }
          if (was.equals(color)) return piece.first + local
          let copy = copies.get(local)
          if (copy === undefined) {
            copy = vertices + extra.length
            extra.push({ source: piece.first + local, color })
            copies.set(local, copy)
          }
          return copy
        }
        for (let k = range.start; k + 2 < range.start + range.count; k += 3) {
          const a = vertexOf(index ? index.getX(k) : k)
          const b = vertexOf(index ? index.getX(k + 1) : k + 1)
          const c = vertexOf(index ? index.getX(k + 2) : k + 2)
          if (flip) group.indices.push(a, c, b)
          else group.indices.push(a, b, c)
        }
      }
    }
    phase = skeleton.measures.age >= 18 ? 'tissue' : (training.length > 0 ? 'train' : 'job')
  }

  const captureTissue = (rich: Mannequin): void => {
    const bounce = tissueDeltas.length === 0
    rich.apply(posed, undefined, bounce ? 1 : 0, bounce ? 0 : 1)
    rich.root.updateMatrixWorld(true)
    const delta = new Float32Array(rest.length)
    for (const piece of pieces) readPiece(piece, delta, piece.first)
    for (let i = 0; i < delta.length; i++) delta[i] = delta[i]! - rest[i]!
    tissueDeltas.push(delta)
    if (!bounce) phase = training.length > 0 ? 'train' : 'job'
  }

  /** One training pose: the rich mannequin posed, the pieces it deformed on the CPU (a vertex off its joint's bone by more than the rigid tolerance, 0.1 mm) kept. */
  const scratch = new Float64Array(3)
  let read = new Float32Array(0)
  const train = (rich: Mannequin, skin: skinning.SkinBind): void => {
    const entry = training[trained]!
    pure.poseSkeleton(skeleton, entry.pose, posed)
    rich.apply(posed)
    rich.root.updateMatrixWorld(true)
    skinning.extendPose(posed, skeleton.count, helpers, extended)
    const packed = new Float32Array(bones * skinning.BONE_FLOATS)
    skinning.packBones(skin, extended, skinning.ORIGIN, packed)
    posesBones.push(packed)
    for (const piece of pieces) {
      if (piece.hair) continue
      if (read.length < piece.count * 3) read = new Float32Array(piece.count * 3)
      readPiece(piece, read, 0)
      if (piece.deformFrom < 0) {
        let moved = false
        for (let v = 0; v < piece.count && !moved; v++) {
          const o = (piece.first + v) * 3
          skinning.transformByBone(packed, piece.home, rest[o]!, rest[o + 1]!, rest[o + 2]!, scratch)
          moved = Math.hypot(scratch[0]! - read[v * 3]!, scratch[1]! - read[v * 3 + 1]!, scratch[2]! - read[v * 3 + 2]!) > RIGID_TOLERANCE
        }
        if (!moved) continue
        piece.deformFrom = trained
      }
      piece.observed.push(read.slice(0, piece.count * 3))
    }
    trained++
    if (trained === training.length) phase = 'job'
  }

  /** The training is over: the job keeps what the worker needs, the rich mannequin goes. */
  /**
   * The fit's job, a pose per slice: the vertices of the pieces a pose deformed (a pose before a piece first deformed moved it rigidly: its place is its joint's bone on the rest). Done,
   * the rich mannequin goes.
   */
  let gathering: { readonly deforming: Piece[]; readonly count: number; readonly which: Int32Array; readonly rest: Float32Array; readonly home: Int32Array; readonly poses: skinning.SkinFitInput['poses'][number][] } | null = null
  const toFit = (rich: Mannequin): void => {
    if (!bind) return
    if (!gathering) {
      const deforming = pieces.filter((piece) => piece.deformFrom >= 0)
      const count = deforming.reduce((sum, piece) => sum + piece.count, 0)
      gathering = { deforming, count, which: new Int32Array(count), rest: new Float32Array(count * 3), home: new Int32Array(count), poses: [] }
      let at = 0
      for (const piece of deforming)
        for (let v = 0; v < piece.count; v++, at++) {
          gathering.which[at] = piece.first + v
          gathering.home[at] = piece.home
          for (let k = 0; k < 3; k++) gathering.rest[at * 3 + k] = rest[(piece.first + v) * 3 + k]!
        }
      return
    }
    const { deforming, count, rest: subRest, poses } = gathering
    if (poses.length < training.length) {
      const p = poses.length
      const observed = new Float32Array(count * 3)
      let o = 0
      for (const piece of deforming) {
        if (p >= piece.deformFrom) observed.set(piece.observed[p - piece.deformFrom]!, o * 3)
        else
          for (let v = 0; v < piece.count; v++) {
            skinning.transformByBone(posesBones[p]!, piece.home, subRest[(o + v) * 3]!, subRest[(o + v) * 3 + 1]!, subRest[(o + v) * 3 + 2]!, scratch)
            observed[(o + v) * 3] = scratch[0]!
            observed[(o + v) * 3 + 1] = scratch[1]!
            observed[(o + v) * 3 + 2] = scratch[2]!
          }
        o += piece.count
      }
      poses.push({ bones: posesBones[p]!, observed, weight: training[p]!.weight ?? 1 })
      return
    }
    job = { input: { bones, boneRest: bind.position, parent, rest: subRest, home: gathering.home, poses, rigidTolerance: RIGID_TOLERANCE }, vertices: gathering.which }
    gathering = null
    rich.dispose()
    mannequin = null
    pieces.forEach((piece) => (piece.observed.length = 0))
    phase = 'fit'
  }

  /**
   * Vertices at the same place at rest (within 0.1 mm: the edges where two pieces meet, the waist, the neck) take the same bones and weights, the sum of theirs cut to the four heaviest,
   * so a fold the weights follow less well opens no crack between the pieces.
   */
  const weldSeams = (skinIndex: Uint16Array, skinWeight: Float32Array): void => {
    const places = new Map<string, number[]>()
    for (let v = 0; v < vertices; v++) {
      const key = `${Math.round(rest[v * 3]! * 1e4)},${Math.round(rest[v * 3 + 1]! * 1e4)},${Math.round(rest[v * 3 + 2]! * 1e4)}`
      const same = places.get(key)
      if (same) same.push(v)
      else places.set(key, [v])
    }
    const sum = new Map<number, number>()
    for (const same of places.values()) {
      if (same.length < 2) continue
      sum.clear()
      for (const v of same) for (let k = 0; k < 4; k++) if (skinWeight[v * 4 + k]! > 0) sum.set(skinIndex[v * 4 + k]!, (sum.get(skinIndex[v * 4 + k]!) ?? 0) + skinWeight[v * 4 + k]!)
      const top = [...sum].sort((p, q) => q[1] - p[1] || p[0] - q[0]).slice(0, 4)
      const total = top.reduce((t, [, w]) => t + w, 0)
      for (const v of same)
        for (let k = 0; k < 4; k++) {
          skinIndex[v * 4 + k] = top[k]?.[0] ?? 0
          skinWeight[v * 4 + k] = top[k] ? top[k][1] / total : 0
        }
    }
  }

  /** Paints the clothes on the skin's vertices of the covered joints (a vertex copied for another colour is the source's joint). */
  const dress = (wear: MannequinClothes, colorOut: Float32Array, position: Float32Array, all: number): void => {
    const skin = new THREE.Color(look.colors?.body ?? MANNEQUIN_COLORS.body)
    const regionOf = new Int8Array(skeleton.count)
    const cloth: (THREE_NS.Color | null)[] = [null, wear.upper === undefined ? null : new THREE.Color(wear.upper), wear.lower === undefined ? null : new THREE.Color(wear.lower)]
    for (const id of UPPER_JOINTS) if (skeleton.index.has(id)) regionOf[skeleton.index.get(id)!] = 1
    for (const id of LOWER_JOINTS) if (skeleton.index.has(id)) regionOf[skeleton.index.get(id)!] = 2
    const torn = Math.min(1, Math.max(0, wear.torn ?? 0))
    const patch = wear.patch ?? DEFAULT_PATCH
    for (let v = 0; v < all; v++) {
      const source = v < vertices ? v : extra[v - vertices]!.source
      const joint = home[source]!
      const color = joint < regionOf.length ? cloth[regionOf[joint]!] : null
      if (!color) continue
      const o = v * 3
      if (Math.abs(colorOut[o]! - skin.r) > 1e-4 || Math.abs(colorOut[o + 1]! - skin.g) > 1e-4 || Math.abs(colorOut[o + 2]! - skin.b) > 1e-4) continue
      if (torn > 0 && patchHash(position[o]!, position[o + 1]!, position[o + 2]!, patch) < torn) continue
      colorOut[o] = color.r
      colorOut[o + 1] = color.g
      colorOut[o + 2] = color.b
    }
  }

  const merge = (skin: skinning.SkinBind, weights: skinning.SkinFit, which: Int32Array): void => {
    const all = vertices + extra.length
    const skinIndex = new Uint16Array(all * 4)
    const skinWeight = new Float32Array(all * 4)
    for (let v = 0; v < vertices; v++) {
      skinIndex[v * 4] = home[v]!
      skinWeight[v * 4] = 1
    }
    for (let n = 0; n < which.length; n++) {
      const v = which[n]!
      for (let k = 0; k < 4; k++) {
        skinIndex[v * 4 + k] = weights.index[n * 4 + k]!
        skinWeight[v * 4 + k] = weights.weight[n * 4 + k]!
      }
    }
    weldSeams(skinIndex, skinWeight)
    const position = new Float32Array(all * 3)
    const normalOut = new Float32Array(all * 3)
    const colorOut = new Float32Array(all * 3)
    position.set(rest)
    normalOut.set(normals)
    colorOut.set(colors)
    extra.forEach(({ source, color }, n) => {
      const v = vertices + n
      for (let k = 0; k < 3; k++) {
        position[v * 3 + k] = rest[source * 3 + k]!
        normalOut[v * 3 + k] = normals[source * 3 + k]!
      }
      colorOut[v * 3] = color.r
      colorOut[v * 3 + 1] = color.g
      colorOut[v * 3 + 2] = color.b
      for (let k = 0; k < 4; k++) {
        skinIndex[v * 4 + k] = skinIndex[source * 4 + k]!
        skinWeight[v * 4 + k] = skinWeight[source * 4 + k]!
      }
    })
    if (clothes) dress(clothes, colorOut, position, all)
    const ordered = [...groups.values()].sort((p, q) => signatureKey(p.signature).localeCompare(signatureKey(q.signature)))
    const indexCount = ordered.reduce((sum, group) => sum + group.indices.length, 0)
    const indices = new Uint32Array(indexCount)
    const geometry = new THREE.BufferGeometry()
    let start = 0
    ordered.forEach((group, materialIndex) => {
      indices.set(group.indices, start)
      geometry.addGroup(start, group.indices.length, materialIndex)
      start += group.indices.length
    })
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normalOut, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colorOut, 3))
    geometry.setAttribute('gSkinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4))
    geometry.setAttribute('gSkinWeight', new THREE.BufferAttribute(skinWeight, 4))
    for (const [axis, name] of ['gBounceDelta', 'gSwayDelta'].entries()) {
      const delta = new Float32Array(all * 3)
      const sourceDelta = tissueDeltas[axis]
      if (sourceDelta) {
        delta.set(sourceDelta)
        extra.forEach(({ source }, n) => {
          delta.set(sourceDelta.subarray(source * 3, source * 3 + 3), (vertices + n) * 3)
        })
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(delta, 3))
    }
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
    // the rigid vertices count as such in the stats too
    const stats = weights.stats
    const index = geometry.index!
    full = { geometry, signatures: ordered.map((group) => group.signature), bind: skin, bones, helpers, fit: { ...stats, vertices, rigid: stats.rigid + (vertices - which.length) }, vertices: all, triangles: indexCount / 3, pieces: pieces.length, unboned, levels: [{ index, groups: geometry.groups.map((g) => ({ start: g.start, count: g.count, materialIndex: g.materialIndex ?? 0 })), triangles: indexCount / 3 }] }
    phase = 'lod'
    if (levelSpecs.length === 0) finish()
  }

  /** One level of detail past the full mesh (`lod.ts`), from the full mesh's attributes. */
  const lod = (made: NonNullable<typeof full>): void => {
    const spec = levelSpecs[made.levels.length - 1]!
    const { geometry } = made
    const level = simplifyMannequin(
      {
        position: geometry.getAttribute('position').array,
        skinIndex: geometry.getAttribute('gSkinIndex').array,
        skinWeight: geometry.getAttribute('gSkinWeight').array,
        color: geometry.getAttribute('color').array,
        normal: geometry.getAttribute('normal').array,
        index: geometry.index!.array,
        groups: made.levels[0]!.groups,
        doubleSided: made.signatures.map((signature) => signature.side === THREE.DoubleSide),
        boneRest: made.bind.position,
        parent,
      },
      spec,
    )
    made.levels.push({ index: new THREE.BufferAttribute(level.index, 1), groups: level.groups, triangles: level.triangles })
    if (made.levels.length > levelSpecs.length) finish()
  }

  const finish = (): void => {
    baked = full
    full = null
    phase = 'done'
  }

  return {
    get phase() {
      return phase
    },
    step() {
      if (phase === 'create') create()
      else if (phase === 'gather' && mannequin) gather(mannequin)
      else if (phase === 'tissue' && mannequin) captureTissue(mannequin)
      else if (phase === 'train' && mannequin && bind) train(mannequin, bind)
      else if (phase === 'job' && mannequin) toFit(mannequin)
      else if (phase === 'merge' && bind && fit && job) merge(bind, fit, job.vertices)
      else if (phase === 'lod' && full) lod(full)
    },
    fitJob() {
      if (!job) throw new Error('bakeMannequin: no fit job before the training is done')
      return job.input
    },
    takeFit(answer) {
      fit = answer
      phase = 'merge'
    },
    get baked() {
      return baked
    },
  }
}

/** Bakes the mannequin of `skeleton` at once (see the file's note): the slices back to back, the fit on this thread. */
export const bakeMannequin = (THREE: Three, skeleton: pure.Skeleton, options: BakeOptions): BakedMannequin => {
  const run = startBake(THREE, skeleton, options)
  while (run.phase !== 'done') {
    if (run.phase === 'fit') run.takeFit(skinning.fitSkinWeights(run.fitJob()))
    else run.step()
  }
  if (!run.baked) throw new Error('bakeMannequin: the bake did not finish')
  return run.baked
}
