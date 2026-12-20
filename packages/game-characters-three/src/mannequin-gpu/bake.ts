import { skeleton as pure } from '@adatechnology/game-characters'

import { createMannequin } from '../mannequin'
import type { MannequinOptions } from '../mannequin/mannequin'
import { MANNEQUIN_COLORS } from '../mannequin/kit'
import type { THREE_NS, Three } from '../three'
import { BONE_FLOATS, ORIGIN, bindOf, extendPose, packBones } from './bone-pack'
import type { HelperBone, SkinBind } from './bone-pack'
import { fitSkinWeights } from './skin-fit'
import type { SkinFitStats } from './skin-fit'

/**
 * A mannequin baked for the GPU (spec of the hordes, 2026-12-20): the very mannequin of `createMannequin` (113 pieces, ~34 thousand vertices, 7 materials) merged into ONE geometry in the
 * body's space, each vertex with its colour (the material's) and its four bones and weights (`skin-fit.ts`), the triangles grouped by the few surfaces that differ beyond colour (the matte
 * skin and joints drawn from the front, the dark of the mouth and the spine cores from both sides). A batch of these (`batch.ts`) draws every body of one kind in one call per group.
 */

/** What the materials of a group share: everything but the colour, which goes to the vertices. */
export type SurfaceSignature = { readonly side: number; readonly roughness: number; readonly metalness: number }

export type BakedMannequin = {
  /** position, normal, color, gSkinIndex (4 bones), gSkinWeight (4 weights), indexed; one group per signature. */
  readonly geometry: THREE_NS.BufferGeometry
  readonly signatures: readonly SurfaceSignature[]
  readonly bind: SkinBind
  /** Bones: the skeleton's joints, then the helper bones (`helpers`, made each frame by `extendPose`). */
  readonly bones: number
  readonly helpers: readonly HelperBone[]
  readonly fit: SkinFitStats
  readonly vertices: number
  readonly triangles: number
  /** The pieces merged. */
  readonly pieces: number
}

export type BakeOptions = Pick<MannequinOptions, 'colors' | 'hair' | 'chestProfile' | 'chestSpacing' | 'showIntimateParts' | 'gluteVolume' | 'chestVolume'> & {
  /** The poses the rich mannequin is shown to fit the weights (`trainingPosesOf`); each with a weight (default 1). */
  readonly poses: readonly { readonly pose: Float64Array; readonly weight?: number }[]
  /** The helper bones by joint ids (default `MANNEQUIN_HELPERS`). */
  readonly helpers?: readonly (readonly [string, string, number])[]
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

type Piece = { readonly mesh: THREE_NS.Mesh; readonly home: number; readonly first: number; readonly count: number; readonly hair: boolean }

const signatureKey = (s: SurfaceSignature): string => `${s.side}|${s.roughness}|${s.metalness}`

/** Bakes the mannequin of `skeleton` (see the file's note). Builds one rich mannequin, poses it `options.poses.length` times and disposes of it. */
export const bakeMannequin = (THREE: Three, skeleton: pure.Skeleton, options: BakeOptions): BakedMannequin => {
  const { poses: training, helpers: helperIds = MANNEQUIN_HELPERS, ...look } = options
  const helpers: HelperBone[] = helperIds.map(([parent, child, share]) => ({ parent: skeleton.index.get(parent)!, child: skeleton.index.get(child)!, share }))
  if (helpers.some((h) => h.parent === undefined || h.child === undefined)) throw new Error('bakeMannequin: a helper bone names a joint the skeleton does not have')
  const bones = skeleton.count + helpers.length
  const extended = { position: new Float64Array(bones * 3), orientation: new Float64Array(bones * 4) }
  const parent = new Int32Array(bones)
  parent.set(skeleton.parent)
  helpers.forEach((h, i) => (parent[skeleton.count + i] = h.parent))
  const mannequin = createMannequin(skeleton, { ...look, THREE, blink: false })
  const hairColor = new THREE.Color(options.colors?.hair ?? MANNEQUIN_COLORS.hair)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  extendPose(posed, skeleton.count, helpers, extended)
  const bind = bindOf(extended, bones)

  // the pieces drawn: every visible mesh, its joint the node it hangs under
  const pieces: Piece[] = []
  let vertices = 0
  mannequin.root.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    for (let up: THREE_NS.Object3D | null = mesh; up; up = up.parent) if (!up.visible) return
    let node: THREE_NS.Object3D = mesh
    while (node.parent && node.parent !== mannequin.root) node = node.parent
    const home = skeleton.index.get(node.name) ?? 0
    const count = mesh.geometry.getAttribute('position').count
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const hair = materials.some((m) => (m as THREE_NS.MeshStandardMaterial).color?.equals(hairColor) ?? false)
    pieces.push({ mesh, home, first: vertices, count, hair })
    vertices += count
  })

  // where each vertex is now, in the body's space (the root stays at the origin)
  const matrix = new THREE.Matrix4()
  const point = new THREE.Vector3()
  const read = (out: Float32Array): void => {
    mannequin.root.updateMatrixWorld(true)
    for (const piece of pieces) {
      matrix.copy(piece.mesh.matrixWorld)
      const position = piece.mesh.geometry.getAttribute('position')
      for (let v = 0; v < piece.count; v++) {
        point.fromBufferAttribute(position, v).applyMatrix4(matrix)
        const o = (piece.first + v) * 3
        out[o] = point.x
        out[o + 1] = point.y
        out[o + 2] = point.z
      }
    }
  }
  const rest = new Float32Array(vertices * 3)
  read(rest)
  // the rest normals, colours and triangles (grouped by signature), before any training pose moves the pieces
  const normals = new Float32Array(vertices * 3)
  const colors = new Float32Array(vertices * 3)
  const home = new Int32Array(vertices)
  const keepRigid = new Uint8Array(vertices)
  const groups = new Map<string, { signature: SurfaceSignature; indices: number[] }>()
  const normalMatrix = new THREE.Matrix3()
  const normal = new THREE.Vector3()
  // a vertex shared by two groups of different colour is copied: the extra copies, appended
  const extra: { source: number; color: THREE_NS.Color }[] = []
  for (const piece of pieces) {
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
      if (piece.hair) keepRigid[piece.first + v] = 1
    }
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

  // the training: where the rich mannequin puts every vertex in each pose
  const fitPoses = training.map(({ pose, weight }) => {
    pure.poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    const observed = new Float32Array(vertices * 3)
    read(observed)
    extendPose(posed, skeleton.count, helpers, extended)
    const packed = new Float32Array(bones * BONE_FLOATS)
    packBones(bind, extended, ORIGIN, packed)
    return { bones: packed, observed, weight: weight ?? 1 }
  })
  mannequin.dispose()
  const fit = fitSkinWeights({ bones, boneRest: bind.position, parent, rest, home, poses: fitPoses, keepRigid })

  // the merged geometry: the vertices, then their coloured copies
  const all = vertices + extra.length
  const position = new Float32Array(all * 3)
  const normalOut = new Float32Array(all * 3)
  const colorOut = new Float32Array(all * 3)
  const skinIndex = new Uint16Array(all * 4)
  const skinWeight = new Float32Array(all * 4)
  position.set(rest)
  normalOut.set(normals)
  colorOut.set(colors)
  skinIndex.set(fit.index)
  skinWeight.set(fit.weight)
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
      skinIndex[v * 4 + k] = fit.index[source * 4 + k]!
      skinWeight[v * 4 + k] = fit.weight[source * 4 + k]!
    }
  })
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
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  return { geometry, signatures: ordered.map((group) => group.signature), bind, bones, helpers, fit: fit.stats, vertices: all, triangles: indexCount / 3, pieces: pieces.length }
}
