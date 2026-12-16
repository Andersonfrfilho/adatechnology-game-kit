/**
 * A reader for the BodyParts3D OBJ files that treats them as untrusted data: it reads the text, keeps only the vertex (`v x y z`) and face (`f a b c ...`) lines and the two header
 * comments it checks (the file id and the English name), and refuses anything that is not a finite number or an index inside the vertex list. Nothing in a file is executed, no path
 * in it is followed and no material or texture it names is opened.
 */
import { readFileSync, statSync } from 'node:fs'

/** Largest file read (the PART-OF 99 % meshes are under 15 MB; the skin, the largest, about 12 MB). */
const MAX_BYTES = 64 * 1024 * 1024
/** BodyParts3D is in millimetres, z up, y towards the back, x to the body's left; the kit is in metres, y up, z forward, x to the left. */
const MM = 0.001

export type ObjMesh = {
  readonly fileId: string
  readonly name: string
  /** The Foundational Model of Anatomy concept the piece represents (FMA id). */
  readonly conceptId: string
  /** Vertex positions in the kit's axes and metres (x left, y up, z forward). */
  readonly positions: Float64Array
  /** Triangles (polygons fanned), counter-clockwise seen from outside as in the file. */
  readonly indices: Uint32Array
}

const header = (line: string, key: string): string | undefined => {
  const at = line.indexOf(':')
  return line.startsWith(`# ${key}`) && at > 0 ? line.slice(at + 1).trim() : undefined
}

/**
 * `listed`: a BodyParts3D 3.0 file, which carries no header; it is named by its FMA concept id (the file name, `expectedFileId`) and its English name comes from the release's
 * parts list (parts_list_e.txt), read by the caller as data. A 3.0 file that does carry an id header must still match it.
 */
export const readObj = (path: string, expectedFileId: string, listed?: { readonly name: string }): ObjMesh => {
  const size = statSync(path).size
  if (size > MAX_BYTES) throw new Error(`${path}: ${size} bytes, over the ${MAX_BYTES} read limit`)
  const text = readFileSync(path, 'utf8')
  const positions: number[] = []
  const indices: number[] = []
  let fileId = ''
  let name = ''
  let conceptId = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('#')) {
      fileId = header(line, 'File ID') ?? fileId
      name = header(line, 'English name') ?? name
      conceptId = header(line, 'Concept ID') ?? conceptId
      continue
    }
    if (line.startsWith('v ')) {
      const parts = line.slice(2).trim().split(/\s+/)
      if (parts.length < 3) throw new Error(`${path}: vertex line with ${parts.length} numbers`)
      const [x, y, z] = parts.slice(0, 3).map(Number) as [number, number, number]
      if (![x, y, z].every(Number.isFinite)) throw new Error(`${path}: a vertex that is not three finite numbers`)
      positions.push(x * MM, z * MM, -y * MM)
    } else if (line.startsWith('f ')) {
      const count = positions.length / 3
      const corners = line
        .slice(2)
        .trim()
        .split(/\s+/)
        .map((token) => {
          const value = Number(token.split('/')[0])
          if (!Number.isInteger(value) || value === 0) throw new Error(`${path}: face index "${token}" is not an index`)
          const index = value > 0 ? value - 1 : count + value
          if (index < 0 || index >= count) throw new Error(`${path}: face index ${value} outside the ${count} vertices`)
          return index
        })
      for (let k = 1; k + 1 < corners.length; k++) indices.push(corners[0]!, corners[k]!, corners[k + 1]!)
    }
  }
  if (listed && fileId === '') {
    fileId = expectedFileId
    name = listed.name
    conceptId = expectedFileId
  }
  if (fileId !== expectedFileId) throw new Error(`${path}: the file says it is "${fileId}", expected "${expectedFileId}"`)
  if (positions.length === 0 || indices.length === 0) throw new Error(`${path}: no geometry`)
  // the change of axes (x, y, z) -> (x, z, -y) is a rotation, so the winding is kept
  return { fileId, name, conceptId, positions: Float64Array.from(positions), indices: Uint32Array.from(indices) }
}
