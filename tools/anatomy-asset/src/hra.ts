/** Reads the geometry of the HRA's 3D reference organs (glTF 2.0 binaries with no node transforms, as HuBMAP publishes them), as data only: positions and triangles of each named mesh. */
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { fitSimilarity, surfaceCentroid } from './align.ts'
import type { V3 } from './math.ts'
import type { ObjMesh } from './obj.ts'
import type { HraPlacement } from './parts.ts'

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

/**
 * The HRA organs put on the BodyParts3D man, read from `folder` (female.glb: VH_F_United, spinal-cord.glb: VH_M_Spinal_Cord, HRA v1.2, CC BY 4.0; README.md). The female pelvic
 * organs go by one similarity (Horn) fitted on the hip bones and the sacrum, the HRA woman's onto the BodyParts3D man's; the cord by one fitted on eight vertebrae, then bent onto
 * the man's own curve: each point is moved by the misfit of the two vertebrae it lies between, shared by its height between them (the donor's lordosis and kyphosis are not the
 * man's). `bone` gives the BodyParts3D bone of an id of parts.ts.
 */
export const placeHra = (folder: string, bone: (id: string) => ObjMesh) => {
  const female = readHra(join(folder, 'female.glb'))
  const cord = readHra(join(folder, 'spinal-cord.glb'))
  const male = readHra(join(folder, 'male.glb'))
  const vertebrae = [
    ['cervical_vertebra_1', 'atlas'], ['cervical_vertebra_4', 'c4'], ['cervical_vertebra_7', 'c7'],
    ['thoracic_vertebra_3', 't3'], ['thoracic_vertebra_6', 't6'], ['thoracic_vertebra_9', 't9'],
    ['thoracic_vertebra_12', 't12'], ['lumbar_vertebra_1', 'l1'],
  ] as const
  const spinalSource = vertebrae.map(([name]) => surfaceCentroid(male.mesh(`VH_M_${name}`)))
  const spinalTarget = vertebrae.map(([, id]) => surfaceCentroid(bone(id)))
  const fitSpine = fitSimilarity(spinalSource, spinalTarget)
  if (fitSpine.rms > 0.035) throw new Error(`HRA spine onto BodyParts3D: ${(fitSpine.rms * 1000).toFixed(1)} mm after the fit`)
  const anchors = spinalSource.map((p, i) => ({ source: p, fitted: fitSpine.apply(p), target: spinalTarget[i]! })).sort((a, b) => a.source[1] - b.source[1])
  const onSpine = (point: V3): V3 => {
    const upper = anchors.findIndex((anchor) => anchor.source[1] >= point[1])
    const a = anchors[Math.max(0, upper === -1 ? anchors.length - 1 : upper - 1)]!
    const b = anchors[upper === -1 ? anchors.length - 1 : upper]!
    const t = a === b ? 0 : Math.max(0, Math.min(1, (point[1] - a.source[1]) / (b.source[1] - a.source[1])))
    const placed = fitSpine.apply(point)
    return [0, 1, 2].map((axis) => placed[axis]! + (a.target[axis]! - a.fitted[axis]!) * (1 - t) + (b.target[axis]! - b.fitted[axis]!) * t) as unknown as V3
  }
  const hipOf = (side: 'L' | 'R'): V3 => {
    const centres = ['ilium', 'ischium', 'pubis'].map((name) => surfaceCentroid(female.mesh(`VH_F_${name}_compact_bone_${side}`)))
    // the ilium is most of the hip bone's surface
    return [0, 1, 2].map((axis) => (2 * centres[0]![axis]! + centres[1]![axis]! + centres[2]![axis]!) / 4) as unknown as V3
  }
  const hip = surfaceCentroid(bone('hip_bone'))
  const fitPelvis = fitSimilarity([hipOf('L'), hipOf('R'), surfaceCentroid(female.mesh('VH_F_sacrum'))], [hip, [-hip[0], hip[1], hip[2]], surfaceCentroid(bone('sacrum'))])
  if (fitPelvis.rms > 0.025) throw new Error(`HRA pelvis onto BodyParts3D: ${(fitPelvis.rms * 1000).toFixed(1)} mm after the fit`)
  const moved = (mesh: ObjMesh, place: (point: V3) => V3): ObjMesh => {
    const positions = new Float64Array(mesh.positions.length)
    for (let i = 0; i < positions.length; i += 3) positions.set(place([mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]), i)
    return { ...mesh, positions }
  }
  return {
    rmsMm: { spine: fitSpine.rms * 1000, pelvis: fitPelvis.rms * 1000 },
    /** The meshes of an HRA organ on the man: the named nodes of its file (`VH_M_*`: every mesh of the file). */
    meshes(placement: HraPlacement, files: readonly (readonly [string, string])[]): ObjMesh[] {
      const glb = placement.file === 'female' ? female : cord
      const place = placement.by === 'pelvis' ? fitPelvis.apply : onSpine
      const names = files.length === 1 && files[0]![0].endsWith('*') ? glb.names.filter((n) => n.startsWith(files[0]![0].slice(0, -1))) : files.map(([file]) => file)
      return names.map((name) => moved(glb.mesh(name), place))
    },
  }
}
