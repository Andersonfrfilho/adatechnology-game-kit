/**
 * Writes the anatomy asset: each piece moved into its group's frame (landmarks.ts), reduced to its share of the layer's triangle budget (reduce.ts), quantized to 16 bits in its
 * own box, and the lot written as one base64 string with a JSON header into packages/game-characters-three/src/mannequin/anatomy/asset.generated.ts.
 */
import { writeFileSync } from 'node:fs'

import type { AnatomyAsset, AnatomyLayer, AnatomyPiece } from '../../../packages/game-characters-three/src/mannequin/anatomy/asset-types.ts'
import type { GroupFrame, Landmarks } from './landmarks.ts'
import { inFrame } from './landmarks.ts'
import type { V3 } from './math.ts'
import type { ObjMesh } from './obj.ts'
import type { Part } from './parts.ts'
import { reduce } from './reduce.ts'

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

export const LAYER_BUDGET: Readonly<Record<AnatomyLayer, number>> = { bone: 28000, cartilage: 3000 }
/** No piece is reduced below this many triangles (or its own count, if smaller): a phalanx or a carpal keeps its shape. */
const MIN_TRIANGLES = 48
const QUANT = 65535

export const SOURCE: AnatomyAsset['source'] = {
  database: 'BodyParts3D',
  release: '4.0 (2013-06-19)',
  tree: 'PART-OF, polygon reduction rate 99 %',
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

export type PackInput = { readonly parts: readonly Part[]; readonly pieces: ReadonlyMap<string, ObjMesh>; readonly landmarks: Landmarks; readonly out: string }

export const packAsset = async ({ parts, pieces, landmarks, out }: PackInput) => {
  const layers = [...new Set(parts.map((p) => p.layer))]
  const quota = new Map(
    layers.map((layer) => {
      const own = parts.filter((p) => p.layer === layer)
      return [layer, budgetOf(own.map((p) => ({ triangles: pieces.get(p.id)!.indices.length / 3, copies: p.sided ? 2 : 1 })), LAYER_BUDGET[layer])]
    }),
  )
  const chunks: Uint8Array[] = []
  let offset = 0
  const written: AnatomyPiece[] = []
  for (const part of parts) {
    const mesh = pieces.get(part.id)!
    const frame: GroupFrame = landmarks.frames[part.group]
    const source = Float64Array.from(landmarks.moved.get(part.id) ?? mesh.positions)
    if (part.sided) keepOffMidline(source)
    if (part.id.startsWith('disc_')) recedeFromRim(source)
    const local = new Float64Array(source.length)
    for (let i = 0; i < source.length / 3; i++) local.set(inFrame(frame, [source[i * 3]!, source[i * 3 + 1]!, source[i * 3 + 2]!]), i * 3)
    const reduced = await reduce(local, mesh.indices, quota.get(part.layer)!(mesh.indices.length / 3))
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
    written.push({ id: part.id, name: mesh.name, conceptId: mesh.conceptId, file: part.file, group: part.group, layer: part.layer, sided: part.sided, vertices, triangles: indices.length / 3, min: box[0], max: box[1], offset })
    offset += quantized.byteLength + indices.byteLength
  }
  const data = Buffer.concat(chunks)
  const groups = Object.fromEntries(
    [...new Set(parts.map((p) => p.group))].map((id) => {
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
  const asset: AnatomyAsset = { version: 1, source: SOURCE, groups, pieces: written, bytes: data.byteLength }
  writeFileSync(
    out,
    [
      '// GENERATED by tools/anatomy-asset (node tools/anatomy-asset/src/cli.ts --source <BodyParts3D folder>). Do not edit.',
      `// ${SOURCE.attribution} (${SOURCE.licenseUrl}). Changes: pieces selected, reduced to a triangle budget, moved into the frames of the skeleton's groups and quantized to 16 bits.`,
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
      triangles: written.reduce((sum, p) => sum + p.triangles, 0),
      drawnTriangles: drawn,
      bytes: data.byteLength,
      byLayer: Object.fromEntries(layers.map((layer) => [layer, written.filter((p) => p.layer === layer).reduce((sum, p) => sum + p.triangles * (p.sided ? 2 : 1), 0)])),
      perPiece: written.map((p) => [p.id, p.triangles, pieces.get(p.id)!.indices.length / 3]),
    },
  }
}
