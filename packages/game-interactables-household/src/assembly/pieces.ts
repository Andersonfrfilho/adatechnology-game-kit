// The pieces of an assembled object: the clusters of its static drawing (or its wires, when it is drawn only as wires) and its movable parts.
import type { ObjectSpec, PartDestruction, PartSpec as ObjectPart } from '@adatechnology/game-interactables'
import type { PartSolid } from '@adatechnology/game-contracts'

import type { Cluster } from './cluster'
import { moverBox, primitiveBoxInObject, sanitize, solidsOf } from './geometry'
import type { Box6, RecordedMover, RecordedPrimitive } from './geometry'
import { materialFor } from './materials'

interface PieceBase {
  id: string
  indices: number[]
  box: Box6
  vol: number
  material: string
  solids?: PartSolid[]
}

/** A piece of the static body: what is drawn outside every movable part. */
export interface BodyPiece extends PieceBase {
  /** The render material key the piece is mostly drawn with. */
  key: string
  mover: false
  /** A fitting's piece (`HouseholdApi.fitting`): it hangs from the pieces it touches and holds none of them up. */
  fitting?: true
  /** Drawn enclosed: the pieces round it, any of which leaving shows it (`HouseholdApi.hidden`). Its mass, solids and joints are those of any piece. */
  revealedBy?: string[]
  /** The water drawn in this vessel (indices of the statics): drawn in the piece's group so it goes with the piece; it is no solid of the piece. */
  liquid?: number[]
  /** The pieces that hold that water (this one and the walls round it): the water drains when any of them is lost. */
  liquidDrainParts?: string[]
}

/** A movable part of the spec (door, drawer, lid, knob), a piece of its own. */
export interface MoverPiece extends PieceBase {
  source: ObjectPart
  mover: true
  tag: Partial<PartDestruction>
}

export type AssembledPiece = BodyPiece | MoverPiece

/** Unique ids, the base followed by `_2`, `_3`... when taken. */
export function createIds(): (base: string) => string {
  const used = new Set<string>()
  return (base) => {
    let id = base
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`
    used.add(id)
    return id
  }
}

interface BodyParams {
  type: string
  spec: ObjectSpec
  clusters: readonly Cluster[]
  statics: readonly RecordedPrimitive[]
  unique: (base: string) => string
}

export function bodyPiecesOf({ type, spec, clusters, statics, unique }: BodyParams): BodyPiece[] {
  const pieces = clusters.map((c): BodyPiece => {
    const dominant = Object.entries(c.area).sort((a, b) => b[1] - a[1])[0][0]
    const material = materialFor({ type, spec, key: dominant })
    const solids = solidsOf(c.indices.map((i) => statics[i]), c.box)
    return { id: unique(dominant === 'emissive' ? 'screen' : material), indices: c.indices, box: c.box, vol: c.vol, material, key: dominant, mover: false, ...(solids ? { solids } : {}), ...(c.fitting ? { fitting: true as const } : {}) }
  })
  return pieces.length ? pieces : wirePiecesOf({ spec, unique })
}

/** An object drawn only as wires (a conduit run) has no primitives: each wire is one piece, a box around its points. */
function wirePiecesOf({ spec, unique }: Pick<BodyParams, 'spec' | 'unique'>): BodyPiece[] {
  const pieces: BodyPiece[] = []
  for (const w of spec.wires ?? []) {
    if (!w.points || w.points.length < 2) continue
    const r = w.radius ?? 0.01
    const lo = [Infinity, Infinity, Infinity]
    const hi = [-Infinity, -Infinity, -Infinity]
    let length = 0
    w.points.forEach((q, i) => {
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], q[k] - r)
        hi[k] = Math.max(hi[k], q[k] + r)
      }
      if (i) length += Math.hypot(q[0] - w.points[i - 1][0], q[1] - w.points[i - 1][1], q[2] - w.points[i - 1][2])
    })
    const material = spec.destruction?.material ?? 'plastic'
    pieces.push({ id: unique(w.kind === 'conduit' ? 'conduit' : w.kind), indices: [], box: [...lo, ...hi], vol: Math.PI * r * r * length, material, key: 'plain', mover: false })
  }
  return pieces
}

interface MoverParams {
  spec: ObjectSpec
  recorded: ReadonlyMap<string, RecordedMover>
  partIds: ReadonlyMap<string, string>
}

export function moverPiecesOf({ spec, recorded, partIds }: MoverParams): MoverPiece[] {
  const movers: MoverPiece[] = []
  for (const p of spec.parts ?? []) {
    const r = recorded.get(p.id)
    if (!r) continue
    // the water a part carries (a bucket's) is drawn with it and is no solid of it
    const solidPrims = r.prims.filter((q) => q.key !== 'water')
    if (solidPrims.length === 0) continue
    const box = p.bounds ?? moverBox({ ...r, prims: solidPrims })
    if (!box) continue
    const vol = solidPrims.reduce((sum, q) => sum + q.vol, 0)
    const tag: Partial<PartDestruction> = p.destruction ?? {}
    const solids = solidsOf(solidPrims.map((q) => ({ aabb: primitiveBoxInObject(r, q) })), box)
    const id = partIds.get(p.id) ?? p.id
    movers.push({ id, source: p, indices: [], box, vol, material: tag.material ?? spec.destruction?.material ?? 'plastic', mover: true, tag, ...(solids ? { solids } : {}) })
  }
  return movers
}

/** The assembly's id of each movable part of the spec: given first, so they keep their names. */
export function partIdsOf(spec: ObjectSpec, unique: (base: string) => string): Map<string, string> {
  const ids = new Map<string, string>()
  for (const p of spec.parts ?? []) ids.set(p.id, unique(sanitize(p.id)))
  return ids
}
