/** Reads geometry from the uncompressed, transform-free HRA reference GLBs used by the organ packer. */
import { readFileSync, statSync } from 'node:fs'

import type { ObjMesh } from './obj.ts'

type Accessor = {
  readonly bufferView: number
  readonly byteOffset?: number
  readonly componentType: number
  readonly count: number
  readonly type: string
  readonly sparse?: unknown
}
type Primitive = { readonly attributes: { readonly POSITION: number }; readonly indices: number; readonly mode?: number }
type Gltf = {
  readonly nodes: readonly { readonly name: string; readonly mesh?: number; readonly extras?: { readonly label?: string; readonly ontologyid?: string }; readonly translation?: unknown; readonly rotation?: unknown; readonly scale?: unknown; readonly matrix?: unknown }[]
  readonly meshes: readonly { readonly primitives: readonly Primitive[] }[]
  readonly accessors: readonly Accessor[]
  readonly bufferViews: readonly { readonly buffer: number; readonly byteOffset?: number; readonly byteLength: number; readonly byteStride?: number }[]
}

export const readHra = (filename: string) => {
  if (statSync(filename).size > 150 * 1024 * 1024) throw new Error('HRA reference file exceeds 150 MiB')
  const bytes = readFileSync(filename)
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error('Expected a glTF 2.0 binary')
  const binaryHeader = 20 + bytes.readUInt32LE(12)
  if (bytes.toString('ascii', 16, 20) !== 'JSON' || bytes.toString('ascii', binaryHeader + 4, binaryHeader + 8) !== 'BIN\0') throw new Error('Expected JSON and BIN chunks')
  const gltf = JSON.parse(bytes.toString('utf8', 20, binaryHeader)) as Gltf
  const binary = binaryHeader + 8
  if (gltf.nodes.some((node) => node.matrix || node.translation || node.rotation || node.scale)) throw new Error('HRA model has unexpected node transforms')

  const arrayOf = (key: number, position: boolean): Float64Array | Uint32Array => {
    const accessor = gltf.accessors[key]!
    const view = gltf.bufferViews[accessor.bufferView]!
    if (view.buffer !== 0 || accessor.sparse) throw new Error('Unexpected HRA accessor layout')
    const type = accessor.componentType
    const size = type === 5123 ? 2 : 4
    if (position ? type !== 5126 || accessor.type !== 'VEC3' : ![5123, 5125].includes(type) || accessor.type !== 'SCALAR') throw new Error('Unexpected HRA position or index format')
    const components = position ? 3 : 1
    const itemSize = components * size
    const stride = view.byteStride ?? itemSize
    const count = accessor.count * components
    const offset = accessor.byteOffset ?? 0
    const start = binary + (view.byteOffset ?? 0) + offset
    const length = (accessor.count - 1) * stride + itemSize
    if (accessor.count < 1 || stride < itemSize || start < binary || length + offset > view.byteLength || start + length > bytes.length) throw new Error('HRA accessor outside its buffer')
    const out = position ? new Float64Array(count) : new Uint32Array(count)
    for (let i = 0; i < count; i++) {
      const at = start + Math.floor(i / components) * stride + (i % components) * size
      out[i] = position ? bytes.readFloatLE(at) : size === 2 ? bytes.readUInt16LE(at) : bytes.readUInt32LE(at)
    }
    if (position && !out.every(Number.isFinite)) throw new Error('HRA position is not finite')
    return out
  }

  return {
    names: gltf.nodes.filter((node) => node.mesh !== undefined).map((node) => node.name),
    mesh(name: string): ObjMesh {
      const node = gltf.nodes.find((entry) => entry.name === name && entry.mesh !== undefined)
      if (!node) throw new Error(`No HRA mesh ${name}`)
      const points: number[] = []
      const triangles: number[] = []
      for (const primitive of gltf.meshes[node.mesh!]!.primitives) {
        if (primitive.mode !== undefined && primitive.mode !== 4) throw new Error(`HRA mesh ${name} is not triangular`)
        const positions = arrayOf(primitive.attributes.POSITION, true)
        const indices = arrayOf(primitive.indices, false)
        const base = points.length / 3
        for (const vertex of positions) points.push(vertex)
        for (const index of indices) {
          if (index >= positions.length / 3) throw new Error(`HRA mesh ${name} has an invalid index`)
          triangles.push(base + index)
        }
      }
      return { fileId: name, name: node.extras?.label ?? name, conceptId: node.extras?.ontologyid ?? name, positions: Float64Array.from(points), indices: Uint32Array.from(triangles) }
    },
  }
}
