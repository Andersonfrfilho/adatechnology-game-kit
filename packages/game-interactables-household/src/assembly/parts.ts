// Pieces → the destruction parts of the object: shape, fill, the object's real mass shared by weight, cage or bricks of the body, cloth over foam.
import type { PartSpec } from '@adatechnology/game-contracts'
import type { ObjectSpec, PartDestruction } from '@adatechnology/game-interactables'

import { centre, round } from './geometry'
import type { Triple } from './geometry'
import { DEFAULT_DENSITY, DENSITY, THICKNESS } from './materials'
import type { AssembledPiece, BodyPiece } from './pieces'

/** Metres above the floor a piece's foot may stand and still be set in the ground, for a type fixed where it is laid (a pole, a mast). */
const GROUND_TOUCH = 0.02
/** How far (m) in front of the backmost piece another may stand and still be screwed to the wall, for a type fixed on the wall (the back plate of an air conditioner). */
const BACK_FLUSH = 0.002
/** What is never screwed to a wall: it hangs from what is. */
const SOFT = new Set(['fabric', 'foam', 'paper', 'foliage'])
/** What holds a fixed type where it is laid: its foot set in the ground (a pole, a sink), its back screwed to the wall (an air conditioner), or nothing (it stands free). */
export type PartsHold = 'ground' | 'wall' | 'none'
/** Side of the blocks a reinforced concrete piece comes off in (`PartSpec.units`), metres: one bay of its cage, as the house's members. */
const CAGE_UNIT = 0.1
/** Thinnest concrete piece that holds a cage (two covers and a bar): the pole's rings, a liner or a cap are concrete without steel. */
const CAGE_MIN = 0.1
/** Thickness of the cloth over a foam piece of upholstery (m). */
const UPHOLSTERY_COVER = 0.002
const GLASS_HP: Readonly<Record<string, number>> = { glass: 20, tempered_glass: 40 }

/** A part of an assembled object: always a box (the pieces are measured as the boxes round what they draw). */
export type AssembledPart = Omit<PartSpec, 'shape'> & { shape: { kind: 'box'; size: Triple }; tags: string[] }
type Body = Partial<Omit<PartDestruction, 'piece'>>

/** What the piece weighs before the object's real mass is shared out: a hollow shell by the sheet it is made of, a solid by its volume. */
function weightOf(piece: AssembledPiece): number {
  const [dx, dy, dz] = [piece.box[3] - piece.box[0], piece.box[4] - piece.box[1], piece.box[5] - piece.box[2]]
  const thin = THICKNESS[piece.material]
  return (thin ? Math.min(piece.vol, 2 * (dx * dy + dy * dz + dz * dx) * thin) : piece.vol) * (DENSITY[piece.material] ?? DEFAULT_DENSITY)
}

function shapeOf(type: string, piece: AssembledPiece): AssembledPart {
  const size = [0, 1, 2].map((k) => Math.max(0.004, piece.box[k + 3] - piece.box[k]))
  const fill = Math.max(0.03, Math.min(1, piece.vol / (size[0] * size[1] * size[2])))
  return {
    id: piece.id,
    material: piece.material,
    shape: { kind: 'box', size: size.map((v) => round(v)) as Triple },
    position: centre(piece.box).map((v) => round(v)) as Triple,
    fill: round(piece.material === 'foam' || piece.material === 'fabric' ? fill * 0.5 : fill, 3),
    tags: [type, ...(piece.mover && piece.tag.piece ? [piece.tag.piece] : [])],
    ...(piece.solids ? { solids: piece.solids } : {}),
  }
}

/** The body's own steel or bricks on a piece of its material: a concrete column with its cage, masonry in its units. */
function bodyBuildOf(piece: AssembledPiece, body: Body): Partial<PartSpec> {
  if (piece.mover || piece.material !== body.material) return {}
  const [dx, dy, dz] = [piece.box[3] - piece.box[0], piece.box[4] - piece.box[1], piece.box[5] - piece.box[2]]
  const side = Math.min(dx, dy, dz)
  const cage = body.reinforcement
  if (cage && side >= CAGE_MIN) {
    return {
      reinforcement: { material: cage.material, spacing: cage.spacing, diameter: cage.diameter },
      units: { size: [CAGE_UNIT, CAGE_UNIT, round(side)], bond: 'stack', mortar: piece.material },
      structure: { role: 'column' },
    }
  }
  const laid = body.units
  if (!laid) return {}
  const [s0, s1, s2] = [dx, dy, dz].sort((a, b) => a - b)
  const [u0, u1, u2] = [...laid.size].sort((a, b) => a - b)
  // Only multi-unit vertical masonry walls carry `units`; individual bricks (`bricks()`), thin linings and flat horizontal slabs (hearths, counter tops) break directly.
  if (s0 < u0 * 0.8 || s1 < u1 * 1.5 || s2 < u2 * 1.5 || dy < Math.min(dx, dz)) return {}
  return { units: { size: [laid.size[0], laid.size[1], laid.size[2]], bond: laid.bond, mortar: laid.mortar } }
}

interface PartsParams {
  type: string
  spec: ObjectSpec
  pieces: readonly BodyPiece[]
  all: readonly AssembledPiece[]
  /** The pack's real mass of the object, kg. */
  massKg: number | undefined
  hold: PartsHold
}

/** Whether the piece is what holds the object where it is fixed: at its foot on the ground, or flush with its back on the wall. */
function holdsObject(piece: AssembledPiece, hold: PartsHold, back: number): boolean {
  if (piece.mover) return false
  if (hold === 'ground') return piece.box[1] <= GROUND_TOUCH
  return hold === 'wall' && !SOFT.has(piece.material) && piece.box[2] <= back + BACK_FLUSH
}

export function partsOf({ type, spec, pieces, all, massKg, hold }: PartsParams): AssembledPart[] {
  const body: Body = spec.destruction ?? {}
  const totalWeight = all.reduce((sum, piece) => sum + weightOf(piece), 0) || 1
  const back = Math.min(...pieces.filter((piece) => !SOFT.has(piece.material)).map((piece) => piece.box[2]))
  const parts = all.map((piece) => {
    const extra: Partial<PartSpec> = {}
    if (holdsObject(piece, hold, back)) extra.anchored = true
    Object.assign(extra, bodyBuildOf(piece, body))
    const own = piece.mover ? piece.tag : undefined
    if (own?.explodes) extra.explodes = { ...own.explodes }
    if (own?.contains) extra.contains = { ...own.contains }
    // the drawing is solid blocks, so the volume alone would give a fridge of two tonnes: the real mass is shared by weight
    if (massKg) extra.mass = round(Math.max(0.01, (massKg * weightOf(piece)) / totalWeight), 3)
    // upholstery: a foam piece is drawn as its cloth, so the cloth is a cover over the foam: a round makes a hole in it, rounds in one place tear it and bare the foam
    if (!piece.mover && piece.key === 'foam') extra.layers = [{ material: 'fabric', thickness: UPHOLSTERY_COVER, faces: 'all' }]
    const hp = GLASS_HP[piece.material]
    if (hp) extra.hp = hp
    const thin = THICKNESS[piece.material]
    if (thin) extra.thickness = Math.min(thin, Math.max(0.0005, Math.min(piece.box[3] - piece.box[0], piece.box[4] - piece.box[1], piece.box[5] - piece.box[2])))
    return Object.assign(shapeOf(type, piece), extra)
  })
  // the body's `explodes` / `contains` belong to the biggest body piece (the shell of the bottle)
  const shell = pieces.length ? parts.find((p) => p.id === pieces[0].id) : undefined
  if (shell && body.explodes) shell.explodes = { ...body.explodes }
  if (shell && body.contains) shell.contains = { ...body.contains }
  return parts
}
