import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../../three'
import type { AnatomyAsset, AnatomyLayer, AnatomyPiece, V3 } from './asset-types'
import { createNeckBend, neckSharesOf } from './neck-base'
import type { NeckBaseMesh } from './neck-base'
import { placeInto, registerGroups } from './register'
import type { GroupMap } from './register'
import type { RestSkin } from './rest-skin'
import { CLEARANCE, separateSheets } from './separate'
import { shadeBone } from './shading'

export type LoadedAnatomy = { readonly asset: AnatomyAsset; readonly data: Uint8Array }

/** One piece inside a drawn mesh: its index range (`start`, `count` indices) and what it is. */
export type AnatomyPieceInfo = {
  readonly id: string
  readonly name: string
  readonly conceptId: string
  readonly group: string
  readonly side: 'L' | 'R' | null
  readonly start: number
  readonly count: number
}
/** `userData.anatomy` of every drawn mesh: the joint it hangs from (through the radius's pronation pivot for the radius), its layer and its pieces. */
export type AnatomyMeshInfo = { readonly joint: string; readonly layer: AnatomyLayer; readonly pieces: readonly AnatomyPieceInfo[] }

export type AnatomyBuilt = {
  readonly meshes: readonly THREE_NS.Mesh[]
  setVisible(visible: boolean): void
  /** Turns the radii with the forearms' pronation and bends the base of the neck (the only things that move apart from the joints' nodes). */
  follow(posed: pure.PosedSkeleton): void
}

const QUANT = 65535
const DEGREES = Math.PI / 180

const rightOf = (joint: string): string => (joint.endsWith('L') ? `${joint.slice(0, -1)}R` : joint)

type Bucket = { readonly joint: string; readonly layer: AnatomyLayer; readonly parent: THREE_NS.Object3D; readonly origin: V3; positions: number[]; normals: number[]; colors: number[]; indices: number[]; pieces: AnatomyPieceInfo[] }

/**
 * The radius turns about its own pronation axis: from its head (the radial head, which turns in place against the capitulum) to where the body's forearm axis crosses the wrist's
 * level (so its distal end turns with the hand), by the forearm's pronation angle. The ulna stays with the elbow, as it does: in pronation the radius crosses over it.
 */
type Pivot = { readonly node: THREE_NS.Object3D; readonly axis: THREE_NS.Vector3; readonly slot: number }

/** A piece's box: its lowest x, y, z, then its highest. */
type Box = [number, number, number, number, number, number]

/**
 * Parts the faces of the bones that this body's registration left flush (§13), as the muscles' (separate.ts): the scapula glides on the ribs, two groups scaled by their own measures, and
 * on the average man its blade came to lie on the sixth rib's outer face. Once, at rest, in the body's frame. Only the triangles inside the box of a piece of another joint are looked at:
 * the pieces of one group are scaled together.
 */
const partBones = (placed: readonly { readonly bucket: Bucket; readonly base: number; readonly vertices: number; readonly own: readonly number[] }[]): void => {
  const positions: number[] = []
  const indices: number[] = []
  const owner: number[] = []
  const centroids = new Float32Array(placed.length * 3)
  const starts: number[] = []
  const boxes: Box[] = []
  placed.forEach(({ bucket, base, vertices }, o) => {
    const first = positions.length / 3
    for (let v = 0; v < vertices; v++) {
      owner.push(o)
      for (let c = 0; c < 3; c++) {
        const at = bucket.positions[(base + v) * 3 + c]! + bucket.origin[c]!
        positions.push(at)
        centroids[o * 3 + c] = centroids[o * 3 + c]! + at / vertices
      }
    }
    starts.push(first)
    const box: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let k = first * 3; k < positions.length; k++) {
      box[k % 3] = Math.min(box[k % 3]!, positions[k]!)
      box[(k % 3) + 3] = Math.max(box[(k % 3) + 3]!, positions[k]!)
    }
    boxes.push(box)
  })
  placed.forEach(({ bucket, own }, o) => {
    const others = boxes.filter((box, k) => placed[k]!.bucket.joint !== bucket.joint && [0, 1, 2].every((c) => box[c]! <= boxes[o]![c + 3]! + CLEARANCE && box[c + 3]! >= boxes[o]![c]! - CLEARANCE))
    if (others.length === 0) return
    for (let k = 0; k < own.length; k += 3) {
      const corners = [starts[o]! + own[k]!, starts[o]! + own[k + 1]!, starts[o]! + own[k + 2]!]
      const near = others.some((box) => corners.some((v) => [0, 1, 2].every((c) => positions[v * 3 + c]! >= box[c]! - CLEARANCE && positions[v * 3 + c]! <= box[c + 3]! + CLEARANCE)))
      if (near) indices.push(...corners)
    }
  })
  const parted = Float64Array.from(positions)
  if (separateSheets({ positions: parted, indices, owner, centroids, depths: placed.map(() => Number.NaN) }) === 0) return
  let k = 0
  for (const { bucket, base, vertices } of placed) for (let i = base * 3; i < (base + vertices) * 3; i++, k++) bucket.positions[i] = bucket.positions[i]! + (parted[k]! - positions[k]!)
}

export function placeBone(data: Uint8Array, piece: AnatomyPiece, map: GroupMap) {
  const placed = new Float32Array(3)
  const q = new Uint16Array(data.buffer, data.byteOffset + piece.offset, piece.vertices * 3)
  const triangles = new Uint16Array(data.buffer, data.byteOffset + piece.offset + piece.vertices * 6, piece.triangles * 3)
  const world = new Float32Array(piece.vertices * 3)
  const span: V3 = [piece.max[0] - piece.min[0], piece.max[1] - piece.min[1], piece.max[2] - piece.min[2]]
  for (let v = 0; v < piece.vertices; v++) {
    const a = piece.min[0] + (q[v * 3]! / QUANT) * span[0]
    const t = piece.min[1] + (q[v * 3 + 1]! / QUANT) * span[1]
    const f = piece.min[2] + (q[v * 3 + 2]! / QUANT) * span[2]
    placeInto(map, a, t, f, placed, 0)
    world[v * 3] = placed[0]!
    world[v * 3 + 1] = placed[1]!
    world[v * 3 + 2] = placed[2]!
  }
  return { world, triangles }
}

/**
 * Builds the pieces of `layers` on a body: each piece of the asset placed by its group's map (register.ts) in the body's rest pose, its sided pieces mirrored to the right, and the
 * pieces of one joint and layer merged into one mesh under the joint's node (one draw call per joint and layer, not one per bone). Built once; `dispose` of the mannequin frees it.
 */
export const buildAnatomy = (THREE: Three, skeleton: pure.Skeleton, nodes: ReadonlyMap<string, THREE_NS.Object3D>, materials: Readonly<Record<AnatomyLayer, THREE_NS.Material>>, loaded: LoadedAnatomy, layers: readonly AnatomyLayer[], restSkin?: RestSkin): AnatomyBuilt => {
  const { asset, data } = loaded
  const maps = registerGroups(skeleton, asset)
  const { reference, index, axis, slot } = skeleton
  const restOf = (joint: string): V3 => {
    const i = index.get(joint)!
    return [reference[i * 3]!, reference[i * 3 + 1]!, reference[i * 3 + 2]!]
  }
  const nodeOf = (joint: string): THREE_NS.Object3D => {
    const node = nodes.get(joint)
    if (!node) throw new Error(`anatomy: no node for joint "${joint}"`)
    return node
  }
  // ---- the radius's pivots, one per side
  const pivots: Pivot[] = []
  const pivotNodes = new Map<string, { readonly node: THREE_NS.Object3D; readonly origin: V3 }>()
  const radius = maps.radius
  if (radius && asset.groups.radius?.points?.radialHead && asset.pieces.some((p) => p.group === 'radius' && layers.includes(p.layer))) {
    const head = new Float32Array(3)
    const [a, t, f] = asset.groups.radius.points.radialHead
    placeInto(radius, a, t, f, head, 0)
    for (const side of ['L', 'R'] as const) {
      const mirror = side === 'R' ? -1 : 1
      const origin: V3 = [head[0]! * mirror, head[1]!, head[2]!]
      const elbow = restOf(`elbow${side}`)
      const wrist = restOf(`wrist${side}`)
      const fi = index.get(`forearm${side}`)!
      const twist = new THREE.Vector3(axis[fi * 9]!, axis[fi * 9 + 1]!, axis[fi * 9 + 2]!).normalize()
      const reach = twist.x * (wrist[0] - elbow[0]) + twist.y * (wrist[1] - elbow[1]) + twist.z * (wrist[2] - elbow[2])
      const pivotAxis = new THREE.Vector3(elbow[0] + twist.x * reach - origin[0], elbow[1] + twist.y * reach - origin[1], elbow[2] + twist.z * reach - origin[2]).normalize()
      if (pivotAxis.dot(twist) < 0) pivotAxis.negate()
      const node = new THREE.Object3D()
      node.name = `radius-pivot:${side}`
      node.position.set(origin[0] - elbow[0], origin[1] - elbow[1], origin[2] - elbow[2])
      nodeOf(`elbow${side}`).add(node)
      pivots.push({ node, axis: pivotAxis, slot: slot[fi]! })
      pivotNodes.set(side, { node, origin })
    }
  }
  const buckets = new Map<string, Bucket>()
  /** Every placed piece in its bucket: its first vertex there, how many it has, and its triangles over its own vertices. */
  const placedPieces: { readonly bucket: Bucket; readonly base: number; readonly vertices: number; readonly own: readonly number[]; readonly sided: boolean }[] = []
  const bucketOf = (joint: string, layer: AnatomyLayer, side: 'L' | 'R', group: string): Bucket => {
    const pivot = group === 'radius' ? pivotNodes.get(side) : undefined
    const key = `${layer}:${joint}${pivot ? ':pivot' : ''}`
    let found = buckets.get(key)
    if (!found) {
      found = { joint, layer, parent: pivot ? pivot.node : nodeOf(joint), origin: pivot ? pivot.origin : restOf(joint), positions: [], normals: [], colors: [], indices: [], pieces: [] }
      buckets.set(key, found)
    }
    return found
  }
  for (const piece of asset.pieces) {
    if (!layers.includes(piece.layer)) continue
    const map: GroupMap | undefined = maps[piece.group]
    if (!map) throw new Error(`anatomy: no map for group "${piece.group}"`)
    const { world, triangles } = placeBone(data, piece, map)
    const sides: readonly ('L' | 'R')[] = piece.sided ? ['L', 'R'] : ['L']
    for (const side of sides) {
      const mirror = side === 'R' ? -1 : 1
      const joint = side === 'R' ? rightOf(map.joint) : map.joint
      const bucket = bucketOf(joint, piece.layer, side, piece.group)
      const base = bucket.positions.length / 3
      for (let v = 0; v < piece.vertices; v++) bucket.positions.push(world[v * 3]! * mirror - bucket.origin[0], world[v * 3 + 1]! - bucket.origin[1], world[v * 3 + 2]! - bucket.origin[2])
      const start = bucket.indices.length
      // a mirror turns the triangles over: swap two corners so they still face out
      const own: number[] = []
      for (let k = 0; k < triangles.length; k += 3) {
        if (mirror > 0) own.push(triangles[k]!, triangles[k + 1]!, triangles[k + 2]!)
        else own.push(triangles[k]!, triangles[k + 2]!, triangles[k + 1]!)
      }
      for (const index of own) bucket.indices.push(base + index)
      placedPieces.push({ bucket, base, vertices: piece.vertices, own, sided: piece.sided })
      bucket.pieces.push({ id: piece.id, name: piece.name, conceptId: piece.conceptId, group: piece.group, side: piece.sided ? side : null, start, count: triangles.length })
    }
  }
  partBones(placedPieces)
  for (const { bucket, base, vertices, own } of placedPieces) {
    // the normals and the cavity of the piece, once, from its own mesh: smooth where it is smooth, the hollows darker (shading.ts), nothing to do per frame
    const shading = shadeBone(bucket.positions.slice(base * 3, (base + vertices) * 3), own)
    for (let v = 0; v < shading.normals.length; v++) {
      bucket.normals.push(shading.normals[v]!)
      bucket.colors.push(shading.colors[v]!)
    }
  }
  const neckShares = neckSharesOf(skeleton, restSkin)
  /** Per bucket of the thorax or the neck, each vertex's shares of the way to the other joint and to the head (neck-base.ts). */
  const bends = new Map<Bucket, { readonly toOther: number[]; readonly toHead: number[] }>()
  if (neckShares)
    for (const { bucket, base, vertices, sided } of placedPieces) {
      if (bucket.joint !== 'thoracic' && bucket.joint !== 'neck') continue
      const bend = bends.get(bucket) ?? { toOther: [], toHead: [] }
      const heightOf = (v: number): number => bucket.positions[(base + v) * 3 + 1]! + bucket.origin[1]
      let toOther = 0
      let toHead = 0
      for (let v = 0; v < vertices; v++) {
        const neck = neckShares.neck(heightOf(v))
        const head = neckShares.head(heightOf(v))
        const other = (1 - head) * (bucket.joint === 'neck' ? 1 - neck : neck)
        bend.toOther[base + v] = other
        bend.toHead[base + v] = head
        toOther += other / vertices
        toHead += head / vertices
      }
      // a vertebra or a disc is one stiff piece and moves by the mean of its points' shares; a rib lies between its vertebra and the sternum: its head goes with the one and its end stays
      // with the other
      if (!sided)
        for (let v = 0; v < vertices; v++) {
          bend.toOther[base + v] = toOther
          bend.toHead[base + v] = toHead
        }
      bends.set(bucket, bend)
    }
  const neckMeshes: NeckBaseMesh[] = []
  const meshes: THREE_NS.Mesh[] = []
  for (const bucket of buckets.values()) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3))
    geometry.setIndex(bucket.positions.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(bucket.indices, 1) : new THREE.Uint16BufferAttribute(bucket.indices, 1))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3))
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, materials[bucket.layer])
    mesh.name = `${bucket.layer}:${bucket.joint}`
    mesh.userData.anatomy = { joint: bucket.joint, layer: bucket.layer, pieces: bucket.pieces } satisfies AnatomyMeshInfo
    bucket.parent.add(mesh)
    meshes.push(mesh)
    const bend = bends.get(bucket)
    if (bend) neckMeshes.push({ geometry, joint: bucket.joint === 'neck' ? 'neck' : 'thoracic', ...bend })
  }
  const bendNeck = createNeckBend(THREE, skeleton, nodes, neckMeshes)
  let shown = true
  return {
    meshes,
    setVisible(visible) {
      shown = visible
      for (let i = 0; i < meshes.length; i++) meshes[i]!.visible = visible
    },
    follow(posed) {
      for (let i = 0; i < pivots.length; i++) {
        const pivot = pivots[i]!
        pivot.node.quaternion.setFromAxisAngle(pivot.axis, posed.angles[pivot.slot]! * DEGREES)
      }
      if (shown) bendNeck()
    },
  }
}
